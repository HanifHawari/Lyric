"""M0: check whether Spotify desktop exposes title + playback position via Windows media session.

Run while a song is playing in Spotify desktop:
    python test_media.py
"""
from __future__ import annotations

import asyncio
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Optional

from winrt.windows.media.control import (
    GlobalSystemMediaTransportControlsSessionManager as Manager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus as PlaybackStatus,
)

from media import is_spotify_app

READS = 3
GAP_SECONDS = 3.0


@dataclass
class Sample:
    taken_at: datetime
    title: str
    artist: str
    status: str
    position: timedelta
    end_time: timedelta
    last_updated: datetime
    extrapolated: timedelta


async def read_once() -> Optional[Sample]:
    """Print every media session; return a sample of the Spotify session if present."""
    manager = await Manager.request_async()
    sessions = list(manager.get_sessions())
    now = datetime.now(timezone.utc)
    spotify: Optional[Sample] = None

    if not sessions:
        print("No media session found at all.")

    for s in sessions:
        app_id = s.source_app_user_model_id
        is_spotify = is_spotify_app(app_id)
        props = await s.try_get_media_properties_async()
        tl = s.get_timeline_properties()
        status = PlaybackStatus(s.get_playback_info().playback_status)

        # Windows may only refresh the timeline on events (play/pause/seek), so extrapolate.
        extrapolated = tl.position
        if status == PlaybackStatus.PLAYING:
            extrapolated = tl.position + (now - tl.last_updated_time)

        print(f"\nApp      : {app_id}{'   <-- SPOTIFY' if is_spotify else ''}")
        print(f"Track    : {props.title} - {props.artist} ({props.album_title})")
        print(f"Status   : {status.name}")
        print(f"Position : {tl.position}  /  End: {tl.end_time}")
        print(f"Updated  : {tl.last_updated_time}  ({(now - tl.last_updated_time).total_seconds():.1f}s ago)")
        print(f"Extrap.  : {extrapolated}")

        if is_spotify and spotify is None:
            spotify = Sample(
                taken_at=now,
                title=props.title,
                artist=props.artist,
                status=status.name,
                position=tl.position,
                end_time=tl.end_time,
                last_updated=tl.last_updated_time,
                extrapolated=extrapolated,
            )

    print(f"\nNow (UTC): {now}")
    return spotify


def summarize(samples: list[Optional[Sample]]) -> None:
    print("\n===== M0 summary (Spotify) =====")
    found = [s for s in samples if s is not None]
    if not found:
        print("FAIL: no Spotify session found. Is Spotify desktop open and playing?")
        return

    first, last = found[0], found[-1]
    print(f"Title/artist read : {'OK' if first.title and first.artist else 'FAIL'}  ({first.title} - {first.artist})")
    print(f"end_time          : {first.end_time}  ({'OK' if first.end_time.total_seconds() > 0 else 'FAIL: zero'})")
    print(f"Statuses seen     : {', '.join(s.status for s in found)}")

    if len(found) < 2:
        print("Need at least 2 Spotify samples to judge position movement.")
        return

    wall = (last.taken_at - first.taken_at).total_seconds()
    raw_moved = (last.position - first.position).total_seconds()
    extrap_moved = (last.extrapolated - first.extrapolated).total_seconds()
    print(f"Wall time elapsed : {wall:.1f}s")
    print(f"Raw position moved: {raw_moved:.1f}s")
    print(f"Extrapolated moved: {extrap_moved:.1f}s")

    if all(s.status == "PLAYING" for s in found):
        if abs(extrap_moved - wall) <= 1.5:
            print("RESULT: OK, extrapolated position tracks wall clock while playing.")
        else:
            print("RESULT: SUSPECT, extrapolated position does not track wall clock. Report this.")
    else:
        print("RESULT: not playing the whole time; rerun while a song plays to judge timing.")


async def main() -> None:
    samples: list[Optional[Sample]] = []
    for i in range(READS):
        print(f"\n===== read {i + 1} =====")
        samples.append(await read_once())
        if i < READS - 1:
            await asyncio.sleep(GAP_SECONDS)
    summarize(samples)


if __name__ == "__main__":
    asyncio.run(main())
