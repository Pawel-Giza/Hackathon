/*
 * Kraśnik Razem: klient API.
 *  - z serwerem (app/server.py albo mock_server.py): HTTP, kontrakt w API.md
 *  - bez serwera (dwuklik index.html, plan awaryjny): ta sama logika w localStorage,
 *    zsynchronizowana między kartami przeglądarki (telefon / panel miasta / kasa w osobnych kartach)
 */
(function () {
  "use strict";

  const SEED = window.KR_SEED;
  const MATERIALS = SEED.materials.map((m) => m.name);
  const LS_KEY = "kr-razem-state-v1";
  const POLL_MS = 1000;

  // ------------------------------------------------------------------ tryb lokalny
  function freshState() {
    const s = JSON.parse(JSON.stringify(SEED));
    s.version = 1;
    s.city.kg = Object.fromEntries(MATERIALS.map((m) => [m, 0]));
    Object.assign(s.city, { deposits: 0, pts_issued: 0, local_spend: 0, redemptions: 0 });
    s.events = [];
    return s;
  }

  const local = {
    read() {
      try {
        const s = JSON.parse(localStorage.getItem(LS_KEY));
        if (s && s.version) return s;
      } catch (e) { /* uszkodzony stan: zaczynamy od nowa */ }
      const s = freshState();
      this.write(s);
      return s;
    },
    write(s) { localStorage.setItem(LS_KEY, JSON.stringify(s)); },
    mutate(fn) {
      const s = this.read();
      const res = fn(s);
      if (res && res.error) return res;
      s.version += 1;
      this.write(s);
      return res;
    },
  };

  function addEvent(s, ev) {
    ev.t = Date.now() / 1000;
    ev.id = Math.round(ev.t * 1000) + "-" + s.version;
    s.events.unshift(ev);
    s.events.length = Math.min(s.events.length, 200);
  }

  function materialOf(body) {
    if (MATERIALS.includes(body.material)) return body.material;
    const text = body.text || "";
    return MATERIALS.find((m) => new RegExp("(^|[^\\p{L}])" + m + "($|[^\\p{L}])", "u").test(text)) || null;
  }

  const localOps = {
    event(body) {
      return local.mutate((s) => {
        const card = String(body.card || "").trim();
        const r = s.residents[card];
        if (!r) return { error: "Nieznana karta: " + card };
        const pts = parseInt(body.pts || 0, 10);
        const kg = body.kg != null ? Number(body.kg) : null;
        const amount = body.amount != null ? Number(body.amount) : null;
        const mat = materialOf(body);
        const kind = kg != null || mat ? "recycle" : amount != null ? "purchase" : "other";
        r.points += pts;
        s.city.pts_issued += Math.max(pts, 0);
        if (kind === "recycle") {
          s.city.deposits += 1;
          if (mat && kg != null) s.city.kg[mat] = Math.round((s.city.kg[mat] + kg) * 1000) / 1000;
        }
        if (kind === "purchase") s.city.local_spend = Math.round((s.city.local_spend + amount) * 100) / 100;
        addEvent(s, { kind, card, name: r.name, text: body.text || "", pts, kg, material: mat, amount, partner: body.partner || null });
        return { ok: true, points: r.points };
      });
    },
    redeem(body) {
      return local.mutate((s) => {
        const r = s.residents[String(body.card || "").trim()];
        const rw = s.rewards.find((x) => x.id === body.reward);
        if (!r) return { error: "Nieznana karta: " + body.card };
        if (!rw) return { error: "Nieznana nagroda" };
        if (r.points < rw.cost) return { error: `Za mało punktów (${r.points} / ${rw.cost})` };
        r.points -= rw.cost;
        s.city.redemptions += 1;
        addEvent(s, { kind: "redeem", card: r.card, name: r.name, text: rw.name, pts: -rw.cost, partner: rw.partner });
        return { ok: true, points: r.points };
      });
    },
    board(body) {
      const text = String(body.text || "").trim().slice(0, 280);
      const firm = String(body.firm || "").trim().slice(0, 80);
      if (!text || !firm || !["need", "offer"].includes(body.kind)) return { error: "Podaj firmę, rodzaj i treść" };
      return local.mutate((s) => {
        s.board.unshift({ id: "b" + Date.now(), firm, kind: body.kind, text, t: Date.now() / 1000 });
        return { ok: true };
      });
    },
    reset() {
      const v = local.read().version;
      const s = freshState();
      s.version = v + 1;
      local.write(s);
      return { ok: true };
    },
  };

  // ------------------------------------------------------------------ wspólny interfejs
  let mode = null; // "server" | "local"
  const listeners = new Set();
  let lastVersion = 0;
  let lastState = null;

  async function http(method, path, body) {
    const res = await fetch(path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
    let data = {};
    try { data = await res.json(); } catch (e) { /* pusta odpowiedź */ }
    if (!res.ok && !data.error) data.error = "Błąd serwera (" + res.status + ")";
    return data;
  }

  async function detect() {
    if (mode) return mode;
    if (location.protocol === "file:") return (mode = "local");
    try {
      const s = await http("GET", "api/state");
      if (s && s.version) { mode = "server"; return mode; }
    } catch (e) { /* brak serwera */ }
    return (mode = "local");
  }

  function emit(s) {
    if (!s || s.version === lastVersion) return;
    const prev = lastState;
    lastVersion = s.version;
    lastState = s;
    listeners.forEach((fn) => fn(s, prev));
  }

  async function getState() {
    await detect();
    if (mode === "server") return http("GET", "api/state");
    return local.read();
  }

  async function refresh() {
    try { emit(await getState()); setOnline(true); } catch (e) { setOnline(false); }
  }

  let online = true;
  function setOnline(v) {
    if (v === online) return;
    online = v;
    document.documentElement.classList.toggle("is-offline", !v);
  }

  async function call(op, path, body) {
    await detect();
    const res = mode === "server" ? await http("POST", path, body) : localOps[op](body);
    refresh();
    return res;
  }

  const API = {
    get mode() { return mode; },
    get state() { return lastState; },
    materials: SEED.materials,
    material(name) { return SEED.materials.find((m) => m.name === name); },

    /** fn(state, prevState) przy każdej zmianie wersji stanu */
    subscribe(fn) {
      listeners.add(fn);
      if (lastState) fn(lastState, null);
      return () => listeners.delete(fn);
    },

    async start() {
      await detect();
      document.documentElement.dataset.mode = mode;
      await refresh();
      if (mode === "local") {
        window.addEventListener("storage", (e) => { if (e.key === LS_KEY) refresh(); });
        setInterval(refresh, 2000); // na wypadek przeglądarek bez zdarzeń storage dla file://
      } else {
        setInterval(refresh, POLL_MS);
      }
      return mode;
    },

    event: (body) => call("event", "api/event", body),
    redeem: (card, reward) => call("redeem", "api/redeem", { card, reward }),
    board: (body) => call("board", "api/board", body),
    reset: () => call("reset", "api/reset", {}),

    // ---- Eko-stacja (tylko z serwerem; bez niego kiosk działa w trybie ręcznym)
    async stationStatus() {
      await detect();
      if (mode !== "server") return { status: null, age: null };
      return http("GET", "api/station/status");
    },
    async stationCmd(cmd) {
      await detect();
      if (mode !== "server") return { error: "Brak serwera" };
      return http("POST", "api/station/cmd", cmd);
    },
  };

  // ------------------------------------------------------------------ formatowanie
  const nf1 = new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nf2 = new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nf0 = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 0 });
  API.fmt = {
    kg: (v) => (v >= 10 ? nf1.format(v) : nf2.format(v)) + " kg",
    zl: (v) => nf2.format(v) + " zł",
    int: (v) => nf0.format(v),
    pct: (v) => nf1.format(v) + "%",
    pts: (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v) + " pkt",
    time(t) {
      const d = new Date(t * 1000);
      return d.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });
    },
    ago(t) {
      const s = Math.max(0, Date.now() / 1000 - t);
      if (s < 10) return "teraz";
      if (s < 60) return Math.floor(s) + " s temu";
      if (s < 3600) return Math.floor(s / 60) + " min temu";
      return API.fmt.time(t);
    },
  };

  API.esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /** Kod QR jako SVG (vendor/qrcode.js, MIT) */
  API.qrSvg = function (text, { margin = 2, dark = "#14211B" } = {}) {
    const qr = window.qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    const size = n + margin * 2;
    let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + margin} ${r + margin}h1v1h-1z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="Kod QR karty ${API.esc(text)}"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="${dark}"/></svg>`;
  };

  /** Krótki dźwięk i wibracja przy naliczeniu punktów */
  let audio;
  API.chime = function () {
    try {
      if (navigator.vibrate) navigator.vibrate([60, 40, 120]);
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const t = audio.currentTime;
      [660, 880, 1320].forEach((f, i) => {
        const o = audio.createOscillator();
        const g = audio.createGain();
        o.type = "sine";
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t + i * 0.09);
        g.gain.exponentialRampToValueAtTime(0.18, t + i * 0.09 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.28);
        o.connect(g).connect(audio.destination);
        o.start(t + i * 0.09);
        o.stop(t + i * 0.09 + 0.3);
      });
    } catch (e) { /* brak dźwięku nie jest błędem */ }
  };
  // przeglądarki odblokowują dźwięk dopiero po geście użytkownika
  window.addEventListener("pointerdown", () => { try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) {} }, { once: true });

  window.KR = API;
})();
