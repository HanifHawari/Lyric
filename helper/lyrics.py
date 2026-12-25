"""Fetch synced lyrics from LRCLIB with a local JSON cache.

API reference: https://lrclib.net/docs.md (verified 2026-12-20)
- GET /api/get     track_name, artist_name (required), album_name, duration (seconds, +-2 s match)
                   200 -> record, 404 -> {"name": "TrackNotFound", ...}
- GET /api/search  q or track_name (+ artist_name, album_name) -> array of records (max 20)
- record fields used: id, duration, instrumental, plainLyrics, syncedLyrics
- clients must identify via User-Agent; send requests sequentially with a small delay
"""
from __future__ import annotations

import asyncio
import json
import logging
import re
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal, Optional

import httpx

from media import Track

LyricsStatus = Literal["synced", "plain", "instrumental", "notfound", "loading"]

BASE_URL = "https://lrclib.net"
USER_AGENT = "lyric-viz/0.1 (personal project)"
REQUEST_TIMEOUT_S = 10.0
MIN_REQUEST_GAP_S = 0.25  # docs: sequential requests, 200-500 ms apart
MAX_DURATION_DIFF_S = 3.0  # PRD: search result must be within 3 s of the track
NOTFOUND_RETRY_S = 24 * 3600  # re-ask LRCLIB about cached misses after a day
CACHE_VERSION = 1

log = logging.getLogger("helper.lyrics")


# ---------------------------------------------------------------------------
# Result type


@dataclass(frozen=True)
class LyricLine:
    t: int  # ms
    text: str  # empty string marks a pause; enhanced <mm:ss.xx> word tags are kept as-is


@dataclass(frozen=True)
class LyricsResult:
    track_id: str
    status: LyricsStatus
    lines: tuple[LyricLine, ...] = ()
    plain: str = ""
    lrclib_id: Optional[int] = None
    from_cache: bool = False

    @staticmethod
    def loading(track_id: str) -> LyricsResult:
        return LyricsResult(track_id=track_id, status="loading")

    def to_message(self) -> dict[str, object]:
        """The `lyrics` message from PRD section 6.4."""
        msg: dict[str, object] = {
            "type": "lyrics",
            "trackId": self.track_id,
            "status": self.status,
            "lines": [{"t": line.t, "text": line.text} for line in self.lines],
        }
        if self.status == "plain":
            msg["plain"] = self.plain
        return msg

    def summary(self) -> str:
        if self.status == "synced":
            sung = sum(1 for line in self.lines if line.text)
            return f"synced ({sung} lines)"
        return self.status


# ---------------------------------------------------------------------------
# LRC parsing

_TIME_TAG = re.compile(r"\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]")
_OFFSET_TAG = re.compile(r"\[offset:\s*([+-]?\d+)\s*\]", re.IGNORECASE)


def _tag_ms(match: re.Match[str]) -> int:
    minutes, seconds, fraction = match.group(1), match.group(2), match.group(3) or "0"
    # "12" -> 120 ms (centiseconds), "5" -> 500 ms, "123" -> 123 ms
    return (int(minutes) * 60 + int(seconds)) * 1000 + int(fraction.ljust(3, "0")[:3])


def parse_lrc(lrc: str) -> tuple[LyricLine, ...]:
    """Parse LRC into time-sorted lines.

    - one line per timestamp (multi-timestamp lines are expanded)
    - metadata tags ([ar:], [ti:], ...) are dropped; [offset:] is applied
    - empty lyric lines are kept with text "" as pause markers (consecutive ones collapsed)
    """
    offset_ms = 0
    entries: list[tuple[int, str]] = []
    for raw in lrc.splitlines():
        line = raw.strip()
        times: list[int] = []
        pos = 0
        while (m := _TIME_TAG.match(line, pos)) is not None:
            times.append(_tag_ms(m))
            pos = m.end()
            while pos < len(line) and line[pos] == " ":
                pos += 1
        if not times:
            offset = _OFFSET_TAG.fullmatch(line)
            if offset:
                offset_ms = int(offset.group(1))
            continue
        text = line[pos:].strip()
        entries.extend((t, text) for t in times)

    entries.sort(key=lambda entry: entry[0])  # stable: same-time lines keep file order
    lines: list[LyricLine] = []
    for t, text in entries:
        if not text and lines and not lines[-1].text:
            continue
        # LRC spec: a positive offset makes lyrics appear sooner.
        lines.append(LyricLine(t=max(0, t - offset_ms), text=text))
    return tuple(lines)


# ---------------------------------------------------------------------------
# Title / artist cleanup for the search fallback

