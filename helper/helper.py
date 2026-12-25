"""lyric-viz helper: read Spotify playback from Windows, fetch lyrics, broadcast both over WebSocket.

Also serves the built web app (web/dist) at http://localhost:8765, so nothing else has to run.

Usage:
    python helper.py                      # http + ws on localhost:8765, opens the screens when music starts
    python helper.py -v                   # also log every periodic state message
    python helper.py --list-screens       # show monitors, which one gets main / sub, and the browser
    python helper.py --no-split           # one monitor: open main only (default: main + sub side by side)
    python helper.py --no-auto-open       # never open browser windows
    python helper.py --install-autostart  # start hidden at every Windows sign-in
    python helper.py --background         # start hidden now (logs: cache/helper.log)
    python helper.py --stop               # stop a running helper
"""
from __future__ import annotations

import argparse
import asyncio
import io
import json
import logging
import logging.handlers
import site
import sys
from pathlib import Path
from typing import Any, Optional


def _use_venv_packages() -> None:
    """Started by the base interpreter (the sign-in shortcut runs the base pythonw.exe, because a
    venv's pythonw launcher can start a console python.exe, i.e. a terminal window): load the
    venv's packages, ahead of anything installed globally."""
    venv_site = Path(__file__).resolve().parent / ".venv" / "Lib" / "site-packages"
    if sys.prefix != sys.base_prefix or not venv_site.is_dir():
        return
    before = list(sys.path)
    site.addsitedir(str(venv_site))  # also runs the venv's .pth files
    sys.path[:] = [p for p in sys.path if p not in before] + before


_use_venv_packages()

import httpx  # noqa: E402  (after the venv bootstrap above)
from websockets.asyncio.server import ServerConnection, broadcast, serve  # noqa: E402
from websockets.exceptions import ConnectionClosed  # noqa: E402

import autostart  # noqa: E402
from art import Art, ArtCoordinator, art_message  # noqa: E402
from lyrics import LyricsResult, LyricsService  # noqa: E402
from media import MediaReader, Snapshot, Track, detect_events  # noqa: E402
from screens import SCREENS, SPLIT, AutoOpener, ScreenLauncher, assign_screens, find_browser, list_monitors, screen_url  # noqa: E402
from static_site import WEB_DIST, StaticSite  # noqa: E402
from websockets.http11 import Request, Response  # noqa: E402

DEFAULT_HOST = "localhost"
DEFAULT_PORT = 8765
POLL_INTERVAL_S = 0.25  # PRD: 250-500 ms; divides RESYNC_INTERVAL_S evenly
RESYNC_INTERVAL_S = 1.0  # periodic state for drift correction
CACHE_DIR = Path(__file__).resolve().parent / "cache"
SETTINGS_FILE = CACHE_DIR / "settings.json"
DEV_WEB_URL = "http://localhost:5173"  # `npm run dev`, used when web/dist is not built
OFFSET_LIMIT_MS = 5000  # same clamp as web/src/lib/clock.ts

log = logging.getLogger("helper")


def state_message(snap: Snapshot) -> str:
    """Serialize a snapshot as the `state` message from PRD section 6.4."""
    return json.dumps(
        {
            "type": "state",
            "status": snap.status,
            "track": snap.track.to_json() if snap.track else None,
            "positionMs": snap.position_ms,
            "sampledAt": snap.sampled_at_ms,
        },
        ensure_ascii=False,
    )


def fmt_ms(ms: int) -> str:
    seconds, millis = divmod(ms, 1000)
    minutes, seconds = divmod(seconds, 60)
    return f"{minutes}:{seconds:02d}.{millis // 100}"


def describe(snap: Snapshot, verbose: bool = False) -> str:
    if snap.track is None:
        return "idle"
    t = snap.track
    text = f"{snap.status:<7} {t.artist} - {t.title}  {fmt_ms(snap.position_ms)} / {fmt_ms(t.duration_ms)}  [{t.id}]"
    if verbose and snap.timeline_updated_ms:
        age_s = (snap.sampled_at_ms - snap.timeline_updated_ms) / 1000
        text += f"  (timeline {age_s:.1f}s old)"
    return text


