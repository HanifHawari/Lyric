"""Read Spotify playback state from the Windows media session (GSMTC).

Two players are recognized: the Spotify desktop app, and Spotify installed as an app from a
Chromium browser (Brave's "Install Spotify"; its session belongs to the browser). The desktop
app refreshes its timeline only every ~4.5 s (see TASKS.md, M0 notes); the browser app only on
play / pause / seek. Either way, while playing the current position is extrapolated from the
last timeline update (checked against the web app: 66.03 s of wall time = 65.99 s of song).
"""
from __future__ import annotations

import hashlib
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Literal, Optional

from winrt.windows.media.control import (
    GlobalSystemMediaTransportControlsSession as Session,
    GlobalSystemMediaTransportControlsSessionManager as SessionManager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus as PlaybackStatus,
)
from winrt.windows.storage.streams import Buffer, InputStreamOptions

Status = Literal["playing", "paused", "idle"]
EventKind = Literal["init", "track", "status", "seek"]

SPOTIFY_APP_FRAGMENTS = (
    "spotify",  # the desktop app (Spotify.exe, or the Microsoft Store package)
    "_crx_pjibgclle",  # Spotify installed as an app from a Chromium browser, e.g. Brave._crx_pjibgcllelbfgfagdaldikeohf
)
SEEK_THRESHOLD_MS = 1500
MAX_THUMBNAIL_BYTES = 4 * 1024 * 1024  # covers are ~300x300 JPEGs (tens of KB); refuse anything odd
# Timeline timestamps before this are treated as "never updated" (the WinRT default is 1601).
_MIN_VALID_UPDATE = datetime(2000, 1, 1, tzinfo=timezone.utc)


def _ms(td: timedelta) -> int:
    return int(td.total_seconds() * 1000)


def make_track_id(artist: str, title: str, album: str) -> str:
    key = f"{artist}|{title}|{album}".encode("utf-8")
    return hashlib.sha1(key).hexdigest()[:12]


@dataclass(frozen=True)
class Track:
    id: str
    title: str
    artist: str
    album: str
    duration_ms: int

    def to_json(self) -> dict[str, object]:
        return {
            "id": self.id,
            "title": self.title,
            "artist": self.artist,
            "album": self.album,
            "durationMs": self.duration_ms,
        }


@dataclass(frozen=True)
class Snapshot:
    status: Status
    track: Optional[Track]
    position_ms: int  # extrapolated to sampled_at_ms
    sampled_at_ms: int  # epoch ms at which position_ms is valid
    timeline_updated_ms: int  # epoch ms of Spotify's last timeline update, 0 if unknown (debug)

    @property
    def track_id(self) -> Optional[str]:
        return self.track.id if self.track else None

    def predict(self, at_ms: int) -> int:
        """Position expected at `at_ms` if playback continued unchanged."""
        if self.status != "playing":
            return self.position_ms
        return self.position_ms + (at_ms - self.sampled_at_ms)


def idle_snapshot(now_ms: int) -> Snapshot:
    return Snapshot(status="idle", track=None, position_ms=0, sampled_at_ms=now_ms, timeline_updated_ms=0)


def detect_events(prev: Optional[Snapshot], cur: Snapshot) -> list[EventKind]:
    """Return what changed between two consecutive snapshots (empty list = nothing)."""
    if prev is None:
        return ["init"]
    if prev.track_id != cur.track_id:
        return ["track"]
    events: list[EventKind] = []
    if prev.status != cur.status:
        events.append("status")
    if cur.track is not None and abs(cur.position_ms - prev.predict(cur.sampled_at_ms)) > SEEK_THRESHOLD_MS:
        events.append("seek")
    return events


def _map_status(status: PlaybackStatus) -> Status:
    if status == PlaybackStatus.PLAYING:
        return "playing"
    if status == PlaybackStatus.CLOSED:
        return "idle"
    # PAUSED, STOPPED, OPENED, CHANGING: a track is loaded but not advancing.
    return "paused"


