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
import { trasy, SZACUNEK } from "./trasy.js";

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
  // Terminowość: odsetek zleceń oddanych w terminie (z ocen zleceniodawców).
  const punctQ = db.prepare("SELECT COUNT(*) n, SUM(wTerminie) ok FROM oceny WHERE dlaId=? AND wTerminie IS NOT NULL");
  const punctOf = (id) => { const r = punctQ.get(id); return r.n ? { proc: Math.round((r.ok / r.n) * 100), n: r.n } : null; };
  const firm = (f) => {
    if (!f) return f;
    const x = { ...f, branze: P(f.branze), pkd: P(f.pkd), oferta: P(f.oferta), szukamy: P(f.szukamy || "[]"), dostepnosc: P(f.dostepnosc || "[]"),
      zweryfikowana: !!f.zweryfikowana, realna: !!f.realna, sms: !!f.sms, zatwierdzony: !!f.zatwierdzony,
      ocena: ratingOf.get(f.id), realizacje: doneOf.get(f.id).n, terminowosc: punctOf(f.id) };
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
  const kat = (n) => { const k = P(n.kategorie || "[]"); return k.length ? k : [n.branza]; };
  const need = (n) => n && ({ ...n, kategorie: kat(n), pilne: !!n.pilne, przyklad: !!n.przyklad,
    lancuch: n.lancuchId ? db.prepare("SELECT id, tytul FROM lancuchy WHERE id=?").get(n.lancuchId) : null, firma: short(n.firmaId), wykonawca: n.wykonawcaId ? short(n.wykonawcaId) : null,
    odpowiedzi: db.prepare("SELECT COUNT(*) n FROM odpowiedzi WHERE potrzebaId=?").get(n.id).n });

  // Dopasowanie: firmy z tej branży, bez ogłoszeniodawcy; zweryfikowane i dobrze oceniane wyżej, bliżej wyżej.
  function dopasuj(n) {
    const owner = firmRow.get(n.firmaId);
    const K = kat(n);
    return db.prepare("SELECT * FROM firmy WHERE id<>?").all(n.firmaId).map(firm).filter((f) => f.branze.some((b) => K.includes(b))).map((f) => {
        const d = km(owner, f);
        const score = (f.zweryfikowana ? 2 : 0) + (f.ocena.avg || 0) * 0.6 + f.realizacje * 0.3 - (d ?? 10) / 15;
        const why = [f.zweryfikowana && "zweryfikowana", f.ocena.n && `${f.ocena.avg}★ (${f.ocena.n})`, d != null && `${String(d).replace(".", ",")} km`].filter(Boolean);
        return { ...short(f.id), oferta: f.oferta, km: d, score, dlaczego: why.join(" · ") };
      }).sort((a, b) => b.score - a.score).slice(0, 6);
  }

  // Rdzenie słów (pierwsze 5 liter, bez polskich znaków) i podobieństwo tekstów 0..1.
  const STEM_STOP = new Set(["kto", "ktor", "mi", "dla", "nas", "jest", "w", "z", "na", "do", "i", "oraz", "potrz", "szuka", "moze", "zrobi", "usług", "uslug"]);
  const stems = (t) => String(t || "").split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2)
    .map((w) => w.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").slice(0, 5)).filter((w) => !STEM_STOP.has(w));
  const sim = (a, b) => { const A = [...new Set(stems(a))], B = new Set(stems(b)); if (!A.length) return 0; return A.filter((w) => B.has(w) || [...B].some((x) => x.length >= 4 && w.length >= 4 && (x.startsWith(w) || w.startsWith(x)))).length / A.length; };

  // Rekomendacje dla wybranej firmy i działu: przejrzysty wynik punktowy z uzasadnieniem.
  const DZIALY = {
    sprzedaz: { nazwa: "Sprzedaż", opis: "Ogłoszenia, na które Twoja firma może złożyć ofertę (pasują do Waszej oferty i branż).", typ: "ogloszenia" },
    zakupy: { nazwa: "Zakupy", opis: "Dostawcy tego, co Wasza firma regularnie kupuje (pole „Czego regularnie szukacie”).", typ: "dostawcy" },
    produkcja: { nazwa: "Produkcja", opis: "Podwykonawcy, obróbka i serwis maszyn w okolicy.", typ: "dostawcy", branze: ["produkcja", "motoryzacja", "energia", "drewno"] },
    logistyka: { nazwa: "Logistyka", opis: "Przewoźnicy i magazyny blisko Twojej firmy.", typ: "dostawcy", branze: ["tsl"] },
    kadry: { nazwa: "Kadry i BHP", opis: "Rekrutacja, szkolenia i BHP dla pracowników.", typ: "dostawcy", branze: ["kadry", "edukacja", "bezpieczenstwo"] },
    marketing: { nazwa: "Marketing", opis: "Druk, reklama, strony www i sklepy internetowe.", typ: "dostawcy", branze: ["marketing", "it"] },
    administracja: { nazwa: "Administracja i finanse", opis: "Księgowość, prawo, IT dla biura.", typ: "dostawcy", branze: ["finanse", "it"] },
  };
  function rekomendacje(firmaId, dzialId) {
    const me = firm(firmRow.get(firmaId)) || fail(404, "Nie ma takiej firmy");
    const D = DZIALY[dzialId] || fail(400, "Nieznany dział");
    const B = branzeMap(), near = (d) => (d == null ? 0 : Math.max(0, 1 - d / me.zasieg));
    let out = [];
    if (D.typ === "ogloszenia") {
      const oferta = [...me.oferta, me.opis].join(" ");
      out = db.prepare("SELECT * FROM potrzeby WHERE status='otwarta' AND firmaId<>?").all(me.id).map(need).map((n) => {
        const d = km(me, firmRow.get(n.firmaId)), br = n.kategorie.some((k) => me.branze.includes(k)), s = sim(`${n.tytul} ${n.opis || ""}`, oferta);
        const pts = [[br, 40, "ogłoszenie z Waszej branży"], [s > 0, Math.round(35 * s), `pasuje do oferty (${Math.round(s * 100)}% słów)`],
          [n.pilne, 10, "pilne: większa szansa na szybkie zlecenie"], [d != null && d <= me.zasieg, Math.round(10 * near(d)), `${String(d).replace(".", ",")} km od Was`],
          [n.odpowiedzi === 0, 5, "nikt jeszcze nie złożył oferty"]].filter((x) => x[0] && x[1] > 0);
        return { typ: "ogloszenie", id: n.id, nazwa: n.tytul, kto: n.firma?.nazwa, wynik: pts.reduce((a, x) => a + x[1], 0), powody: pts.map((x) => `+${x[1]} ${x[2]}`), relevant: br || s > 0 };
      }).filter((x) => x.relevant);
    } else {
      const want = me.szukamy.join(" ");
      out = db.prepare("SELECT * FROM firmy WHERE id<>?").all(me.id).map(firm).filter((f) => f.typ !== "instytucja").map((f) => {
        const text = [f.nazwa, f.opis, ...f.oferta, ...f.branze.map((b) => B[b]?.nazwa)].join(" ");
        const s = want ? sim(want, text) : 0, br = (D.branze || []).some((b) => f.branze.includes(b)), d = km(me, f);
        const pts = [[br, 30, `działa w branży: ${f.branze.filter((b) => (D.branze || []).includes(b)).map((b) => B[b]?.nazwa).join(", ")}`],
          [s > 0, Math.round(30 * s), `oferuje to, czego szukacie (${Math.round(s * 100)}% pozycji)`],
          [f.zweryfikowana, 10, "zweryfikowana przez KCPiI"], [f.ocena.n, Math.round(((f.ocena.avg || 0) / 5) * 10), `ocena ${String(f.ocena.avg).replace(".", ",")}/5 (${f.ocena.n})`],
          [f.terminowosc, Math.round((f.terminowosc?.proc || 0) / 10), `${f.terminowosc?.proc}% zleceń w terminie`],
          [d != null && d <= me.zasieg, Math.round(10 * near(d)), `${String(d).replace(".", ",")} km od Was`]].filter((x) => x[0] && x[1] > 0);
        return { typ: "firma", id: f.id, nazwa: f.nazwa, kto: f.miejscowosc, przyklad: !f.realna, wynik: pts.reduce((a, x) => a + x[1], 0), powody: pts.map((x) => `+${x[1]} ${x[2]}`), relevant: dzialId === "zakupy" ? s > 0 : br };
      }).filter((x) => x.relevant);
    }
    out.sort((a, b) => b.wynik - a.wynik);
    return { dzial: dzialId, nazwa: D.nazwa, opis: D.opis, wyniki: out.slice(0, 8).map(({ relevant, ...x }) => ({ ...x, wynik: Math.min(100, x.wynik) })),
      brak: dzialId === "zakupy" && !me.szukamy.length ? "Uzupełnij w profilu pole „Czego regularnie szukacie”, a pokażemy dostawców." : null };
  }

  // Powiadomienia na żywo (Server-Sent Events): firma otwarta na telefonie dostaje sygnał, gdy pojawi się pasujące ogłoszenie.
  const listeners = new Map(); // firmaId -> Set(res)
  const notify = (firmaId, ev) => { for (const r of listeners.get(firmaId) || []) r.write(`data: ${JSON.stringify(ev)}\n\n`); };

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
      watki: c("SELECT COUNT(*) n FROM watki WHERE dziedzina=?", b.id), specjalisci: c("SELECT COUNT(*) n FROM specjalisci WHERE dziedzina=?", b.id),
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
      kontakty: db.prepare("SELECT * FROM kontakty WHERE status='nowa' ORDER BY utworzono DESC, rowid DESC").all(),
      lancuchy: db.prepare("SELECT COUNT(*) n FROM lancuchy").get().n,
      specjalisci: c("SELECT COUNT(*) n FROM specjalisci"), watki: c("SELECT COUNT(*) n FROM watki"),
      kompetencje: umiejetnosci().slice(0, 10),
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
      specjalisci: db.prepare("SELECT * FROM specjalisci WHERE firmaId=? ORDER BY lata DESC").all(p.id).map(spec),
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
    db.prepare("UPDATE firmy SET dostepnosc=?, kontaktPref=? WHERE id=?").run(JSON.stringify(Array.isArray(b.dostepnosc) ? b.dostepnosc : []), b.kontaktPref || null, f.id);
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
      .filter((n) => kat(n).some((k) => f.branze.includes(k))).map(need)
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
    if (q.branza) rows = rows.filter((n) => n.kategorie.includes(q.branza));
    if (q.q) { const s = q.q.toLowerCase(); rows = rows.filter((n) => [n.tytul, n.opis, n.ilosc].join(" ").toLowerCase().includes(s)); }
    if (q.pilne) rows = rows.filter((n) => n.pilne);
    if (q.typ === "lancuch") rows = rows.filter((n) => n.lancuchId); else if (q.typ === "pojedyncze") rows = rows.filter((n) => !n.lancuchId);
    if (q.termin) { const lim = Date.now() + Number(q.termin) * 864e5; rows = rows.filter((n) => n.termin && new Date(n.termin) <= lim); }
    if (q.zweryfikowani) rows = rows.filter((n) => n.firma?.zweryfikowana);
    if (q.bez_odpowiedzi) rows = rows.filter((n) => n.odpowiedzi === 0);
    if (q.km && q.od) { const o = firmRow.get(q.od); rows = rows.filter((n) => { const d = km(o, firmRow.get(n.firmaId)); return d == null || d <= Number(q.km); }); }
    const sorts = { termin: (a, b) => (a.termin || "9999").localeCompare(b.termin || "9999"), odpowiedzi: (a, b) => a.odpowiedzi - b.odpowiedzi,
      pilne: (a, b) => b.pilne - a.pilne || (a.termin || "9999").localeCompare(b.termin || "9999") };
    if (sorts[q.sort]) rows.sort(sorts[q.sort]);
    return rows;
  });
  on("GET", "/api/potrzeby/:id", (q, p) => {
    const n = needOr404(p.id);
    return {
      ...need(n),
      lista: db.prepare("SELECT * FROM odpowiedzi WHERE potrzebaId=? ORDER BY utworzono, rowid").all(p.id).map((o) => ({ ...o, firma: short(o.firmaId),
        rozmowa: db.prepare("SELECT w.*, f.nazwa od FROM wiadomosci w JOIN firmy f ON f.id=w.firmaId WHERE odpowiedzId=? ORDER BY w.utworzono, w.rowid").all(o.id) })),
      dopasowani: n.status === "otwarta" ? dopasuj(n) : [],
      ocena: db.prepare("SELECT * FROM oceny WHERE potrzebaId=?").all(p.id),
    };
  });
  on("POST", "/api/potrzeby", (q, p, b, req) => {
    const f = me(req);
    const B = branzeMap();
    const K = [...new Set([...(Array.isArray(b.kategorie) ? b.kategorie : []), b.branza].filter((x) => B[x]))];
    if (!K.length) fail(400, "Wybierz co najmniej jedną kategorię");
    const id = uid("n");
    db.prepare("INSERT INTO potrzeby (id,firmaId,branza,kategorie,pilne,tytul,opis,ilosc,budzet,termin) VALUES (?,?,?,?,?,?,?,?,?,?)").run(
      id, f.id, K[0], JSON.stringify(K), b.pilne ? 1 : 0, req1(b.tytul, "tytuł"), b.opis || null, b.ilosc || null, b.budzet || null, b.termin || null);
    const n = db.prepare("SELECT * FROM potrzeby WHERE id=?").get(id);
    const m = dopasuj(n);
    const sms = m.filter((x) => firmRow.get(x.id).sms).length;
    log(`${f.nazwa} szuka: ${b.tytul} → powiadomiono ${m.length} firm z branży (${sms} SMS)`);
    m.forEach((x) => notify(x.id, { typ: "ogloszenie", id, tytul: n.tytul, od: f.nazwa, km: x.km, pilne: !!n.pilne }));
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
    notify(n.firmaId, { typ: "oferta", id: n.id, tytul: n.tytul, od: f.nazwa, cena: b.cena || null });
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
    const wt = b.wTerminie == null || b.wTerminie === "" ? null : (b.wTerminie === true || b.wTerminie === "1" || b.wTerminie === 1 ? 1 : 0);
    db.prepare(`INSERT INTO oceny (id,potrzebaId,odId,dlaId,gwiazdki,komentarz,wTerminie) VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(potrzebaId,odId) DO UPDATE SET gwiazdki=excluded.gwiazdki, komentarz=excluded.komentarz, wTerminie=excluded.wTerminie`)
      .run(uid("r"), n.id, f.id, dla, g, b.komentarz || null, f.id === n.firmaId ? wt : null);
    log(`Ocena ${g}★ dla: ${firmRow.get(dla).nazwa}`);
    return { ok: true };
  });
  on("POST", "/api/potrzeby/:id/anuluj", (q, p, b, req) => {
    const f = me(req), n = needOr404(p.id);
    if (n.firmaId !== f.id) fail(403, "Tylko autor może anulować");
    db.prepare("UPDATE potrzeby SET status='anulowana' WHERE id=?").run(n.id);
    return { ok: true };
  });

  // Rozmowa przy ofercie: autor ogłoszenia i oferent mogą sobie odpisywać (negocjacja ceny, terminu).
  on("POST", "/api/odpowiedzi/:id/wiadomosci", (q, p, b, req) => {
    const f = me(req);
    const o = db.prepare("SELECT * FROM odpowiedzi WHERE id=?").get(p.id) || fail(404, "Nie ma takiej oferty");
    const n = needOr404(o.potrzebaId);
    if (![o.firmaId, n.firmaId].includes(f.id)) fail(403, "Rozmowa jest tylko między autorem ogłoszenia a oferentem");
    db.prepare("INSERT INTO wiadomosci (id,odpowiedzId,firmaId,tekst) VALUES (?,?,?,?)").run(uid("w"), o.id, f.id, req1(b.tekst, "wiadomość"));
    notify(f.id === o.firmaId ? n.firmaId : o.firmaId, { typ: "wiadomosc", id: n.id, tytul: n.tytul, od: f.nazwa, tekst: String(b.tekst).slice(0, 120) });
    return { ok: true };
  });
  // Do ocenienia: zrealizowane zlecenia, w których firma jeszcze nie wystawiła oceny.
  on("GET", "/api/firmy/:id/do-oceny", (q, p) => db.prepare(`SELECT * FROM potrzeby p WHERE status='zrealizowana' AND (firmaId=? OR wykonawcaId=?)
      AND NOT EXISTS (SELECT 1 FROM oceny o WHERE o.potrzebaId=p.id AND o.odId=?)`).all(p.id, p.id, p.id).map(need));

  // Łańcuch dostaw: jeden produkt, kilka etapów, każdy etap wymaga innej firmy.
  const chain = (id) => {
    const l = db.prepare("SELECT * FROM lancuchy WHERE id=?").get(id) || fail(404, "Nie ma takiego łańcucha");
    const etapy = db.prepare("SELECT * FROM potrzeby WHERE lancuchId=? ORDER BY etap").all(id).map(need);
    const owner = firmRow.get(l.firmaId);
    const Z = zalozenia();
    const km1 = etapy.map((e) => (e.wykonawcaId ? km(owner, firmRow.get(e.wykonawcaId)) : null));
    const lokalnie = km1.filter((x) => x != null);
    const kmLok = lokalnie.reduce((a, x) => a + x, 0);
    const kmZew = lokalnie.length * Z.kmDostawcaZewnetrzny;
    return { ...l, przyklad: !!l.przyklad, firma: short(l.firmaId), etapy: etapy.map((e, i) => ({ ...e, km: km1[i] })),
      gotowe: etapy.filter((e) => e.status !== "otwarta").length,
      transport: { kmLokalnie: Math.round(kmLok * 10) / 10, kmGdybyZewnetrzni: kmZew, zaoszczedzone: Math.round((kmZew - kmLok) * 10) / 10, etapow: lokalnie.length, zalozenie: Z.opis } };
  };
  const zalozenia = () => { try { return JSON.parse(readFileSync(join(ROOT, "data", "zalozenia.json"), "utf8")); } catch { return { kmDostawcaZewnetrzny: 50, opis: "" }; } };
  on("GET", "/api/lancuchy", () => db.prepare("SELECT id FROM lancuchy ORDER BY utworzono DESC").all().map((l) => chain(l.id)));
  on("GET", "/api/lancuchy/:id", (q, p) => chain(p.id));

  // Trasa towaru w łańcuchu i czas dojazdu po adresach (trasy.js: OpenStreetMap Nominatim + OSRM).
  const T = trasy(ROOT);
  const punkt = async (f) => {
    if (!f) return null;
    if (f.lat != null && f.lng != null) return { lat: f.lat, lng: f.lng };
    const g = await T.geokoduj(f.adres || (f.miejscowosc && `${f.miejscowosc}, powiat kraśnicki`)).catch(() => null);
    if (g) db.prepare("UPDATE firmy SET lat=?, lng=? WHERE id=?").run(g.lat, g.lng, f.id);
    return g && { lat: g.lat, lng: g.lng };
  };
  const opisTrasy = (odc) => odc.some((o) => o.zrodlo === "szacunek")
    ? `Bez połączenia z mapą część odcinków to szacunek: odległość w linii prostej ×${String(SZACUNEK.kretosc).replace(".", ",")}, średnio ${SZACUNEK.kmh} km/h.`
    : "Czas jazdy samochodem osobowym po drogach według OpenStreetMap (OSRM), bez korków i postojów. Ciężarówka jedzie zwykle dłużej.";
  on("GET", "/api/lancuchy/:id/trasa", async (q, p) => {
    const l = chain(p.id), owner = firmRow.get(l.firmaId), przewoznicy = [], stops = [];
    for (const e of l.etapy) {
      if (!e.wykonawcaId) continue;
      const f = firmRow.get(e.wykonawcaId);
      // Przewoźnik wiezie towar między punktami, więc nie jest przystankiem na trasie.
      if (e.kategorie.includes("tsl")) { przewoznicy.push(f.nazwa); continue; }
      stops.push({ f, rola: `Etap ${e.etap}: ${e.tytul}` });
    }
    stops.push({ f: owner, rola: "Odbiór u zamawiającego" });
    const punkty = [];
    for (const s of stops) {
      if (punkty.length && punkty[punkty.length - 1].id === s.f.id) { punkty[punkty.length - 1].rola += ` · ${s.rola}`; continue; }
      punkty.push({ id: s.f.id, nazwa: s.f.nazwa, adres: s.f.adres || s.f.miejscowosc, rola: s.rola, ...((await punkt(s.f)) || {}) });
    }
    const odcinki = [];
    for (let i = 1; i < punkty.length; i++) {
      const a = punkty[i - 1], b = punkty[i];
      odcinki.push(a.lat != null && b.lat != null ? await T.przejazd(a, b) : { km: null, min: null, zrodlo: "brak adresu" });
    }
    const ok = odcinki.filter((o) => o.km != null);
    return { punkty, odcinki, przewoznik: przewoznicy.join(", ") || null,
      razem: { km: Math.round(ok.reduce((s, o) => s + o.km, 0) * 10) / 10, min: ok.reduce((s, o) => s + o.min, 0) }, opis: opisTrasy(odcinki) };
  });
  // Logowanie firmy kodem jednorazowym (SMS albo e-mail). Tryb demonstracyjny: nic nie wysyłamy,
  // kod wraca w odpowiedzi i pokazuje się na ekranie. Kod ważny 5 minut, najwyżej 5 prób.
  const kody = new Map();
  const maskuj = (s, typ) => {
    if (!s) return null;
    if (typ === "email") { const [u, d] = String(s).split("@"); return d ? `${u[0]}•••@${d}` : null; }
    const cyfry = String(s).replace(/\D/g, ""); return cyfry.length >= 3 ? `••• ••• ${cyfry.slice(-3)}` : null;
  };
  on("POST", "/api/logowanie/kod", (q, p, b) => {
    const f = firmRow.get(String(b.firmaId || "")) || fail(404, "Nie ma takiej firmy");
    const kanal = b.kanal === "email" && f.email ? "email" : f.telefon ? "sms" : f.email ? "email" : "demo";
    const kod = String(Math.floor(100000 + Math.random() * 900000));
    kody.set(f.id, { kod, wazny: Date.now() + 5 * 60e3, proby: 0 });
    return { kanal, dokad: kanal === "sms" ? maskuj(f.telefon) : kanal === "email" ? maskuj(f.email, "email") : null,
      maSms: !!f.telefon, maEmail: !!f.email, demoKod: kod, waznyMin: 5 };
  });
  on("POST", "/api/logowanie/sprawdz", (q, p, b) => {
    const id = String(b.firmaId || ""), k = kody.get(id);
    if (!k || Date.now() > k.wazny) fail(410, "Kod wygasł. Wyślij nowy.");
    if (++k.proby > 5) { kody.delete(id); fail(429, "Za dużo prób. Wyślij nowy kod."); }
    if (String(b.kod || "").replace(/\D/g, "") !== k.kod) fail(401, `Zły kod. Zostało prób: ${5 - k.proby}.`);
    kody.delete(id);
    return { ok: true, firma: short(id) };
  });

  on("GET", "/api/trasa", async (q) => {
    const z = String(q.z || "").trim(), d = String(q.do || "").trim();
    if (!z || !d) fail(400, "Podaj oba adresy: skąd i dokąd");
    let a, b;
    try { a = await T.geokoduj(z); b = await T.geokoduj(d); } catch { fail(503, "Brak połączenia z mapą OpenStreetMap. Sprawdź internet i spróbuj jeszcze raz."); }
    if (!a) fail(404, `Nie znaleziono adresu: ${z}`);
    if (!b) fail(404, `Nie znaleziono adresu: ${d}`);
    const r = await T.przejazd(a, b);
    return { z: a, do: b, ...r, opis: opisTrasy([r]) };
  });
  on("POST", "/api/lancuchy", (q, p, b, req) => {
    const f = me(req), B = branzeMap();
    const etapy = (b.etapy || []).filter((e) => e && B[e.branza] && String(e.tytul || "").trim());
    if (etapy.length < 2) fail(400, "Łańcuch to co najmniej 2 etapy (różne usługi lub firmy)");
    const id = uid("l");
    db.prepare("INSERT INTO lancuchy (id,firmaId,tytul,opis) VALUES (?,?,?,?)").run(id, f.id, req1(b.tytul, "nazwa produktu"), b.opis || null);
    const ins = db.prepare("INSERT INTO potrzeby (id,firmaId,branza,kategorie,tytul,opis,ilosc,budzet,termin,lancuchId,etap,pilne) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)");
    let pow = 0;
    etapy.forEach((e, i) => {
      const nid = uid("n");
      ins.run(nid, f.id, e.branza, JSON.stringify([e.branza]), e.tytul.trim(), e.opis || null, e.ilosc || null, e.budzet || null, e.termin || b.termin || null, id, i + 1, b.pilne ? 1 : 0);
      const m = dopasuj(db.prepare("SELECT * FROM potrzeby WHERE id=?").get(nid)); pow += m.length;
      m.forEach((x) => notify(x.id, { typ: "ogloszenie", id: nid, tytul: e.tytul.trim(), od: f.nazwa, km: x.km, lancuch: b.tytul }));
    });
    log(`${f.nazwa} buduje łańcuch: ${b.tytul} (${etapy.length} etapy) → powiadomiono ${pow} firm`);
    return { ...chain(id), powiadomiono: pow };
  });

  // Kontakt bez internetu i bez dzwonienia: prośba o oddzwonienie, SMS albo e-mail (osoby starsze, niesłyszące).
  on("POST", "/api/kontakt", (q, p, b) => {
    const sposob = ["telefon", "sms", "email", "spotkanie"].includes(b.sposob) ? b.sposob : fail(400, "Wybierz sposób kontaktu");
    if (sposob !== "email" && !String(b.telefon || "").trim()) fail(400, "Podaj numer telefonu");
    if (sposob === "email" && !String(b.email || "").trim()) fail(400, "Podaj adres e-mail");
    const id = uid("k");
    db.prepare("INSERT INTO kontakty (id,imie,telefon,email,sposob,sprawa) VALUES (?,?,?,?,?,?)").run(id, req1(b.imie, "imię"), b.telefon || null, b.email || null, sposob, b.sprawa || null);
    log(`Prośba o kontakt (${sposob}): ${b.imie}`);
    return { ok: true, id };
  });
  on("GET", "/api/kontakt", () => db.prepare("SELECT * FROM kontakty ORDER BY utworzono DESC, rowid DESC").all());
  on("POST", "/api/kontakt/:id/zalatwione", (q, p) => { db.prepare("UPDATE kontakty SET status='załatwiona' WHERE id=?").run(p.id); return { ok: true }; });

  // ---------- v2.5: specjaliści w firmach i wymiana doświadczeń ----------
  const POZIOM = { 1: "podstawowy", 2: "zaawansowany", 3: "ekspert" };
  const porNa = db.prepare("SELECT COUNT(*) n FROM porady WHERE specjalistaId=?");
  const spec = (x) => x && ({ ...x, umiejetnosci: P(x.umiejetnosci).map((u) => ({ ...u, opis: POZIOM[u.poziom] })), konsultacje: !!x.konsultacje, przyklad: !!x.przyklad,
    firma: short(x.firmaId), porady: porNa.get(x.id).n });
  const specOr404 = (id) => db.prepare("SELECT * FROM specjalisci WHERE id=?").get(id) || fail(404, "Nie ma takiego specjalisty");
  // Umiejętności: "Spawanie TIG: 3" albo obiekty { nazwa, poziom }.
  const parseU = (u) => (Array.isArray(u) ? u : String(u || "").split("\n")).map((x) => {
    if (typeof x === "object" && x) return { nazwa: String(x.nazwa || "").trim(), poziom: Math.min(3, Math.max(1, Number(x.poziom) || 2)) };
    const m = String(x).match(/^(.*?)(?:[:\-–]\s*([123]))?\s*$/); return { nazwa: (m?.[1] || "").trim(), poziom: Number(m?.[2]) || 2 };
  }).filter((x) => x.nazwa).slice(0, 15);
  function umiejetnosci() {
    const M = new Map();
    for (const r of db.prepare("SELECT umiejetnosci, firmaId FROM specjalisci").all()) for (const u of P(r.umiejetnosci)) {
      const k = u.nazwa.toLowerCase(); const e = M.get(k) || { nazwa: u.nazwa, osoby: 0, firmy: new Set(), eksperci: 0 };
      e.osoby++; e.firmy.add(r.firmaId); if (u.poziom === 3) e.eksperci++; M.set(k, e);
    }
    return [...M.values()].map((e) => ({ ...e, firmy: e.firmy.size })).sort((a, b) => b.osoby - a.osoby || a.nazwa.localeCompare(b.nazwa, "pl"));
  }
  const watek = (t) => t && ({ ...t, przyklad: !!t.przyklad, firma: short(t.firmaId),
    porady: db.prepare("SELECT COUNT(*) n FROM porady WHERE watekId=?").get(t.id).n });
  // Kto może pomóc w wątku: specjaliści z tej dziedziny + dopasowanie umiejętności do treści. Wynik z uzasadnieniem.
  function polecani(t) {
    return db.prepare("SELECT * FROM specjalisci WHERE firmaId<>? AND konsultacje=1").all(t.firmaId).map(spec).map((x) => {
      const hit = x.umiejetnosci.filter((u) => sim(u.nazwa, t.tytul + " " + t.tresc) >= 0.5);
      const powody = [x.dziedzina === t.dziedzina && "ta sama dziedzina", ...hit.map((u) => `${u.nazwa} (${u.opis})`), x.lata >= 10 && `${x.lata} lat doświadczenia`].filter(Boolean);
      const wynik = (x.dziedzina === t.dziedzina ? 40 : 0) + hit.reduce((a, u) => a + 15 + u.poziom * 5, 0) + Math.min(10, x.lata || 0);
      return { ...x, wynik: Math.min(100, wynik), powody };
    }).filter((x) => x.wynik >= 45 && (x.dziedzina === t.dziedzina || x.powody.length > 1)).sort((a, b) => b.wynik - a.wynik).slice(0, 5);
  }

  on("GET", "/api/specjalisci", (q) => {
    let rows = db.prepare("SELECT * FROM specjalisci ORDER BY lata DESC").all().map(spec);
    if (q.dziedzina) rows = rows.filter((x) => x.dziedzina === q.dziedzina);
    if (q.konsultacje) rows = rows.filter((x) => x.konsultacje);
    if (q.umiejetnosc) { const u = q.umiejetnosc.toLowerCase(); rows = rows.filter((x) => x.umiejetnosci.some((s) => s.nazwa.toLowerCase() === u)); }
    if (q.q) rows = rows.map((x) => ({ x, s: sim(q.q, [x.stanowisko, ...x.umiejetnosci.map((u) => u.nazwa)].join(" ")) })).filter((r) => r.s > 0).sort((a, b) => b.s - a.s).map((r) => r.x);
    return rows;
  });
  on("GET", "/api/umiejetnosci", () => umiejetnosci());
  on("POST", "/api/specjalisci", (q, p, b, req) => {
    const f = me(req);
    if (!b.zgoda) fail(400, "Potrzebna zgoda pracownika na pokazanie jego kompetencji w sieci");
    const B = branzeMap(); if (!B[b.dziedzina]) fail(400, "Wybierz dziedzinę");
    const U = parseU(b.umiejetnosci); if (!U.length) fail(400, "Dodaj co najmniej jedną umiejętność");
    const id = uid("s");
    db.prepare("INSERT INTO specjalisci (id,firmaId,imie,stanowisko,dziedzina,umiejetnosci,lata,konsultacje) VALUES (?,?,?,?,?,?,?,?)")
      .run(id, f.id, req1(b.imie, "imię"), b.stanowisko || null, b.dziedzina, JSON.stringify(U), Number(b.lata) || null, b.konsultacje === false ? 0 : 1);
    log(`Nowy specjalista w sieci: ${b.stanowisko || b.dziedzina} (${f.nazwa})`);
    return spec(db.prepare("SELECT * FROM specjalisci WHERE id=?").get(id));
  });
  on("POST", "/api/specjalisci/:id", (q, p, b, req) => {
    const f = me(req), x = specOr404(p.id);
    if (x.firmaId !== f.id) fail(403, "Specjalistów edytuje tylko ich firma");
    const U = b.umiejetnosci != null ? parseU(b.umiejetnosci) : P(x.umiejetnosci);
    db.prepare("UPDATE specjalisci SET imie=?, stanowisko=?, dziedzina=?, umiejetnosci=?, lata=?, konsultacje=? WHERE id=?")
      .run(b.imie ?? x.imie, b.stanowisko ?? x.stanowisko, b.dziedzina ?? x.dziedzina, JSON.stringify(U), b.lata != null ? Number(b.lata) || null : x.lata, b.konsultacje != null ? (b.konsultacje ? 1 : 0) : x.konsultacje, x.id);
    return spec(db.prepare("SELECT * FROM specjalisci WHERE id=?").get(x.id));
  });
  on("POST", "/api/specjalisci/:id/usun", (q, p, b, req) => {
    const f = me(req), x = specOr404(p.id);
    if (x.firmaId !== f.id) fail(403, "Specjalistów usuwa tylko ich firma");
    db.prepare("DELETE FROM specjalisci WHERE id=?").run(x.id); return { ok: true };
  });

  on("GET", "/api/wymiana", (q) => {
    let rows = db.prepare("SELECT * FROM watki ORDER BY utworzono DESC, rowid DESC").all().map(watek);
    if (q.dziedzina) rows = rows.filter((t) => t.dziedzina === q.dziedzina);
    if (q.rodzaj) rows = rows.filter((t) => t.rodzaj === q.rodzaj);
    if (q.bez_porad) rows = rows.filter((t) => !t.porady);
    if (q.q) { const s = q.q.toLowerCase(); rows = rows.filter((t) => (t.tytul + " " + t.tresc).toLowerCase().includes(s)); }
    return rows;
  });
  on("GET", "/api/wymiana/:id", (q, p) => {
    const t = db.prepare("SELECT * FROM watki WHERE id=?").get(p.id) || fail(404, "Nie ma takiego wątku");
    const porady = db.prepare("SELECT * FROM porady WHERE watekId=? ORDER BY utworzono, rowid").all(t.id).map((a) => {
      const pom = P(a.pomocne); return { ...a, pomocne: pom.length, pomocneOd: pom, firma: short(a.firmaId), specjalista: a.specjalistaId ? spec(db.prepare("SELECT * FROM specjalisci WHERE id=?").get(a.specjalistaId)) : null };
    });
    return { ...watek(t), porady, polecani: polecani(t) };
  });
  on("POST", "/api/wymiana", (q, p, b, req) => {
    const f = me(req);
    const rodzaj = ["pytanie", "doswiadczenie"].includes(b.rodzaj) ? b.rodzaj : "pytanie";
    if (!branzeMap()[b.dziedzina]) fail(400, "Wybierz dziedzinę");
    const id = uid("t");
    db.prepare("INSERT INTO watki (id,firmaId,rodzaj,dziedzina,tytul,tresc) VALUES (?,?,?,?,?,?)").run(id, f.id, rodzaj, b.dziedzina, req1(b.tytul, "tytuł"), req1(b.tresc, "treść"));
    const t = db.prepare("SELECT * FROM watki WHERE id=?").get(id);
    log(`${rodzaj === "pytanie" ? "Pytanie" : "Doświadczenie"} w wymianie: ${t.tytul} (${f.nazwa})`);
    // Powiadom firmy, których specjaliści mogą pomóc.
    const fids = new Set(polecani(t).map((x) => x.firmaId));
    fids.forEach((fid) => notify(fid, { typ: "pytanie", id, tytul: t.tytul, od: f.nazwa, watek: true }));
    return { ...watek(t), powiadomiono: fids.size };
  });
  on("POST", "/api/wymiana/:id/porady", (q, p, b, req) => {
    const f = me(req);
    const t = db.prepare("SELECT * FROM watki WHERE id=?").get(p.id) || fail(404, "Nie ma takiego wątku");
    let sid = b.specjalistaId || null;
    if (sid) { const x = specOr404(sid); if (x.firmaId !== f.id) fail(403, "Możesz wskazać tylko specjalistę z Twojej firmy"); }
    const id = uid("p");
    db.prepare("INSERT INTO porady (id,watekId,firmaId,specjalistaId,tresc) VALUES (?,?,?,?,?)").run(id, t.id, f.id, sid, req1(b.tresc, "treść"));
    if (t.firmaId !== f.id) notify(t.firmaId, { typ: "porada", id: t.id, tytul: t.tytul, od: f.nazwa, watek: true });
    return { ok: true, id };
  });
  on("POST", "/api/porady/:id/pomocna", (q, p, b, req) => {
    const f = me(req);
    const a = db.prepare("SELECT * FROM porady WHERE id=?").get(p.id) || fail(404, "Nie ma takiej porady");
    if (a.firmaId === f.id) fail(409, "Nie można ocenić własnej porady");
    const pom = new Set(P(a.pomocne)); pom.has(f.id) ? pom.delete(f.id) : pom.add(f.id);
    db.prepare("UPDATE porady SET pomocne=? WHERE id=?").run(JSON.stringify([...pom]), a.id);
    return { pomocne: pom.size, moja: pom.has(f.id) };
  });

  on("GET", "/api/szukaj", (q) => szukaj(q.q || ""));
  on("GET", "/api/panel", () => panel());
  on("GET", "/api/dzialy", () => Object.entries(DZIALY).map(([id, d]) => ({ id, nazwa: d.nazwa, opis: d.opis })));
  on("GET", "/api/firmy/:id/rekomendacje", (q, p) => rekomendacje(p.id, q.dzial || "sprzedaz"));
  // Adresy, pod którymi serwer jest dostępny w sieci lokalnej (do kodu QR na prezentacji).
  on("GET", "/api/adres", () => Object.values(networkInterfaces()).flat().filter((a) => a && a.family === "IPv4" && !a.internal).map((a) => a.address));
  on("POST", "/api/reset", () => seed(db));

  // ---------- obsługa żądań ----------
  const PUB = join(ROOT, "public");
  const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json; charset=utf-8", ".webmanifest": "application/manifest+json" };

  return async function handle(req, res) {
    const url = new URL(req.url, "http://x");
    try {
      if (url.pathname === "/api/zdarzenia") {
        const id = url.searchParams.get("firma") || "";
        res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
        res.write(": ok\n\n");
        if (!listeners.has(id)) listeners.set(id, new Set());
        listeners.get(id).add(res);
        const ping = setInterval(() => res.write(": ping\n\n"), 25000);
        req.on("close", () => { clearInterval(ping); listeners.get(id)?.delete(res); });
        return;
      }
      if (url.pathname.startsWith("/api/")) {
        let body = {};
        if (req.method === "POST") {
          let raw = ""; for await (const ch of req) raw += ch;
          body = raw ? JSON.parse(raw) : {};
        }
        for (const r of routes) {
          const m = r.m === req.method && url.pathname.match(r.re);
          if (m) {
            const out = await r.fn(Object.fromEntries(url.searchParams), m.groups || {}, body, req);
            res.writeHead(200, { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*" });
            return res.end(JSON.stringify(out));
          }
        }
        fail(404, "Nie ma takiego adresu");
      }
      if (req.method === "OPTIONS") { res.writeHead(204, { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type,x-firma" }); return res.end(); }
      const page = { "/": "index.html", "/app": "app.html", "/app/": "app.html", "/regulamin": "regulamin.html", "/prezentacja": "prezentacja.html", "/telefon": "telefon.html", "/logowanie": "logowanie.html" }[url.pathname];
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