def load_offset(path: Path) -> Optional[int]:
    """Lyrics offset shared by both screens, kept across helper restarts (None = never set)."""
    try:
        value = json.loads(path.read_text(encoding="utf-8")).get("offsetMs")
    except (OSError, ValueError, AttributeError):
        return None
    return clamp_offset(value)


def save_offset(path: Path, value: int) -> None:
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps({"offsetMs": value}), encoding="utf-8")
        tmp.replace(path)
    except OSError as exc:
        log.warning("cannot save %s: %s", path.name, exc)


def clamp_offset(value: Any) -> Optional[int]:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    return max(-OFFSET_LIMIT_MS, min(OFFSET_LIMIT_MS, round(value)))


def parse_client_message(raw: str | bytes) -> Optional[dict[str, Any]]:
    try:
        data = json.loads(raw)
    except (ValueError, UnicodeDecodeError):
        return None
    return data if isinstance(data, dict) else None


def peer(ws: ServerConnection) -> str:
    # remote_address is (host, port) for IPv4 and (host, port, flow, scope) for IPv6.
    address = ws.remote_address
    return f"{address[0]}:{address[1]}" if isinstance(address, tuple) else str(address)


class Hub:
    """Keeps connected clients plus the latest state, lyrics and art (album cover) messages.

    Web -> helper messages (all optional, unknown ones are ignored):
      {"type": "hello", "screen": "main"|"sub", "offsetMs": n}  which screen this client is
          (+ "window": "split" when it is one half of the single-monitor split window)
      {"type": "offset", "offsetMs": n}                          user changed the lyrics offset
      {"type": "nudge", "trackId": "...", "count": n}            user pressed N (next scene)
    Helper -> web: {"type": "control", "offsetMs": n|null, "nudge": {...}|null}, sent after a
    hello and to the other clients whenever offset / nudge change, so both screens stay in step.
    """

    def __init__(self, settings_path: Path = SETTINGS_FILE) -> None:
        self.clients: set[ServerConnection] = set()
        self.last_state: Optional[str] = None
        self.last_lyrics: Optional[str] = None
        self.last_art: Optional[str] = None
        self.screens: dict[ServerConnection, str] = {}
        self.settings_path = settings_path
        self.offset_ms: Optional[int] = load_offset(settings_path)
        self.nudge: Optional[dict[str, Any]] = None

    def connected_screens(self) -> set[str]:
        return set(self.screens.values())

    def control_message(self) -> str:
        return json.dumps({"type": "control", "offsetMs": self.offset_ms, "nudge": self.nudge})

    def _broadcast_control(self, exclude: Optional[ServerConnection] = None) -> None:
        broadcast([c for c in self.clients if c is not exclude], self.control_message())

    def _set_offset(self, value: int, source: str) -> None:
        if value == self.offset_ms:
            return
        self.offset_ms = value
        save_offset(self.settings_path, value)
        log.info("%-12s %+d ms  (from %s)", "offset", value, source)

    async def on_client_message(self, ws: ServerConnection, raw: str | bytes) -> None:
        msg = parse_client_message(raw)
        if msg is None:
            return
        kind = msg.get("type")
        if kind == "hello":
            screen = msg.get("screen")
            if screen in SCREENS:
                window = SPLIT if msg.get("window") == SPLIT else screen  # what AutoOpener sees as open
                self.screens[ws] = window
                where = screen if window == screen else f"{screen} in {window}"
                log.info("%-12s %s  (%s)", "screen", where, peer(ws))
            offset = clamp_offset(msg.get("offsetMs"))
            if self.offset_ms is None and offset is not None:
                self._set_offset(offset, f"{screen} hello")  # first screen ever seeds the shared offset
                self._broadcast_control(exclude=ws)
            await ws.send(self.control_message())
        elif kind == "offset":
            offset = clamp_offset(msg.get("offsetMs"))
            if offset is not None and offset != self.offset_ms:
                self._set_offset(offset, self.screens.get(ws, peer(ws)))
                self._broadcast_control(exclude=ws)  # the sender already shows it
        elif kind == "nudge":
            track_id, count = msg.get("trackId"), msg.get("count")
            if isinstance(track_id, str) and len(track_id) <= 64 and isinstance(count, int) and 0 <= count <= 10_000:
                self.nudge = {"trackId": track_id, "count": count}
                self._broadcast_control(exclude=ws)

    def publish_state(self, snap: Snapshot) -> None:
        self.last_state = state_message(snap)
        broadcast(self.clients, self.last_state)

    def publish_lyrics(self, result: LyricsResult) -> None:
        self.last_lyrics = json.dumps(result.to_message(), ensure_ascii=False)
        broadcast(self.clients, self.last_lyrics)

    def clear_lyrics(self) -> None:
        self.last_lyrics = None  # nothing playing: new clients get no stale lyrics

    def publish_art(self, track_id: str, art: Optional[Art]) -> None:
        self.last_art = art_message(track_id, art)
        broadcast(self.clients, self.last_art)

    def clear_art(self) -> None:
        self.last_art = None

    async def handle(self, ws: ServerConnection) -> None:
        try:
            # Send the latest messages before joining broadcasts, so this client never
            # receives an older message after a newer one.
            for message in (self.last_state, self.last_lyrics, self.last_art):
                if message is not None:
                    await ws.send(message)
            self.clients.add(ws)
            log.info("client connected    %s (%d total)", peer(ws), len(self.clients))
            async for message in ws:
                await self.on_client_message(ws, message)
        except ConnectionClosed:
            pass
        finally:
            screen = self.screens.pop(ws, None)
            if ws in self.clients:
                self.clients.discard(ws)
                label = f" ({screen})" if screen else ""
                log.info("client disconnected %s%s (%d total)", peer(ws), label, len(self.clients))


