"""Serve the Luis web players locally with consistent browser MIME types."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class LuisRequestHandler(SimpleHTTPRequestHandler):
    # Windows registry associations can override these web asset types.
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".webp": "image/webp",
        ".woff2": "font/woff2",
    }


if __name__ == "__main__":
    handler = partial(LuisRequestHandler, directory=Path(__file__).resolve().parent)
    with ThreadingHTTPServer(("127.0.0.1", 8774), handler) as server:
        print("Luis: http://127.0.0.1:8774/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
