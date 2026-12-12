// Kraśnik Razem: serwer (API + aplikacja z public/). Node 22.5+, bez zewnętrznych pakietów.
//   node server.js [port]      domyślnie 8080
import http from "node:http";
import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { networkInterfaces } from "node:os";
import { pathToFileURL } from "node:url";
import { open, ROOT } from "./db.js";
import { seed } from "./scripts/seed.mjs";

const P = JSON.parse;
const uid = (p) => p + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function createApp(db) {
  if (db.prepare("SELECT COUNT(*) n FROM branze").get().n === 0) seed(db);
  const log = (t) => db.prepare("INSERT INTO dziennik (tekst) VALUES (?)").run(t);

  // ---------- pomocnicze ----------
  const branzeMap = () => Object.fromEntries(db.prepare("SELECT * FROM branze ORDER BY kolejnosc").all()
    .map((b) => [b.id, { ...b, pkd: P(b.pkd) }]));
  const ratingOf = db.prepare("SELECT ROUND(AVG(gwiazdki),1) avg, COUNT(*) n FROM oceny WHERE dlaId=?");
  const doneOf = db.prepare("SELECT COUNT(*) n FROM potrzeby WHERE wykonawcaId=? AND status='zrealizowana'");
  const firmRow = db.prepare("SELECT * FROM firmy WHERE id=?");
  const firm = (f) => {
    if (!f) return f;
    const x = { ...f, branze: P(f.branze), pkd: P(f.pkd), oferta: P(f.oferta), szukamy: P(f.szukamy || "[]"),
      zweryfikowana: !!f.zweryfikowana, realna: !!f.realna, sms: !!f.sms, zatwierdzony: !!f.zatwierdzony,
      ocena: ratingOf.get(f.id), realizacje: doneOf.get(f.id).n };
    // Kompletność profilu: co jeszcze warto uzupełnić (pokazywane właścicielowi).
    const braki = [!x.opis && "opis", !x.oferta.length && "oferta", !x.szukamy.length && "czego szukacie",
      !(x.telefon || x.email) && "kontakt", !x.adres && "dokładny adres", !(x.regon || x.nip || x.typ !== "firma") && "NIP lub REGON", !x.zatwierdzony && "zatwierdzenie profilu", !x.zweryfikowana && "weryfikacja w KCPiI"].filter(Boolean);
    return { ...x, kompletnosc: Math.round(((8 - braki.length) / 8) * 100), braki };
  };
  const short = (id) => { const f = firmRow.get(id); return f && { id: f.id, nazwa: f.nazwa, zweryfikowana: !!f.zweryfikowana, realna: !!f.realna, miejscowosc: f.miejscowosc, ocena: ratingOf.get(f.id) }; };
  const km = (a, b) => {
    if (a?.lat == null || b?.lat == null) return null;
    const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
    return Math.round(12742 * Math.asin(Math.sqrt(h)) * 10) / 10;
  };
  const need = (n) => n && ({ ...n, przyklad: !!n.przyklad, firma: short(n.firmaId), wykonawca: n.wykonawcaId ? short(n.wykonawcaId) : null,
    odpowiedzi: db.prepare("SELECT COUNT(*) n FROM odpowiedzi WHERE potrzebaId=?").get(n.id).n });

  // Dopasowanie: firmy z tej branży, bez ogłoszeniodawcy; zweryfikowane i dobrze oceniane wyżej, bliżej wyżej.
  function dopasuj(n) {
    const owner = firmRow.get(n.firmaId);
    return db.prepare("SELECT * FROM firmy WHERE id<>? AND EXISTS (SELECT 1 FROM json_each(firmy.branze) WHERE value=?)")
      .all(n.firmaId, n.branza).map(firm).map((f) => {
        const d = km(owner, f);
        const score = (f.zweryfikowana ? 2 : 0) + (f.ocena.avg || 0) * 0.6 + f.realizacje * 0.3 - (d ?? 10) / 15;
        const why = [f.zweryfikowana && "zweryfikowana", f.ocena.n && `${f.ocena.avg}★ (${f.ocena.n})`, d != null && `${d} km`].filter(Boolean);
        return { ...short(f.id), oferta: f.oferta, km: d, score, dlaczego: why.join(" · ") };
      }).sort((a, b) => b.score - a.score).slice(0, 6);
  }

  // Wyszukiwanie w zwykłym języku: dopasowanie rdzeni słów (pierwsze 5 liter) w nazwie, opisie, ofercie i branży.
  function szukaj(q) {
    const stem = (w) => w.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l").slice(0, 5);
    const STOP = new Set(["kto", "ktor", "mi", "dla", "nas", "jest", "w", "z", "na", "do", "i", "oraz", "potrz", "szuka", "moze", "zrobi"]);
    const words = q.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2).map(stem).filter((w) => !STOP.has(w));
    if (!words.length) return [];
    const B = branzeMap();
    return db.prepare("SELECT * FROM firmy").all().map(firm).map((f) => {
      const hay = [f.nazwa, f.opis, ...f.oferta, ...f.branze.map((b) => B[b]?.nazwa)].join(" ")
        .split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(stem);
      const hits = words.filter((w) => hay.some((h) => h === w || (w.length >= 4 && h.startsWith(w))));
      return { f, hits: hits.length };
    }).filter((x) => x.hits).sort((a, b) => b.hits - a.hits || (b.f.ocena.avg || 0) - (a.f.ocena.avg || 0))
      .slice(0, 8).map(({ f, hits }) => ({ ...short(f.id), oferta: f.oferta, trafienia: hits, z: words.length }));
  }

  function panel() {
    const B = branzeMap();
    const c = (sql, ...a) => db.prepare(sql).get(...a).n;
    const perB = Object.values(B).map((b) => ({
      id: b.id, nazwa: b.nazwa, ikona: b.ikona,
      firmy: c("SELECT COUNT(*) n FROM firmy WHERE EXISTS (SELECT 1 FROM json_each(firmy.branze) WHERE value=?)", b.id),
      otwarte: c("SELECT COUNT(*) n FROM potrzeby WHERE branza=? AND status='otwarta'", b.id),
      zrealizowane: c("SELECT COUNT(*) n FROM potrzeby WHERE branza=? AND status='zrealizowana'", b.id),
    }));
    return {
      firmy: c("SELECT COUNT(*) n FROM firmy"), realne: c("SELECT COUNT(*) n FROM firmy WHERE realna=1"),
      zweryfikowane: c("SELECT COUNT(*) n FROM firmy WHERE zweryfikowana=1"),
      otwarte: c("SELECT COUNT(*) n FROM potrzeby WHERE status='otwarta'"),
      uzgodnione: c("SELECT COUNT(*) n FROM potrzeby WHERE status='uzgodniona'"),
      zrealizowane: c("SELECT COUNT(*) n FROM potrzeby WHERE status='zrealizowana'"),
      odpowiedzi: c("SELECT COUNT(*) n FROM odpowiedzi"),
      sredniaOcena: db.prepare("SELECT ROUND(AVG(gwiazdki),1) a FROM oceny").get().a,
      branze: perB,
      // Luki: branże, w których firmy czegoś szukają, a w sieci nie ma nikogo, kto to oferuje.
      luki: perB.filter((b) => b.otwarte > 0 && b.firmy === 0).map((b) => ({ ...b, wniosek: "brak dostawcy w sieci" })),
      dziennik: db.prepare("SELECT tekst, utworzono FROM dziennik ORDER BY id DESC LIMIT 12").all(),
      ostatnieRealizacje: zrealizowane(5),
    };
  }

  // ---------- routing ----------
  const routes = [];
  const on = (m, path, fn) => routes.push({ m, re: new RegExp("^" + path.replace(/:(\w+)/g, "(?<$1>[^/]+)") + "$"), fn });
  const fail = (code, msg) => { throw Object.assign(new Error(msg), { code }); };
  const me = (req) => { const id = req.headers["x-firma"]; const f = id && firmRow.get(id); if (!f) fail(401, "Wybierz firmę (nagłówek X-Firma)"); return f; };
  const needOr404 = (id) => db.prepare("SELECT * FROM potrzeby WHERE id=?").get(id) || fail(404, "Nie ma takiego ogłoszenia");
  const req1 = (v, name) => (v == null || String(v).trim() === "" ? fail(400, `Brak pola: ${name}`) : String(v).trim());

  on("GET", "/api/health", () => ({ ok: true }));
  // Infolinia dla interesantów: numer PRZYKŁADOWY (do podmiany na numer KCPiI w data/kontakt.json).
  const kontakt = () => { try { return JSON.parse(readFileSync(join(ROOT, "data", "kontakt.json"), "utf8")); } catch { return null; } };
  const formy = () => { try { return JSON.parse(readFileSync(join(ROOT, "data", "formy.json"), "utf8")); } catch { return []; } };
  const zrealizowane = (limit = 50) => db.prepare(`SELECT p.*, o.gwiazdki, o.komentarz FROM potrzeby p LEFT JOIN oceny o ON o.potrzebaId=p.id AND o.odId=p.firmaId
      WHERE p.status='zrealizowana' ORDER BY p.zrealizowano DESC, p.utworzono DESC LIMIT ?`).all(limit).map((n) => ({ ...need(n), gwiazdki: n.gwiazdki, komentarz: n.komentarz }));
  on("GET", "/api/meta", () => ({ branze: Object.values(branzeMap()), formy: formy(), kontakt: kontakt(), panel: panel() }));
  on("GET", "/api/zrealizowane", (q) => {
    let rows = zrealizowane(200);
    if (q.branza) rows = rows.filter((n) => n.branza === q.branza);
    return rows;
  });

  on("GET", "/api/firmy", (q) => {
    let rows = db.prepare("SELECT * FROM firmy ORDER BY realna DESC, zweryfikowana DESC, nazwa").all().map(firm);
    if (q.branza) rows = rows.filter((f) => f.branze.includes(q.branza));
    if (q.q) { const s = q.q.toLowerCase(); rows = rows.filter((f) => [f.nazwa, f.opis, ...f.oferta].join(" ").toLowerCase().includes(s)); }
    const last = db.prepare("SELECT o.gwiazdki, o.komentarz, f.nazwa od FROM oceny o JOIN firmy f ON f.id=o.odId WHERE o.dlaId=? AND o.komentarz IS NOT NULL ORDER BY o.utworzono DESC, o.rowid DESC LIMIT 1");
    return rows.map((f) => ({ ...f, opinia: last.get(f.id) || null }));
  });
  on("GET", "/api/firmy/:id", (q, p) => {
    const f = firm(firmRow.get(p.id)) || fail(404, "Nie ma takiej firmy");
    return {
      ...f,
      opinie: db.prepare(`SELECT o.gwiazdki, o.komentarz, o.utworzono, p.tytul, f.nazwa od FROM oceny o
        JOIN potrzeby p ON p.id=o.potrzebaId JOIN firmy f ON f.id=o.odId WHERE o.dlaId=? ORDER BY o.utworzono DESC`).all(p.id),
      ogloszenia: db.prepare("SELECT * FROM potrzeby WHERE firmaId=? ORDER BY utworzono DESC").all(p.id).map(need),
      wykonane: db.prepare("SELECT * FROM potrzeby WHERE wykonawcaId=? ORDER BY utworzono DESC").all(p.id).map(need),
    };
  });
  on("POST", "/api/firmy", (q, p, b) => {
    const B = branzeMap();
    const branze = (b.branze || []).filter((x) => B[x]);
    if (!branze.length) fail(400, "Wybierz co najmniej jedną branżę");
    const id = uid("f");
    db.prepare(`INSERT INTO firmy (id,nazwa,typ,branze,opis,oferta,miejscowosc,adres,nip,regon,forma,zatwierdzony,lat,lng) VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?,?)`).run(
      id, req1(b.nazwa, "nazwa"), b.forma === "gospodarstwo" ? "gospodarstwo" : "firma", JSON.stringify(branze), b.opis || null,
      JSON.stringify(String(b.oferta || "").split(/[,\n]/).map((s) => s.trim()).filter(Boolean)),
      b.miejscowosc || "Kraśnik", b.adres || null, b.nip || null, b.regon || null, b.forma || null,
      50.925 + (Math.random() - 0.5) * 0.02, 22.22 + (Math.random() - 0.5) * 0.03);
    log(`Nowa firma w sieci: ${b.nazwa}`);
    return firm(firmRow.get(id));
  });
  // Edycja własnego profilu (firma przejmuje profil założony z danych publicznych i go uzupełnia).
  on("POST", "/api/firmy/:id", (q, p, b, req) => {
    const f = me(req); if (f.id !== p.id) fail(403, "Możesz edytować tylko swój profil");
    const B = branzeMap();
    const list = (v) => JSON.stringify((Array.isArray(v) ? v : String(v ?? "").split(/[,\n]/)).map((s) => String(s).trim()).filter(Boolean).slice(0, 20));
    const branze = (b.branze || []).filter((x) => B[x]);
    if (!branze.length) fail(400, "Wybierz co najmniej jedną branżę");
    db.prepare(`UPDATE firmy SET nazwa=?, opis=?, oferta=?, szukamy=?, branze=?, telefon=?, email=?, www=?, miejscowosc=?, adres=?, sms=?, zasieg=?,
      forma=COALESCE(?, forma), regon=COALESCE(?, regon), nip=COALESCE(nip, ?) WHERE id=?`).run(
      req1(b.nazwa, "nazwa"), b.opis || null, list(b.oferta), list(b.szukamy), JSON.stringify(branze), b.telefon || null, b.email || null,
      b.www || null, b.miejscowosc || null, b.adres || null, b.sms ? 1 : 0, Math.min(100, Math.max(5, Number(b.zasieg) || 30)),
      b.forma || null, b.regon || null, b.nip || null, f.id);
    log(`Zaktualizowano profil: ${b.nazwa}`);
    return firm(firmRow.get(f.id));
  });
  on("POST", "/api/firmy/:id/zatwierdz", (q, p, b, req) => {
    const f = me(req); if (f.id !== p.id) fail(403, "Profil zatwierdza tylko sama firma");
    db.prepare("UPDATE firmy SET zatwierdzony=1 WHERE id=?").run(f.id);
    log(`${f.nazwa} przejęła i zatwierdziła swój profil`);
    return firm(firmRow.get(f.id));
  });
  // Okazje: otwarte ogłoszenia z branż firmy, w zasięgu (km), bez własnych.
  on("GET", "/api/firmy/:id/okazje", (q, p) => {
    const f = firm(firmRow.get(p.id)) || fail(404, "Nie ma takiej firmy");
    return db.prepare("SELECT * FROM potrzeby WHERE status='otwarta' AND firmaId<>? ORDER BY utworzono DESC").all(f.id)
      .filter((n) => f.branze.includes(n.branza)).map(need)
      .map((n) => ({ ...n, km: km(f, firmRow.get(n.firmaId)) })).filter((n) => n.km == null || n.km <= f.zasieg);
  });
  on("GET", "/api/firmy/:id/aktywnosc", (q, p) => ({
    odpowiedzi: db.prepare(`SELECT o.*, p.tytul, p.status pstatus FROM odpowiedzi o JOIN potrzeby p ON p.id=o.potrzebaId
      WHERE o.firmaId=? ORDER BY o.utworzono DESC`).all(p.id),
  }));
  on("POST", "/api/firmy/:id/weryfikuj", (q, p, b, req) => {
    if (me(req).typ !== "instytucja") fail(403, "Weryfikuje tylko operator sieci (KCPiI)");
    db.prepare("UPDATE firmy SET zweryfikowana=1 WHERE id=?").run(p.id);
    log(`Zweryfikowano: ${firmRow.get(p.id)?.nazwa}`);
    return firm(firmRow.get(p.id));
  });

  on("GET", "/api/potrzeby", (q) => {
    const st = (q.status || "otwarta").split(",");
    let rows = db.prepare(`SELECT * FROM potrzeby WHERE status IN (${st.map(() => "?").join(",")}) ORDER BY utworzono DESC`).all(...st).map(need);
    if (q.branza) rows = rows.filter((n) => n.branza === q.branza);
    if (q.q) { const s = q.q.toLowerCase(); rows = rows.filter((n) => [n.tytul, n.opis].join(" ").toLowerCase().includes(s)); }
    return rows;
  });
  on("GET", "/api/potrzeby/:id", (q, p) => {
    const n = needOr404(p.id);
    return {
      ...need(n),
      lista: db.prepare("SELECT * FROM odpowiedzi WHERE potrzebaId=? ORDER BY utworzono, rowid").all(p.id).map((o) => ({ ...o, firma: short(o.firmaId) })),
      dopasowani: n.status === "otwarta" ? dopasuj(n) : [],
      ocena: db.prepare("SELECT * FROM oceny WHERE potrzebaId=?").all(p.id),
    };
  });
  on("POST", "/api/potrzeby", (q, p, b, req) => {
    const f = me(req);
    if (!branzeMap()[b.branza]) fail(400, "Wybierz branżę");
    const id = uid("n");
    db.prepare("INSERT INTO potrzeby (id,firmaId,branza,tytul,opis,ilosc,budzet,termin) VALUES (?,?,?,?,?,?,?,?)").run(
      id, f.id, b.branza, req1(b.tytul, "tytuł"), b.opis || null, b.ilosc || null, b.budzet || null, b.termin || null);
    const n = db.prepare("SELECT * FROM potrzeby WHERE id=?").get(id);
    const m = dopasuj(n);
    const sms = m.filter((x) => firmRow.get(x.id).sms).length;
    log(`${f.nazwa} szuka: ${b.tytul} → powiadomiono ${m.length} firm z branży (${sms} SMS)`);
    return { ...need(n), powiadomiono: m.length, sms };
  });
  on("POST", "/api/potrzeby/:id/odpowiedzi", (q, p, b, req) => {
    const f = me(req), n = needOr404(p.id);
    if (n.status !== "otwarta") fail(409, "Ogłoszenie nie przyjmuje już odpowiedzi");
    if (n.firmaId === f.id) fail(409, "Nie można odpowiedzieć na własne ogłoszenie");
    db.prepare(`INSERT INTO odpowiedzi (id,potrzebaId,firmaId,wiadomosc,cena,termin) VALUES (?,?,?,?,?,?)
      ON CONFLICT(potrzebaId,firmaId) DO UPDATE SET wiadomosc=excluded.wiadomosc, cena=excluded.cena, termin=excluded.termin, status='wyslana'`)
      .run(uid("o"), n.id, f.id, req1(b.wiadomosc, "wiadomość"), b.cena || null, b.termin || null);
    log(`${f.nazwa} odpowiada na: ${n.tytul}`);
    return { ok: true };
  });
  on("POST", "/api/odpowiedzi/:id/przyjmij", (q, p, b, req) => {
    const f = me(req);
    const o = db.prepare("SELECT * FROM odpowiedzi WHERE id=?").get(p.id) || fail(404, "Nie ma takiej odpowiedzi");
    const n = needOr404(o.potrzebaId);
    if (n.firmaId !== f.id) fail(403, "Tylko autor ogłoszenia wybiera wykonawcę");
    if (n.status !== "otwarta") fail(409, "Wykonawca już wybrany");
    db.prepare("UPDATE odpowiedzi SET status=CASE WHEN id=? THEN 'przyjeta' ELSE 'odrzucona' END WHERE potrzebaId=?").run(o.id, n.id);
    db.prepare("UPDATE potrzeby SET status='uzgodniona', wykonawcaId=?, uzgodnionyTermin=? WHERE id=?").run(o.firmaId, b.termin || o.termin, n.id);
    log(`Uzgodniono: ${n.tytul} → ${firmRow.get(o.firmaId).nazwa}`);
    return { ok: true };
  });
  on("POST", "/api/potrzeby/:id/zrealizowana", (q, p, b, req) => {
    const f = me(req), n = needOr404(p.id);
    if (n.firmaId !== f.id) fail(403, "Tylko autor ogłoszenia potwierdza realizację");
    if (n.status !== "uzgodniona") fail(409, "Najpierw wybierz wykonawcę");
    db.prepare("UPDATE potrzeby SET status='zrealizowana', zrealizowano=date('now') WHERE id=?").run(n.id);
    log(`Zrealizowano lokalnie: ${n.tytul}`);
    return { ok: true };
  });
  on("POST", "/api/potrzeby/:id/ocena", (q, p, b, req) => {
    const f = me(req), n = needOr404(p.id);
    if (n.status !== "zrealizowana") fail(409, "Ocenić można po realizacji");
    const dla = f.id === n.firmaId ? n.wykonawcaId : f.id === n.wykonawcaId ? n.firmaId : fail(403, "Ocenia tylko strona umowy");
    const g = Number(b.gwiazdki); if (!(g >= 1 && g <= 5)) fail(400, "Ocena 1–5");
    db.prepare(`INSERT INTO oceny (id,potrzebaId,odId,dlaId,gwiazdki,komentarz) VALUES (?,?,?,?,?,?)
      ON CONFLICT(potrzebaId,odId) DO UPDATE SET gwiazdki=excluded.gwiazdki, komentarz=excluded.komentarz`)
      .run(uid("r"), n.id, f.id, dla, g, b.komentarz || null);
    log(`Ocena ${g}★ dla: ${firmRow.get(dla).nazwa}`);
    return { ok: true };
  });
  on("POST", "/api/potrzeby/:id/anuluj", (q, p, b, req) => {
    const f = me(req), n = needOr404(p.id);
    if (n.firmaId !== f.id) fail(403, "Tylko autor może anulować");
    db.prepare("UPDATE potrzeby SET status='anulowana' WHERE id=?").run(n.id);
    return { ok: true };
  });

  on("GET", "/api/szukaj", (q) => szukaj(q.q || ""));
  on("GET", "/api/panel", () => panel());
  on("POST", "/api/reset", () => seed(db));

  // ---------- obsługa żądań ----------
  const PUB = join(ROOT, "public");
  const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json; charset=utf-8", ".webmanifest": "application/manifest+json" };

  return async function handle(req, res) {
    const url = new URL(req.url, "http://x");
    try {
      if (url.pathname.startsWith("/api/")) {
        let body = {};
        if (req.method === "POST") {
          let raw = ""; for await (const ch of req) raw += ch;
          body = raw ? JSON.parse(raw) : {};
        }
        for (const r of routes) {
          const m = r.m === req.method && url.pathname.match(r.re);
          if (m) {
            const out = r.fn(Object.fromEntries(url.searchParams), m.groups || {}, body, req);
            res.writeHead(200, { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*" });
            return res.end(JSON.stringify(out));
          }
        }
        fail(404, "Nie ma takiego adresu");
      }
      if (req.method === "OPTIONS") { res.writeHead(204, { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type,x-firma" }); return res.end(); }
      const page = { "/": "index.html", "/app": "app.html", "/app/": "app.html" }[url.pathname];
      const path = normalize(join(PUB, page || decodeURIComponent(url.pathname)));
      if (!path.startsWith(PUB)) fail(403, "Brak dostępu");
      const data = await readFile(path).catch(() => readFile(join(PUB, "index.html")));
      res.writeHead(200, { "content-type": TYPES[extname(path)] || "text/html; charset=utf-8" });
      res.end(data);
    } catch (e) {
      const code = e.code && Number.isInteger(e.code) ? e.code : e instanceof SyntaxError ? 400 : 500;
      if (code === 500) console.error(e);
      res.writeHead(code, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: e.message }));
    }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.argv[2]) || 8080;
  http.createServer(createApp(open())).listen(port, () => {
    console.log(`Kraśnik Razem działa: http://localhost:${port}`);
    for (const list of Object.values(networkInterfaces())) for (const a of list || [])
      if (a.family === "IPv4" && !a.internal) console.log(`  w tej samej sieci: http://${a.address}:${port}`);
  });
}
