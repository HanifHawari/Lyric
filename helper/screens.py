"""Open the lyric screens as fullscreen browser windows on the right monitors.

A web page cannot reopen itself after being closed, and browsers refuse fullscreen without a
user gesture, so the helper does it: when playback starts and a screen is not connected, it
starts Chrome (or Edge) in app mode, fullscreen, on that screen's monitor.

Each screen gets its own browser profile (`helper/.browser/<screen>`): only a fresh browser
process honours --window-position / --start-fullscreen, so two windows on two monitors need
two processes. Offset and scene nudges are therefore shared through the helper, not the browser.

With a single monitor (the laptop on its own) the helper opens one `split` window instead: the
page shows main and sub side by side (two frames), so the cross-screen scenes still work.
"""
from __future__ import annotations

import asyncio
import ctypes
import logging
import math
import os
import subprocess
import sys
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Optional
from urllib.parse import urlencode

log = logging.getLogger("helper")

SCREENS = ("main", "sub")  # what a page renders
SPLIT = "split"  # one window with main and sub side by side (single monitor)
WINDOWS = (*SCREENS, SPLIT)  # what the helper opens
PROFILE_ROOT = Path(__file__).resolve().parent / ".browser"
LAUNCH_GRACE_S = 20.0  # a launched window gets this long to connect before we try again


@dataclass(frozen=True)
class Monitor:
    left: int
    top: int
    right: int
    bottom: int
    primary: bool = False
    name: str = ""
    scale: int = 100  # Windows display scaling in %

    @property
    def width(self) -> int:
        return self.right - self.left

    @property
    def height(self) -> int:
        return self.bottom - self.top

    def describe(self) -> str:
        star = ", primary" if self.primary else ""
        return f"{self.name or 'monitor'} {self.width}x{self.height} at ({self.left},{self.top}), {self.scale}%{star}"


# --- monitors (Win32 through ctypes, no extra dependency) -------------------------------------

def _make_dpi_aware() -> None:
    """Physical pixel coordinates for every monitor, whatever its scaling."""
    user32 = ctypes.windll.user32  # type: ignore[attr-defined]  # Windows only
    try:
        user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))  # PER_MONITOR_AWARE_V2
    except (AttributeError, OSError):
        user32.SetProcessDPIAware()  # older Windows


def list_monitors() -> list[Monitor]:
    if sys.platform != "win32":
        return []
    from ctypes import wintypes

    class MONITORINFOEXW(ctypes.Structure):
        _fields_ = [
            ("cbSize", wintypes.DWORD),
            ("rcMonitor", wintypes.RECT),
            ("rcWork", wintypes.RECT),
            ("dwFlags", wintypes.DWORD),
            ("szDevice", wintypes.WCHAR * 32),
        ]

    _make_dpi_aware()
    user32 = ctypes.windll.user32  # type: ignore[attr-defined]
    monitors: list[Monitor] = []
    callback_type = ctypes.WINFUNCTYPE(
        wintypes.BOOL, wintypes.HMONITOR, wintypes.HDC, ctypes.POINTER(wintypes.RECT), wintypes.LPARAM
    )

    def monitor_scale(hmonitor: int) -> int:
        dpi_x, dpi_y = ctypes.c_uint(96), ctypes.c_uint(96)
        try:
            ctypes.windll.shcore.GetDpiForMonitor(hmonitor, 0, ctypes.byref(dpi_x), ctypes.byref(dpi_y))  # type: ignore[attr-defined]
        except (AttributeError, OSError):
            pass  # Windows 7: report 100 %
        return round(dpi_x.value * 100 / 96)

    def on_monitor(hmonitor: int, _hdc: int, _rect: object, _data: int) -> bool:
        info = MONITORINFOEXW()
        info.cbSize = ctypes.sizeof(MONITORINFOEXW)
        if user32.GetMonitorInfoW(hmonitor, ctypes.byref(info)):
            r = info.rcMonitor
            monitors.append(Monitor(r.left, r.top, r.right, r.bottom, bool(info.dwFlags & 1), info.szDevice,
                                    monitor_scale(hmonitor)))
        return True

    user32.EnumDisplayMonitors(None, None, callback_type(on_monitor), 0)
    return monitors