def is_spotify_app(app_id: str) -> bool:
    """True for a media session of Spotify: the desktop app or the browser-installed web app."""
    app_id = app_id.lower()
    return any(fragment in app_id for fragment in SPOTIFY_APP_FRAGMENTS)


def _find_spotify(manager: SessionManager) -> Optional[Session]:
    """The Spotify session to follow: a playing one before a paused one, then the desktop app
    before the browser app (both can be open at once)."""
    best: Optional[Session] = None
    best_rank = (-1, -1)
    for session in manager.get_sessions():
        app_id = session.source_app_user_model_id
        if not is_spotify_app(app_id):
            continue
        playing = _map_status(PlaybackStatus(session.get_playback_info().playback_status)) == "playing"
        rank = (int(playing), int("spotify" in app_id.lower()))
        if rank > best_rank:
            best, best_rank = session, rank
    return best


class MediaReader:
    """Polls the Spotify media session. Create once and call `read()` repeatedly."""

    def __init__(self) -> None:
        self._manager: Optional[SessionManager] = None

    async def read(self) -> Snapshot:
        try:
            return await self._read()
        except OSError:
            # WinRT raises OSError when a session vanishes mid-read; start fresh next time.
            self._manager = None
            raise

    async def _read(self) -> Snapshot:
        if self._manager is None:
            self._manager = await SessionManager.request_async()

        session = _find_spotify(self._manager)
        if session is None:
            return idle_snapshot(_now_ms())

        status = _map_status(PlaybackStatus(session.get_playback_info().playback_status))
        props = await session.try_get_media_properties_async()
        if status == "idle" or not props.title:
            return idle_snapshot(_now_ms())

        # Read the timeline last so `now` is as close to it as possible.
        tl = session.get_timeline_properties()
        now_ms = _now_ms()

        duration_ms = max(0, _ms(tl.end_time - tl.start_time))
        position_ms = _ms(tl.position - tl.start_time)
        updated = tl.last_updated_time
        timeline_updated_ms = int(updated.timestamp() * 1000) if updated >= _MIN_VALID_UPDATE else 0

        if status == "playing" and timeline_updated_ms:
            position_ms += max(0, now_ms - timeline_updated_ms)
        if duration_ms > 0:
            position_ms = min(position_ms, duration_ms)
        position_ms = max(0, position_ms)

        track = Track(
            id=make_track_id(props.artist, props.title, props.album_title),
            title=props.title,
            artist=props.artist,
            album=props.album_title,
            duration_ms=duration_ms,
        )
        return Snapshot(
            status=status,
            track=track,
            position_ms=position_ms,
            sampled_at_ms=now_ms,
            timeline_updated_ms=timeline_updated_ms,
        )

    async def read_thumbnail(self, track_id: str) -> Optional[bytes]:
        """Cover image (album art) of the playing Spotify track, as the file bytes Spotify gave
        Windows. None when there is no cover, or when a different track is playing by now."""
        if self._manager is None:
            self._manager = await SessionManager.request_async()
        session = _find_spotify(self._manager)
        if session is None:
            return None
        props = await session.try_get_media_properties_async()
        if make_track_id(props.artist, props.title, props.album_title) != track_id:
            return None
        ref = props.thumbnail
        if ref is None:
            return None
        stream = await ref.open_read_async()
        try:
            size = int(stream.size)
            if size <= 0 or size > MAX_THUMBNAIL_BYTES:
                return None
            chunks: list[bytes] = []
            remaining = size
            while remaining > 0:
                buffer = Buffer(remaining)
                await stream.read_async(buffer, remaining, InputStreamOptions.READ_AHEAD)
                if buffer.length == 0:
                    break
                chunks.append(bytes(memoryview(buffer)[: buffer.length]))
                remaining -= buffer.length
            return b"".join(chunks) if remaining == 0 else None
        finally:
            stream.close()


def _now_ms() -> int:
    return int(datetime.now(timezone.utc).timestamp() * 1000)