class LyricsCoordinator:
    """Starts a lyrics lookup when the track changes, without blocking the poll loop."""

    def __init__(self, service: LyricsService, hub: Hub) -> None:
        self._service = service
        self._hub = hub
        self._current_id: Optional[str] = None
        self._requested_id: Optional[str] = None
        self._tasks: set[asyncio.Task[None]] = set()

    def on_snapshot(self, snap: Snapshot) -> None:
        track = snap.track
        if track is None:
            if self._current_id is not None:
                self._current_id = self._requested_id = None
                self._hub.clear_lyrics()
            return

        if track.id != self._current_id:
            self._current_id = track.id
            self._requested_id = None
            cached = self._service.cached(track)
            if cached is not None:
                self._requested_id = track.id
                self._hub.publish_lyrics(cached)
                log.info("%-12s %s  (cache)", "lyrics", cached.summary())
                return
            self._hub.publish_lyrics(LyricsResult.loading(track.id))

        # LRCLIB matches on duration, so wait until Spotify reports one.
        if self._requested_id != track.id and track.duration_ms > 0:
            self._requested_id = track.id
            task = asyncio.create_task(self._fetch(track))
            self._tasks.add(task)
            task.add_done_callback(self._tasks.discard)

    async def _fetch(self, track: Track) -> None:
        loop = asyncio.get_running_loop()
        started = loop.time()
        result = await self._service.fetch(track)
        source = f"lrclib #{result.lrclib_id}" if result.lrclib_id is not None else "lrclib"
        log.info("%-12s %s  (%s, %.1fs)  %s - %s", "lyrics", result.summary(), source,
                 loop.time() - started, track.artist, track.title)
        if track.id == self._current_id:
            self._hub.publish_lyrics(result)

    async def aclose(self) -> None:
        for task in self._tasks:
            task.cancel()
        await asyncio.gather(*self._tasks, return_exceptions=True)


async def poll_loop(reader: MediaReader, hub: Hub, lyrics: LyricsCoordinator, art: ArtCoordinator,
                    opener: AutoOpener, verbose: bool) -> None:
    loop = asyncio.get_running_loop()
    prev: Optional[Snapshot] = None
    last_sent = 0.0

    while True:
        started = loop.time()
        try:
            snap = await reader.read()
        except OSError as exc:
            log.warning("media session read failed: %s", exc)
        except Exception:  # unexpected bug: log it but keep the helper alive
            log.exception("unexpected error while reading media session")
        else:
            events = detect_events(prev, snap)
            # Half a poll of slack so timer jitter doesn't push the resync to the next poll.
            resync_due = started - last_sent >= RESYNC_INTERVAL_S - POLL_INTERVAL_S / 2
            if events or resync_due:
                hub.publish_state(snap)
                last_sent = started
                if events:
                    log.info("%-12s %s", "+".join(events), describe(snap, verbose))
                else:
                    log.debug("%-12s %s", "resync", describe(snap, verbose))
            lyrics.on_snapshot(snap)  # after the state, so clients see the new track first
            art.on_snapshot(snap)
            opener.on_status(prev.status if prev else None, snap.status)
            prev = snap

        await asyncio.sleep(max(0.0, POLL_INTERVAL_S - (loop.time() - started)))