def assign_screens(monitors: list[Monitor], swap: bool = False, split: bool = True) -> dict[str, Monitor]:
    """Leftmost monitor -> main, rightmost -> sub (swap flips it).

    One monitor -> one split window (main + sub side by side), or main only with split=False.
    """
    if not monitors:
        return {}
    ordered = sorted(monitors, key=lambda m: (m.left, m.top))
    if len(ordered) == 1:
        return {SPLIT: ordered[0]} if split else {"main": ordered[0]}
    left, right = ordered[0], ordered[-1]
    return {"main": right, "sub": left} if swap else {"main": left, "sub": right}


def window_position(monitor: Monitor, monitors: list[Monitor], size: tuple[int, int] = (800, 600)) -> tuple[int, int]:
    """Where to put a browser window so it opens on `monitor`, in Chrome's DIP screen coordinates.

    Chrome reads --window-position in device-independent pixels: the primary monitor starts at
    (0, 0) and every other monitor sits right next to its neighbour at its own scale. With mixed
    scaling (e.g. 100 % + 150 %) physical pixels would land on the wrong monitor. Monitors are
    side by side here, so walk the row from the primary outwards, then aim at the monitor's
    center so a small error still lands on the right one.
    """
    row = sorted(monitors, key=lambda m: (m.left, m.top))
    if monitor not in row:
        row.append(monitor)
        row.sort(key=lambda m: (m.left, m.top))
    widths = [m.width * 100 / m.scale for m in row]
    origin = next((i for i, m in enumerate(row) if m.primary), 0)
    lefts = [0.0] * len(row)
    lefts[origin] = row[origin].left * 100 / row[origin].scale  # 0 for the real primary
    for i in range(origin + 1, len(row)):
        lefts[i] = lefts[i - 1] + widths[i - 1]
    for i in range(origin - 1, -1, -1):
        lefts[i] = lefts[i + 1] - widths[i]
    i = row.index(monitor)
    top = monitor.top * 100 / monitor.scale
    height = monitor.height * 100 / monitor.scale
    x = lefts[i] + max(0.0, (widths[i] - size[0]) / 2)
    y = top + max(0.0, (height - size[1]) / 2)
    return round(x), round(y)


# --- browser ----------------------------------------------------------------------------------

def browser_candidates() -> list[Path]:
    env = os.environ
    roots = [env.get("ProgramFiles"), env.get("ProgramFiles(x86)"), env.get("LOCALAPPDATA")]
    chrome = [Path(r) / "Google" / "Chrome" / "Application" / "chrome.exe" for r in roots if r]
    edge = [Path(r) / "Microsoft" / "Edge" / "Application" / "msedge.exe" for r in roots if r]
    return chrome + edge


def find_browser(explicit: Optional[str] = None) -> Optional[Path]:
    if explicit:
        path = Path(explicit)
        return path if path.is_file() else None
    return next((p for p in browser_candidates() if p.is_file()), None)


def screen_url(web_url: str, screen: str, ws_url: Optional[str]) -> str:
    params = {"screen": screen}
    if ws_url:
        params["ws"] = ws_url
    return f"{web_url.rstrip('/')}/?{urlencode(params)}"


def launch_command(browser: Path, profile: Path, url: str, position: tuple[int, int]) -> list[str]:
    # --start-fullscreen fills whichever monitor holds the window, so only the position matters.
    x, y = position
    return [
        str(browser),
        f"--user-data-dir={profile}",
        "--no-first-run",
        "--no-default-browser-check",
        "--hide-crash-restore-bubble",
        "--disable-features=Translate",  # no "Translate this page?" bubble over the lyrics
        f"--window-position={x},{y}",
        "--window-size=800,600",
        "--start-fullscreen",
        f"--app={url}",
    ]