_VERSION_WORDS = r"remaster(?:ed)?|live|version|edit|mono|stereo|deluxe|demo|acoustic|bonus|mix|remix"
_FEAT_BRACKET = re.compile(r"\s*[\(\[]\s*(?:feat\.?|ft\.?|featuring|with)\s[^\)\]]*[\)\]]", re.IGNORECASE)
_SQUARE_BRACKET = re.compile(r"\s*\[[^\]]*\]")
_VERSION_PAREN = re.compile(rf"\s*\([^)]*\b(?:{_VERSION_WORDS})\b[^)]*\)", re.IGNORECASE)
_VERSION_DASH = re.compile(rf"\s+-\s+.*\b(?:{_VERSION_WORDS})\b.*$", re.IGNORECASE)
_FEAT_TAIL = re.compile(r"\s+(?:feat\.?|ft\.?|featuring)\s.*$", re.IGNORECASE)
_ARTIST_SEPARATOR = re.compile(r"\s*,\s*|\s+&\s+")


def clean_title(title: str) -> str:
    """Strip "- Remastered 2011", "(feat. X)", "[...]", "- Live" and similar suffixes."""
    cleaned = title
    for pattern in (_FEAT_BRACKET, _SQUARE_BRACKET, _VERSION_PAREN, _VERSION_DASH, _FEAT_TAIL):
        cleaned = pattern.sub("", cleaned)
    return cleaned.strip() or title.strip()


def primary_artist(artist: str) -> str:
    return _ARTIST_SEPARATOR.split(artist.strip(), maxsplit=1)[0]


# ---------------------------------------------------------------------------
# Picking a record


def _duration_diff(record: dict[str, Any], duration_s: float) -> float:
    value = record.get("duration")
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return abs(float(value) - duration_s)
    return float("inf")


def _has_text(record: dict[str, Any], key: str) -> bool:
    value = record.get(key)
    return isinstance(value, str) and value.strip() != ""


def _record_id(record: dict[str, Any]) -> Optional[int]:
    value = record.get("id")
    return value if isinstance(value, int) else None


def _from_record(track_id: str, record: dict[str, Any], kind: LyricsStatus) -> LyricsResult:
    if kind == "synced":
        lines = parse_lrc(str(record["syncedLyrics"]))
        if any(line.text for line in lines):
            return LyricsResult(track_id, "synced", lines=lines, lrclib_id=_record_id(record))
        kind = "plain" if _has_text(record, "plainLyrics") else "notfound"
    if kind == "plain":
        return LyricsResult(track_id, "plain", plain=str(record["plainLyrics"]).strip(), lrclib_id=_record_id(record))
    if kind == "instrumental":
        return LyricsResult(track_id, "instrumental", lrclib_id=_record_id(record))
    return LyricsResult(track_id, "notfound")


def choose_from_search(track_id: str, records: list[dict[str, Any]], duration_s: float) -> Optional[LyricsResult]:
    """Closest-duration record within MAX_DURATION_DIFF_S; prefer synced, then plain, then instrumental."""
    close = sorted(
        (r for r in records if _duration_diff(r, duration_s) <= MAX_DURATION_DIFF_S),
        key=lambda r: _duration_diff(r, duration_s),
    )
    for record in close:
        if _has_text(record, "syncedLyrics"):
            return _from_record(track_id, record, "synced")
    for record in close:
        if _has_text(record, "plainLyrics"):
            return _from_record(track_id, record, "plain")
    for record in close:
        if record.get("instrumental") is True:
            return _from_record(track_id, record, "instrumental")
    return None


# ---------------------------------------------------------------------------
# Service


class LyricsFetchError(Exception):
    """Network/HTTP problem; the result must not be cached."""