def ws_url_for(host: str, port: int) -> Optional[str]:
    """`?ws=` for opened screens; None when the web app's default (ws://localhost:8765) is right."""
    if host == DEFAULT_HOST and port == DEFAULT_PORT:
        return None
    reachable = "localhost" if host in ("", "0.0.0.0", "::") else host
    return f"ws://{reachable}:{port}"


def resolve_web_url(args: argparse.Namespace, site: StaticSite) -> str:
    """--web-url if given, else this helper's own page (web/dist), else the Vite dev server."""
    if args.web_url:
        return args.web_url
    return f"http://localhost:{args.port}" if site.available else DEV_WEB_URL


async def run(args: argparse.Namespace) -> None:
    hub = Hub()
    reader = MediaReader()
    site = StaticSite()
    web_url = resolve_web_url(args, site)
    serves_itself = web_url == f"http://localhost:{args.port}"
    launcher = ScreenLauncher(web_url, ws_url_for(args.host, args.port), find_browser(args.browser),
                              args.swap_screens, split=not args.no_split)
    art = ArtCoordinator(reader.read_thumbnail, hub)

    async def process_request(connection: ServerConnection, request: Request) -> Optional[Response]:
        return art.process_request(request) or await site.process_request(connection, request)

    async with LyricsService(CACHE_DIR) as service, httpx.AsyncClient(timeout=1.5) as http, \
            serve(hub.handle, args.host, args.port, process_request=process_request):

        async def web_ready() -> bool:
            if serves_itself:
                return site.available
            try:
                await http.get(web_url)
                return True
            except httpx.HTTPError:
                return False

        opener = AutoOpener(enabled=not args.no_auto_open, targets=launcher.targets,
                            connected=hub.connected_screens, open_screen=launcher.open,
                            web_ready=web_ready, web_url=web_url)
        log.info("listening on ws://%s:%d  (Ctrl+C to stop)", args.host, args.port)
        if site.available:
            log.info("web          http://localhost:%d  (web/dist)", args.port)
        else:
            log.info("web          web/dist not built (`npm run build`); screens use %s", web_url)
        if opener.enabled:
            targets = ", ".join(launcher.targets()) or "none (no monitor found)"
            browser = launcher.browser.name if launcher.browser else "NOT FOUND (use --browser)"
            log.info("auto-open    on play: %s  (browser: %s)", targets, browser)
        lyrics = LyricsCoordinator(service, hub)
        try:
            await poll_loop(reader, hub, lyrics, art, opener, args.verbose)
        finally:
            await opener.aclose()
            await lyrics.aclose()
            await art.aclose()


def print_screens(args: argparse.Namespace) -> None:
    monitors = list_monitors()
    print(f"monitors ({len(monitors)}):")
    for m in monitors:
        print(f"  {m.describe()}")
    assignment = assign_screens(monitors, args.swap_screens, not args.no_split)
    if SPLIT in assignment:
        print(f"split -> {assignment[SPLIT].describe()}  (one monitor: main + sub side by side, key S toggles)")
    else:
        for screen in SCREENS:
            monitor = assignment.get(screen)
            print(f"{screen:<5} -> {monitor.describe() if monitor else 'not opened (needs a second monitor)'}")
    browser = find_browser(args.browser)
    print(f"browser: {browser if browser else 'NOT FOUND (use --browser PATH)'}")
    web_url = resolve_web_url(args, StaticSite())
    for screen in assignment:
        print(f"url {screen}: {screen_url(web_url, screen, ws_url_for(args.host, args.port))}")


