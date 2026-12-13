#!/usr/bin/env python3
"""Tryb pokazu Kraśnik Razem: jeden serwer, jedno okno przeglądarki, zero Alt+Tab.

  python3 show/serve.py            → otwiera http://localhost:8080 (plansza startowa)

Co robi:
  /            → przekierowanie na /show/
  /show/...    → slajdy (index.html, dane repo i vaulta)
  /site/...    → żywa strona krasnikrazem.colosorge.com przez proxy, z dołożonym autopilotem
                 (autoplay.js), więc nie trzeba niczego wgrywać na serwer strony
  /api/...     → przekazywane do serwera AI (tunel z config.js strony albo --api)

Każdy pobrany plik strony trafia do show/.cache, więc po jednej próbie pokaz działa też bez internetu
(asystent AI wtedy odpowiada regułami, jak na stronie).
"""
import argparse
import mimetypes
import os
import re
import sys
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, ".cache")
UA = "Mozilla/5.0 (show-mode proxy)"

args = None
api_base = None  # adres serwera AI, odczytany z config.js strony


def upstream(path, method="GET", body=None, headers=None, base=None, timeout=20):
    req = Request((base or args.site).rstrip("/") + path, data=body, method=method, headers={"User-Agent": UA, **(headers or {})})
    with urlopen(req, timeout=timeout) as r:
        return r.status, r.headers.get("Content-Type", ""), r.read()


def cache_path(path):
    p = urlsplit(path).path.lstrip("/") or "index.html"
    if p.endswith("/"):
        p += "index.html"
    full = os.path.normpath(os.path.join(CACHE, p))
    return full if full.startswith(CACHE) else None


def fetch_site(path):
    """Plik strony: z sieci, a gdy jej nie ma, z pamięci podręcznej."""
    cp = cache_path(path)
    try:
        status, ctype, data = upstream(path)
        if cp:
            os.makedirs(os.path.dirname(cp), exist_ok=True)
            with open(cp, "wb") as fh:
                fh.write(data)
        return status, ctype, data
    except HTTPError as e:
        return e.code, "text/plain", e.read()
    except (URLError, TimeoutError, OSError):
        if cp and os.path.isfile(cp):
            return 200, mimetypes.guess_type(cp)[0] or "application/octet-stream", open(cp, "rb").read()
        return 502, "text/plain", b"Brak internetu i brak kopii tego pliku w show/.cache"


def patch_index(html):
    """Dokłada autopilota (po prezentacja.js) i panel dostępności (po mobile.js), jeśli strona ich nie ma."""
    for script, after in (("autoplay.js", "prezentacja"), ("dostepnosc.js", "mobile")):
        if script in html:
            continue
        tag = f'<script src="{script}?v=show"></script>'
        new, n = re.subn(r'(<script src="' + after + r'\.js[^"]*"></script>)', lambda m: m.group(1) + tag, html, count=1)
        html = new if n else html.replace("</body>", tag + "</body>")
    return html