class LyricsService:
    """LRCLIB client + cache. Use as `async with LyricsService(cache_dir) as lyrics:`."""

    def __init__(self, cache_dir: Path) -> None:
        self._cache_dir = cache_dir
        self._client: Optional[httpx.AsyncClient] = None
        self._lock = asyncio.Lock()
        self._last_request = 0.0

    async def __aenter__(self) -> LyricsService:
        self._cache_dir.mkdir(parents=True, exist_ok=True)
        self._client = httpx.AsyncClient(
            base_url=BASE_URL,
            headers={"User-Agent": USER_AGENT},
            timeout=httpx.Timeout(REQUEST_TIMEOUT_S),
            follow_redirects=True,
        )
        return self

    async def __aexit__(self, *exc_info: object) -> None:
        if self._client is not None:
            await self._client.aclose()
            self._client = None

    # -- cache --------------------------------------------------------------

    def _cache_path(self, track_id: str) -> Path:
        return self._cache_dir / f"{track_id}.json"  # track ids are hex, safe as file names

    def cached(self, track: Track) -> Optional[LyricsResult]:
        path = self._cache_path(track.id)
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if data.get("version") != CACHE_VERSION:
                return None
            status = data["status"]
            if status not in ("synced", "plain", "instrumental", "notfound"):
                return None
            if status == "notfound" and time.time() - float(data.get("fetchedAt", 0)) > NOTFOUND_RETRY_S:
                return None
            lines = tuple(LyricLine(t=int(item["t"]), text=str(item["text"])) for item in data.get("lines", []))
            return LyricsResult(
                track_id=track.id,
                status=status,
                lines=lines,
                plain=str(data.get("plain", "")),
                lrclib_id=data.get("lrclibId"),
                from_cache=True,
            )
        except FileNotFoundError:
            return None
        except (OSError, ValueError, KeyError, TypeError) as exc:
            log.warning("ignoring broken cache file %s: %s", path.name, exc)
            return None

    def _save(self, track: Track, result: LyricsResult) -> None:
        data = {
            "version": CACHE_VERSION,
            "fetchedAt": time.time(),
            "track": {"title": track.title, "artist": track.artist, "album": track.album, "durationMs": track.duration_ms},
            "status": result.status,
            "lrclibId": result.lrclib_id,
            "lines": [{"t": line.t, "text": line.text} for line in result.lines],
            "plain": result.plain,
        }
        path = self._cache_path(track.id)
        tmp = path.with_suffix(".tmp")
        try:
            tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
            tmp.replace(path)
        except OSError as exc:
            log.warning("could not write cache %s: %s", path.name, exc)

    # -- network ------------------------------------------------------------

    async def _request(self, path: str, params: dict[str, str]) -> Any:
        """GET a JSON endpoint. Returns parsed JSON, or None on 404."""
        assert self._client is not None, "use LyricsService as an async context manager"
        loop = asyncio.get_running_loop()
        async with self._lock:
            wait = self._last_request + MIN_REQUEST_GAP_S - loop.time()
            if wait > 0:
                await asyncio.sleep(wait)
            try:
                response = await self._client.get(path, params=params)
            except httpx.HTTPError as exc:
                raise LyricsFetchError(f"{path}: {exc!r}") from exc
            finally:
                self._last_request = loop.time()

        if response.status_code == 404:
            return None
        if response.status_code == 429:
            raise LyricsFetchError(f"{path}: rate limited (Retry-After {response.headers.get('retry-after', '?')})")
        if not response.is_success:
            raise LyricsFetchError(f"{path}: HTTP {response.status_code}")
        if not response.headers.get("content-type", "").startswith("application/json"):
            raise LyricsFetchError(f"{path}: unexpected content-type {response.headers.get('content-type')}")
        try:
            return response.json()
        except ValueError as exc:
            raise LyricsFetchError(f"{path}: invalid JSON") from exc

    async def _get(self, track: Track) -> Optional[dict[str, Any]]:
        params = {"track_name": track.title, "artist_name": track.artist}
        if track.album:
            params["album_name"] = track.album
        duration_s = round(track.duration_ms / 1000)
        if 1 <= duration_s <= 3600:  # docs: duration must be between 1 and 3600
            params["duration"] = str(duration_s)
        data = await self._request("/api/get", params)
        return data if isinstance(data, dict) else None

    async def _search(self, title: str, artist: str) -> list[dict[str, Any]]:
        data = await self._request("/api/search", {"track_name": title, "artist_name": artist})
        if not isinstance(data, list):
            return []
        return [record for record in data if isinstance(record, dict)]

    async def _lookup(self, track: Track) -> LyricsResult:
        duration_s = track.duration_ms / 1000

        # 1. Exact signature lookup.
        record = await self._get(track)
        if record is not None:
            if _has_text(record, "syncedLyrics"):
                return _from_record(track.id, record, "synced")
            if record.get("instrumental") is True:
                return _from_record(track.id, record, "instrumental")
        plain_fallback = _from_record(track.id, record, "plain") if record and _has_text(record, "plainLyrics") else None

        # 2. Search with a cleaned title (full artist first, then the first listed artist).
        title = clean_title(track.title)
        artists = [track.artist]
        if primary_artist(track.artist) != track.artist:
            artists.append(primary_artist(track.artist))
        search_fallback: Optional[LyricsResult] = None
        for artist in artists:
            found = choose_from_search(track.id, await self._search(title, artist), duration_s)
            if found is not None and found.status == "synced":
                return found
            search_fallback = search_fallback or found

        # The exact-match plain lyrics beat a fuzzy search hit.
        return plain_fallback or search_fallback or LyricsResult(track.id, "notfound")

    async def fetch(self, track: Track) -> LyricsResult:
        """Look up lyrics on LRCLIB. Never raises; network errors give an uncached `notfound`."""
        if not track.artist.strip() or not track.title.strip():
            return LyricsResult(track.id, "notfound")  # e.g. Spotify ads
        try:
            result = await self._lookup(track)
        except LyricsFetchError as exc:
            log.warning("lyrics fetch failed for %s - %s: %s", track.artist, track.title, exc)
            return LyricsResult(track.id, "notfound")
        except Exception:  # unexpected bug: log it, keep the helper alive
            log.exception("unexpected error while fetching lyrics")
            return LyricsResult(track.id, "notfound")
        self._save(track, result)
        return result