def setup_logging(verbose: bool, log_file: Optional[Path] = None) -> None:
    level = logging.DEBUG if verbose else logging.INFO
    fmt = "%(asctime)s.%(msecs)03d %(message)s"
    if log_file is None and sys.stdout is None:
        log_file = autostart.LOG_FILE  # pythonw: no console to write to
    if log_file is not None:
        log_file.parent.mkdir(parents=True, exist_ok=True)
        handler = logging.handlers.RotatingFileHandler(log_file, maxBytes=1_000_000, backupCount=2, encoding="utf-8")
        logging.basicConfig(handlers=[handler], level=level, format=fmt, datefmt="%Y-%m-%d %H:%M:%S")
    else:
        # Track titles can contain any script; never crash on a console encoding.
        if isinstance(sys.stdout, io.TextIOWrapper):
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        logging.basicConfig(stream=sys.stdout, level=level, format=fmt, datefmt="%H:%M:%S")
    for noisy in ("websockets", "asyncio", "httpx", "httpcore"):
        logging.getLogger(noisy).setLevel(logging.WARNING)


def main() -> None:
    parser = argparse.ArgumentParser(description="lyric-viz helper (Spotify -> WebSocket)")
    parser.add_argument("--host", default=DEFAULT_HOST)
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    parser.add_argument("-v", "--verbose", action="store_true", help="log every periodic state message")
    parser.add_argument("--no-auto-open", action="store_true", help="never open the screens in a browser")
    parser.add_argument("--web-url", help="page the screens open (default: this helper's web/dist, else npm run dev)")
    parser.add_argument("--browser", help="path to chrome.exe / msedge.exe (default: auto-detect)")
    parser.add_argument("--swap-screens", action="store_true", help="main on the rightmost monitor, sub on the leftmost")
    parser.add_argument("--no-split", action="store_true",
                        help="with one monitor open main only (default: one window with main + sub side by side)")
    parser.add_argument("--list-screens", action="store_true", help="show monitors and the screen assignment, then exit")
    parser.add_argument("--log-file", type=Path, help="log to this file instead of the console")
    tasks = parser.add_argument_group("background / Windows sign-in")
    tasks.add_argument("--install-autostart", action="store_true", help="start hidden at every Windows sign-in")
    tasks.add_argument("--uninstall-autostart", action="store_true", help="remove the sign-in shortcut")
    tasks.add_argument("--background", action="store_true", help="start hidden now (stops a running helper first)")
    tasks.add_argument("--stop", action="store_true", help="stop running helpers")
    args = parser.parse_args()
    if args.list_screens:
        print_screens(args)
        return
    if args.install_autostart or args.uninstall_autostart or args.background or args.stop:
        run_task(args)
        return
    setup_logging(args.verbose, args.log_file)

    try:
        asyncio.run(run(args))
    except KeyboardInterrupt:
        log.info("stopped")
    except OSError as exc:
        # Read errors are handled in poll_loop, so this is the server failing to bind.
        log.error("cannot start server on %s:%d: %s (is another helper running? `python helper.py --stop`)",
                  args.host, args.port, exc)
        sys.exit(1)


def run_task(args: argparse.Namespace) -> None:
    """--install-autostart / --uninstall-autostart / --background / --stop (console output, then exit)."""
    try:
        if args.stop or args.background:
            pids = autostart.stop()
            print(f"stopped helper (PID {', '.join(map(str, pids))})" if pids else "no helper was running")
        if args.uninstall_autostart:
            removed = autostart.uninstall()
            print(f"removed {removed}" if removed else "autostart was not installed")
        if args.install_autostart:
            path = autostart.install()
            print(f"autostart installed: {path}")
            print(f"  runs: {' '.join(autostart.background_command())}")
        if args.background:
            proc = autostart.start_background()
            print(f"helper started in the background (PID {proc.pid}); log: {autostart.LOG_FILE}")
    except OSError as exc:
        print(f"failed: {exc}")
        sys.exit(1)
    if (args.install_autostart or args.background) and not (WEB_DIST / "index.html").is_file():
        print("note: web/dist is missing. Run `npm run build` in web/ once, or the screens need `npm run dev`.")


if __name__ == "__main__":
    main()