def patch_config(js):
    """API_BASE → pusty: przeglądarka pyta /api na tym serwerze, a my przekazujemy dalej (bez CORS)."""
    global api_base
    m = re.search(r"window\.API_BASE\s*=\s*['\"]([^'\"]*)['\"]", js)
    if m and m.group(1) and not args.api:
        api_base = m.group(1)
    return re.sub(r"(window\.API_BASE\s*=\s*)['\"][^'\"]*['\"]", r"\1''", js)


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *a):
        if args.verbose:
            sys.stderr.write("%s\n" % (fmt % a))

    def send(self, status, ctype, data, extra=None):
        self.send_response(status)
        self.send_header("Content-Type", ctype or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def static(self, root, rel):
        full = os.path.normpath(os.path.join(root, rel or "index.html"))
        if not full.startswith(root) or os.path.basename(full).startswith(".") or not os.path.isfile(full):
            return self.send(404, "text/plain", b"404")
        ctype = mimetypes.guess_type(full)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype.endswith("javascript"):
            ctype += "; charset=utf-8"
        self.send(200, ctype, open(full, "rb").read())

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        path = self.path
        if path in ("/", "/show"):
            return self.send(302, "text/plain", b"", {"Location": "/show/"})
        if path.startswith("/show/"):
            return self.static(HERE, urlsplit(path).path[len("/show/"):])
        if path.startswith("/api/"):
            return self.api()
        if path.startswith("/site/") or path == "/site":
            rest = path[len("/site"):] or "/"
            p = urlsplit(rest).path
            if p in ("/autoplay.js", "/dostepnosc.js"):
                return self.static(HERE, p.lstrip("/"))
            status, ctype, data = fetch_site(rest)
            if status == 200 and p in ("/", "/index.html"):
                data = patch_index(data.decode("utf-8")).encode("utf-8")
            elif status == 200 and p == "/config.js":
                data = patch_config(data.decode("utf-8")).encode("utf-8")
            return self.send(status, ctype, data)
        self.send(404, "text/plain", b"404")

    def do_POST(self):
        if self.path.startswith("/api/"):
            return self.api()
        self.send(405, "text/plain", b"405")

    def api(self):
        n = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(n) if n else None
        hdr = {"Content-Type": self.headers.get("Content-Type", "application/json")}
        base = args.api or api_base or args.site
        try:
            status, ctype, data = upstream(self.path, self.command, body, hdr, base=base, timeout=120)
        except HTTPError as e:
            status, ctype, data = e.code, e.headers.get("Content-Type", "text/plain"), e.read()
        except (URLError, TimeoutError, OSError):
            # strona sama przechodzi na odpowiedzi z reguł, gdy serwer AI nie odpowiada
            status, ctype, data = 503, "application/json", b'{"ok":false,"error":"offline"}'
        self.send(status, ctype, data)


def refresh_data():
    """git fetch (jeśli jest sieć) + build_data.py, żeby slajd z repo pokazywał najnowsze commity."""
    import subprocess
    repo = os.path.dirname(HERE)
    if os.path.isdir(os.path.join(repo, ".git")):
        try:
            subprocess.run(["git", "-C", repo, "fetch", "--all", "--quiet"], timeout=15, check=False)
        except (OSError, subprocess.TimeoutExpired):
            print("git fetch: brak sieci, używam lokalnej kopii")
        try:
            subprocess.run([sys.executable, os.path.join(HERE, "build_data.py")], check=True)
        except (OSError, subprocess.CalledProcessError) as e:
            print("build_data.py nie zadziałał:", e)
    elif not os.path.isfile(os.path.join(HERE, "data", "repo.js")):
        print("Uwaga: brak data/repo.js i brak .git – slajd z kodem będzie pusty")


def main():
    global args
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--port", type=int, default=8080)
    ap.add_argument("--host", default="127.0.0.1", help="0.0.0.0, żeby otworzyć pokaz z innego komputera w sieci")
    ap.add_argument("--site", default="https://krasnikrazem.colosorge.com", help="adres żywej strony")
    ap.add_argument("--api", default=None, help="adres serwera AI (domyślnie: z config.js strony)")
    ap.add_argument("--no-browser", action="store_true")
    ap.add_argument("--no-build", action="store_true", help="nie odświeżaj migawki repo i vaulta przy starcie")
    ap.add_argument("-v", "--verbose", action="store_true")
    args = ap.parse_args()

    if not args.no_build:
        refresh_data()
    srv = ThreadingHTTPServer((args.host, args.port), Handler)
    url = f"http://localhost:{args.port}/"
    print(f"Tryb pokazu: {url}   (Ctrl+C kończy)")
    print(f"Strona: {args.site}  ·  AI: {args.api or 'z config.js strony'}")
    if not args.no_browser:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
