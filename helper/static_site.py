"""Serve the built web app (web/dist, from `npm run build`) on the helper's own port.

With this the helper is the only program that has to run: http://localhost:8765 is the page and
ws://localhost:8765 the WebSocket. Plain HTTP requests are answered from `process_request`
(websockets' handshake hook); WebSocket upgrades pass through untouched.
"""
from __future__ import annotations

import asyncio
import email.utils
import http
from pathlib import Path
from typing import Optional, Sequence
from urllib.parse import unquote, urlsplit

from websockets.asyncio.server import ServerConnection
from websockets.datastructures import Headers
from websockets.http11 import Request, Response

WEB_DIST = Path(__file__).resolve().parent.parent / "web" / "dist"

# Explicit table: Windows' registry can map .js to text/plain, which browsers refuse for modules.
CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json",
    ".map": "application/json",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".woff": "font/woff",
    ".txt": "text/plain; charset=utf-8",
}


def is_websocket(request: Request) -> bool:
    return "websocket" in request.headers.get("Upgrade", "").lower()


def _response(status: http.HTTPStatus, body: bytes, content_type: str, cache: str, head: bool = False,
              extra: Sequence[tuple[str, str]] = ()) -> Response:
    headers = Headers(
        [
            ("Date", email.utils.formatdate(usegmt=True)),
            ("Connection", "close"),  # websockets closes the connection after a non-101 response
            ("Content-Type", content_type),
            ("Content-Length", str(len(body))),
            ("Cache-Control", cache),
            ("X-Content-Type-Options", "nosniff"),
            *extra,
        ]
    )
    return Response(status.value, status.phrase, headers, b"" if head else body)


def _text(status: http.HTTPStatus, text: str) -> Response:
    return _response(status, text.encode(), "text/plain; charset=utf-8", "no-store")


class StaticSite:
    def __init__(self, root: Path = WEB_DIST) -> None:
        self.root = root.resolve()

    @property
    def available(self) -> bool:
        return (self.root / "index.html").is_file()

    def resolve(self, raw_path: str) -> Optional[Path]:
        """File for a request path, or None. Never leaves `root` (no `..`, drive letters, ...)."""
        path = unquote(urlsplit(raw_path).path)
        relative = path.lstrip("/") or "index.html"
        candidate = (self.root / relative).resolve()
        if not candidate.is_relative_to(self.root):
            return None
        if candidate.is_dir():
            candidate = candidate / "index.html"
        return candidate if candidate.is_file() else None

    async def process_request(self, _connection: ServerConnection, request: Request) -> Optional[Response]:
        if is_websocket(request):
            return None  # normal WebSocket handshake
        if request.method not in ("GET", "HEAD"):
            return _text(http.HTTPStatus.METHOD_NOT_ALLOWED, "only GET\n")
        if not self.available:
            return _text(http.HTTPStatus.NOT_FOUND, "web app not built yet: run `npm run build` in web/\n")
        file = self.resolve(request.path)
        if file is None:
            return _text(http.HTTPStatus.NOT_FOUND, "not found\n")
        body = await asyncio.to_thread(file.read_bytes)
        # Vite fingerprints everything under assets/, so those can be cached for good; index.html
        # must be re-checked so a new build shows up on reload.
        hashed = file.parent.name == "assets" and file.parent.parent == self.root
        cache = "public, max-age=31536000, immutable" if hashed else "no-cache"
        content_type = CONTENT_TYPES.get(file.suffix.lower(), "application/octet-stream")
        return _response(http.HTTPStatus.OK, body, content_type, cache, head=request.method == "HEAD")
