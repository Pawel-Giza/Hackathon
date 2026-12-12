#!/usr/bin/env python3
"""
Kraśnik Razem: mock serwera do pracy nad frontendem (tylko biblioteka standardowa).

Implementuje kontrakt z API.md: ten sam, którego używa station/station.py
(POST /api/event, POST /api/station/status). Prawdziwy app/server.py z gałęzi
backend ma się zachowywać tak samo; ten plik służy do testów i jako plan awaryjny.

    python mock_server.py            # http://<IP>:8000
    python mock_server.py --port 9000
"""
import argparse
import copy
import json
import os
import re
import socket
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
SEED_PATH = os.path.join(ROOT, "assets", "seed.js")
MATERIALS = ["Plastik", "Papier", "Szkło", "Metal", "Elektroodpad", "Tekstylia"]

LOCK = threading.Lock()
STATE = {}
STATION = {"status": None, "t": 0.0, "cmds": []}


def load_seed():
    with open(SEED_PATH, encoding="utf-8") as f:
        src = f.read()
    seed = json.loads(src[src.index("{"):src.rindex("}") + 1])
    s = copy.deepcopy(seed)
    s["version"] = 1
    s["city"]["kg"] = {m: 0.0 for m in MATERIALS}
    s["city"].update({"deposits": 0, "pts_issued": 0, "local_spend": 0.0, "redemptions": 0})
    s["events"] = []
    return s


def bump(s):
    s["version"] += 1


def add_event(s, ev):
    ev["t"] = time.time()
    ev["id"] = "%d-%d" % (int(ev["t"] * 1000), s["version"])
    s["events"].insert(0, ev)
    del s["events"][200:]


def material_of(body):
    m = body.get("material")
    if m in MATERIALS:
        return m
    text = body.get("text") or ""  # station.py wysyła tylko tekst: „Eko-stacja PSZOK: Plastik 0.05 kg”
    for name in MATERIALS:
        if re.search(r"\b%s\b" % re.escape(name), text):
            return name
    return None


def do_event(body):
    card = str(body.get("card") or "").strip()
    with LOCK:
        r = STATE["residents"].get(card)
        if r is None:
            return 404, {"error": "Nieznana karta: %s" % card}
        try:
            pts = int(body.get("pts") or 0)
            kg = float(body["kg"]) if body.get("kg") is not None else None
            amount = float(body["amount"]) if body.get("amount") is not None else None
        except (TypeError, ValueError):
            return 400, {"error": "Złe dane zdarzenia"}
        mat = material_of(body)
        kind = "recycle" if (kg is not None or mat) else ("purchase" if amount is not None else "other")
        r["points"] += pts
        c = STATE["city"]
        c["pts_issued"] += max(pts, 0)
        if kind == "recycle":
            c["deposits"] += 1
            if mat and kg is not None:
                c["kg"][mat] = round(c["kg"][mat] + kg, 3)
        if kind == "purchase":
            c["local_spend"] = round(c["local_spend"] + amount, 2)
        add_event(STATE, {"kind": kind, "card": card, "name": r["name"], "text": body.get("text") or "",
                          "pts": pts, "kg": kg, "material": mat, "amount": amount,
                          "partner": body.get("partner")})
        bump(STATE)
        return 200, {"ok": True, "points": r["points"]}


def do_redeem(body):
    card = str(body.get("card") or "").strip()
    with LOCK:
        r = STATE["residents"].get(card)
        rw = next((x for x in STATE["rewards"] if x["id"] == body.get("reward")), None)
        if r is None:
            return 404, {"error": "Nieznana karta: %s" % card}
        if rw is None:
            return 404, {"error": "Nieznana nagroda"}
        if r["points"] < rw["cost"]:
            return 400, {"error": "Za mało punktów (%d / %d)" % (r["points"], rw["cost"])}
        r["points"] -= rw["cost"]
        STATE["city"]["redemptions"] += 1
        add_event(STATE, {"kind": "redeem", "card": card, "name": r["name"], "text": rw["name"],
                          "pts": -rw["cost"], "partner": rw.get("partner")})
        bump(STATE)
        return 200, {"ok": True, "points": r["points"]}


def do_board(body):
    text = str(body.get("text") or "").strip()[:280]
    firm = str(body.get("firm") or "").strip()[:80]
    kind = body.get("kind")
    if not text or not firm or kind not in ("need", "offer"):
        return 400, {"error": "Podaj firmę, rodzaj (need/offer) i treść"}
    with LOCK:
        STATE["board"].insert(0, {"id": "b%d" % int(time.time() * 1000), "firm": firm, "kind": kind,
                                  "text": text, "t": time.time()})
        bump(STATE)
    return 200, {"ok": True}


class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, fmt, *args):
        if not self.path.startswith("/api/"):
            return
        if self.path.startswith("/api/state") or self.path.startswith("/api/station/status"):
            return
        super().log_message(fmt, *args)

    def send_json(self, code, obj):
        data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def body(self):
        n = int(self.headers.get("Content-Length", 0) or 0)
        return json.loads(self.rfile.read(n).decode("utf-8") or "{}") if n else {}

    def do_GET(self):
        if self.path.startswith("/api/state"):
            with LOCK:
                return self.send_json(200, STATE)
        if self.path.startswith("/api/station/status"):
            with LOCK:
                age = time.time() - STATION["t"] if STATION["t"] else None
                return self.send_json(200, {"status": STATION["status"], "age": age})
        if self.path.endswith(".py"):
            return self.send_error(404)
        return super().do_GET()

    def do_POST(self):
        try:
            body = self.body()
        except ValueError:
            return self.send_json(400, {"error": "Zły JSON"})
        p = self.path
        if p == "/api/event":
            return self.send_json(*do_event(body))
        if p == "/api/redeem":
            return self.send_json(*do_redeem(body))
        if p == "/api/board":
            return self.send_json(*do_board(body))
        if p == "/api/reset":
            with LOCK:
                v = STATE.get("version", 0)
                STATE.clear()
                STATE.update(load_seed())
                STATE["version"] = v + 1
            return self.send_json(200, {"ok": True})
        if p == "/api/station/status":  # stacja -> serwer, odpowiedź: polecenia z kiosku
            with LOCK:
                STATION["status"], STATION["t"] = body, time.time()
                cmds, STATION["cmds"] = STATION["cmds"], []
            return self.send_json(200, {"cmds": cmds})
        if p == "/api/station/cmd":  # kiosk -> serwer (kolejka dla stacji)
            if body.get("cmd") not in ("confirm", "choose", "demo_card", "bg", "reset"):
                return self.send_json(400, {"error": "Nieznane polecenie"})
            with LOCK:
                STATION["cmds"].append(body)
            return self.send_json(200, {"ok": True})
        return self.send_json(404, {"error": "Brak endpointu"})


def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8000)
    a = ap.parse_args()
    STATE.update(load_seed())
    srv = ThreadingHTTPServer(("0.0.0.0", a.port), H)
    srv.daemon_threads = True
    ip = lan_ip()
    print("Kraśnik Razem (mock) na http://%s:%d" % (ip, a.port))
    print("  telefon:      http://%s:%d/" % (ip, a.port))
    print("  panel miasta: http://%s:%d/#city" % (ip, a.port))
    print("  kasa firmy:   http://%s:%d/#firm" % (ip, a.port))
    print("  kiosk stacji: http://%s:%d/kiosk.html" % (ip, a.port))
    srv.serve_forever()


if __name__ == "__main__":
    main()
