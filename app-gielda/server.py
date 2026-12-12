#!/usr/bin/env python3
"""
Giełda zamówień: mini-serwer dla wielu urządzeń (tylko biblioteka standardowa).

    python server.py            -> http://<IP-tego-komputera>:8000

Telefon rolnika, laptop firmy i monitor z panelem miasta (#city) widzą ten sam stan.
"""
import json
import os
import socket
import sys
import threading
from http.server import SimpleHTTPRequestHandler, HTTPServer
from socketserver import ThreadingMixIn

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
ROOT = os.path.dirname(os.path.abspath(__file__))
LOCK = threading.Lock()
STATE = {"v": 0, "data": None}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, fmt, *args):
        if "/api/" not in (str(args[0]) if args else ""):
            sys.stderr.write("%s  %s\n" % (self.address_string(), fmt % args))

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.startswith("/api/state"):
            with LOCK:
                return self._json(200, STATE)
        return super().do_GET()

    def do_POST(self):
        n = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(n) if n else b""
        if self.path.startswith("/api/state"):
            try:
                data = json.loads(raw.decode("utf-8"))
            except ValueError:
                return self._json(400, {"error": "zły JSON"})
            with LOCK:
                STATE["data"] = data
                STATE["v"] += 1
                return self._json(200, {"v": STATE["v"]})
        if self.path.startswith("/api/reset"):
            with LOCK:
                STATE["data"] = None
                STATE["v"] += 1
                return self._json(200, {"v": STATE["v"]})
        return self._json(404, {"error": "nie ma takiego adresu"})


class Server(ThreadingMixIn, HTTPServer):
    daemon_threads = True


def local_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


if __name__ == "__main__":
    try:  # konsola Windows nie zawsze obsługuje polskie znaki
        sys.stdout.reconfigure(errors="replace")
    except AttributeError:  # Python < 3.7
        pass
    ip = local_ip()
    print("Giełda działa:")
    print("  firma / rolnik:  http://%s:%d" % (ip, PORT))
    print("  rolnik:          http://%s:%d/#farm" % (ip, PORT))
    print("  panel miasta:    http://%s:%d/#city" % (ip, PORT))
    Server(("0.0.0.0", PORT), Handler).serve_forever()