def spawn_detached(cmd: list[str]) -> subprocess.Popen[bytes]:
    """Start the browser so it outlives the helper and ignores Ctrl+C in the helper console."""
    flags = 0
    if sys.platform == "win32":
        flags = subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.DETACHED_PROCESS
    return subprocess.Popen(
        cmd, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=flags
    )


class ScreenLauncher:
    """Builds and runs the browser command for one screen."""

    def __init__(self, web_url: str, ws_url: Optional[str], browser: Optional[Path], swap: bool,
                 split: bool = True,
                 profile_root: Path = PROFILE_ROOT,
                 spawn: Callable[[list[str]], object] = spawn_detached,
                 monitors: Callable[[], list[Monitor]] = list_monitors) -> None:
        self.web_url = web_url
        self.ws_url = ws_url
        self.browser = browser
        self.swap = swap
        self.split = split
        self.profile_root = profile_root
        self._spawn = spawn
        self._monitors = monitors

    def targets(self) -> list[str]:
        """Windows worth opening right now (monitors are read again: plugging one in counts)."""
        assignment = assign_screens(self._monitors(), self.swap, self.split)
        return [w for w in WINDOWS if w in assignment]

    def open(self, screen: str) -> bool:
        if self.browser is None:
            log.warning("%-12s no Chrome / Edge found (use --browser)", "auto-open")
            return False
        monitors = self._monitors()
        monitor = assign_screens(monitors, self.swap, self.split).get(screen)
        if monitor is None:
            return False
        url = screen_url(self.web_url, screen, self.ws_url)
        position = window_position(monitor, monitors)
        try:
            self._spawn(launch_command(self.browser, self.profile_root / screen, url, position))
        except OSError as exc:
            log.warning("%-12s cannot start browser: %s", "auto-open", exc)
            return False
        log.info("%-12s %s on %s", "auto-open", screen, monitor.describe())
        return True


class AutoOpener:
    """Opens missing screens when playback starts (paused/idle -> playing, or already playing at launch)."""

    def __init__(self, *, enabled: bool, targets: Callable[[], list[str]],
                 connected: Callable[[], set[str]], open_screen: Callable[[str], bool],
                 web_ready: Callable[[], Awaitable[bool]], web_url: str,
                 grace_s: float = LAUNCH_GRACE_S, clock: Callable[[], float] = time.monotonic) -> None:
        self.enabled = enabled
        self._targets = targets
        self._connected = connected
        self._open_screen = open_screen
        self._web_ready = web_ready
        self._web_url = web_url
        self._grace_s = grace_s
        self._clock = clock
        self._last_launch: dict[str, float] = {}
        self._task: Optional[asyncio.Task[None]] = None

    @staticmethod
    def playback_started(prev_status: Optional[str], status: str) -> bool:
        return status == "playing" and prev_status != "playing"

    def on_status(self, prev_status: Optional[str], status: str) -> None:
        if not self.enabled or not self.playback_started(prev_status, status):
            return
        if self._task is not None and not self._task.done():
            return
        self._task = asyncio.create_task(self.open_missing())

    def missing(self) -> list[str]:
        now = self._clock()
        connected = self._connected()
        return [
            s for s in self._targets()
            if s not in connected and now - self._last_launch.get(s, -math.inf) >= self._grace_s
        ]

    async def open_missing(self) -> list[str]:
        missing = self.missing()
        if not missing:
            return []
        if not await self._web_ready():
            log.warning("%-12s web not reachable at %s (is `npm run dev` running?)", "auto-open", self._web_url)
            return []
        opened = []
        for screen in missing:
            self._last_launch[screen] = self._clock()
            if self._open_screen(screen):
                opened.append(screen)
        return opened

    async def aclose(self) -> None:
        if self._task is not None:
            self._task.cancel()
            await asyncio.gather(self._task, return_exceptions=True)
