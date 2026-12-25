"""Album art of the playing song, so every song gets its own colors on the screens.

Windows' media session carries Spotify's cover image. The helper keeps the latest covers in
memory, serves them at /art/<trackId>, and tells the screens with an `art` message; the web app
reads the colors itself (web/src/theme), so no image library is needed here.

Spotify can update the cover a moment after the title: right after a track change the session
may still hold the previous song's cover. A cover identical to the previous one (from another
album) is therefore retried for a few seconds before it is accepted.
"""
from __future__ import annotations

import asyncio
import hashlib
import http
import json
import logging
import re
from collections import OrderedDict
from dataclasses import dataclass
from typing import Awaitable, Callable, Optional, Protocol
from urllib.parse import urlsplit

from websockets.http11 import Request, Response

from media import Snapshot, Track
from static_site import _response, _text, is_websocket

log = logging.getLogger("helper")

# Delays before each read after a track change (seconds, cumulative ~8.5 s).
RETRY_DELAYS_S = (0.3, 0.7, 1.0, 1.5, 2.0, 3.0)
CACHE_SIZE = 32  # covers kept in memory (a replayed song gets its colors at once)
ART_PATH = re.compile(r"^/art/([0-9a-f]{6,64})$")


def sniff_image_type(data: bytes) -> Optional[str]:
    """MIME type from the file signature (Windows' own content type is not always set)."""
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return "image/gif"
    if data.startswith(b"BM"):
        return "image/bmp"
    return None


@dataclass(frozen=True)
class Art:
    track_id: str
    album: str
    data: bytes
    content_type: str
    digest: str  # content hash: cache-buster in the URL, and how a stale cover is recognized

    @property
    def url(self) -> str:
        return f"/art/{self.track_id}?v={self.digest}"


def make_art(track: Track, data: bytes) -> Optional[Art]:
    content_type = sniff_image_type(data)
    if content_type is None:
        return None
    return Art(track.id, track.album, data, content_type, hashlib.sha1(data).hexdigest()[:12])


def art_message(track_id: str, art: Optional[Art]) -> str:
    """`art` message (PRD 6.4). url null: this song has no cover, use the fallback colors."""
    return json.dumps({"type": "art", "trackId": track_id, "url": art.url if art else None})


class ArtSink(Protocol):
    def publish_art(self, track_id: str, art: Optional[Art]) -> None: ...
    def clear_art(self) -> None: ...


class ArtCoordinator:
    """Reads the cover after each track change, without blocking the poll loop."""

    def __init__(self, read: Callable[[str], Awaitable[Optional[bytes]]], sink: ArtSink,
                 delays: tuple[float, ...] = RETRY_DELAYS_S) -> None:
        self._read = read
        self._sink = sink
        self._delays = delays
        self._cache: OrderedDict[str, Art] = OrderedDict()
        self._current: Optional[Track] = None
        self._last: Optional[Art] = None  # most recently accepted cover, any track
        self._task: Optional[asyncio.Task[None]] = None

    def get(self, track_id: str) -> Optional[Art]:
        return self._cache.get(track_id)

    def on_snapshot(self, snap: Snapshot) -> None:
        track = snap.track
        if track is None:
            if self._current is not None:
                self._current = None
                self._cancel()
                self._sink.clear_art()
            return
        if self._current is not None and track.id == self._current.id:
            return
        self._current = track
        self._cancel()
        self._sink.clear_art()  # the previous song's message must not reach new clients
        cached = self._cache.get(track.id)
        if cached is not None:
            self._cache.move_to_end(track.id)
            self._accept(cached, "cache")
            return
        self._task = asyncio.create_task(self._fetch(track))

    def _cancel(self) -> None:
        if self._task is not None:
            self._task.cancel()
            self._task = None

    def _accept(self, art: Art, source: str) -> None:
        self._last = art
        self._sink.publish_art(art.track_id, art)
        log.info("%-12s %s %d KB  (%s)", "cover", art.content_type, max(1, len(art.data) // 1024), source)

    def _is_stale(self, art: Art, track: Track) -> bool:
        last = self._last
        return last is not None and last.track_id != track.id and last.digest == art.digest and last.album != track.album

    async def _fetch(self, track: Track) -> None:
        for attempt, delay in enumerate(self._delays):
            await asyncio.sleep(delay)
            try:
                data = await self._read(track.id)
            except OSError as exc:  # WinRT: session gone mid-read
                log.debug("cover read failed: %s", exc)
                continue
            art = make_art(track, data) if data else None
            if art is None:
                continue
            if self._is_stale(art, track) and attempt < len(self._delays) - 1:
                continue  # still the previous song's cover; Spotify updates it a bit later
            self._cache[track.id] = art
            self._cache.move_to_end(track.id)
            while len(self._cache) > CACHE_SIZE:
                self._cache.popitem(last=False)
            self._accept(art, f"attempt {attempt + 1}")
            return
        self._sink.publish_art(track.id, None)
        log.info("%-12s none  (fallback colors)", "cover")

    def process_request(self, request: Request) -> Optional[Response]:
        """Answer GET /art/<trackId>; None for every other request."""
        if is_websocket(request):
            return None
        match = ART_PATH.match(urlsplit(request.path).path)
        if match is None:
            return None
        if request.method not in ("GET", "HEAD"):
            return _text(http.HTTPStatus.METHOD_NOT_ALLOWED, "only GET\n")
        art = self._cache.get(match.group(1))
        if art is None:
            return _text(http.HTTPStatus.NOT_FOUND, "no cover\n")
        # The URL carries the content hash, so a cached copy is always right. CORS: `npm run dev`
        # pages (localhost:5173) read the pixels too.
        return _response(http.HTTPStatus.OK, art.data, art.content_type, "public, max-age=86400",
                         head=request.method == "HEAD", extra=[("Access-Control-Allow-Origin", "*")])

    async def aclose(self) -> None:
        if self._task is not None:
            self._task.cancel()
            await asyncio.gather(self._task, return_exceptions=True)
