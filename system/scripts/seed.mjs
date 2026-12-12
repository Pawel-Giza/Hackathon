// Czyści bazę i wczytuje dane z plików data/*.json.
//   node scripts/seed.mjs            -> branże + realne firmy + przykłady
//   node scripts/seed.mjs --bez-przykladow  -> tylko branże i realne firmy
// Dodawanie branż i firm = edycja plików JSON, bez zmian w kodzie.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { open, wipe, ROOT } from "../db.js";

const readJson = (f) => JSON.parse(readFileSync(join(ROOT, "data", f), "utf8"));
const j = JSON.stringify;

export function seed(db, { przyklady = true } = {}) {
  wipe(db);
  const branze = readJson("branze.json");
  const insB = db.prepare("INSERT INTO branze (id,nazwa,ikona,pkd,kolejnosc) VALUES (?,?,?,?,?)");
  branze.forEach((b, i) => insB.run(b.id, b.nazwa, b.ikona ?? "", j(b.pkd ?? []), i));
  const ids = new Set(branze.map((b) => b.id));

  const insF = db.prepare(`INSERT INTO firmy (id,nazwa,typ,branze,pkd,opis,oferta,miejscowosc,adres,lat,lng,nip,www,zweryfikowana,realna,zrodlo,
    szukamy,email,telefon,sms,zasieg,zatwierdzony,rejestr,forma,regon,krs,dostepnosc) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const addFirm = (f, realna) => {
    for (const b of f.branze ?? []) if (!ids.has(b)) throw new Error(`Firma ${f.id}: nieznana branża "${b}" (dodaj ją w data/branze.json)`);
    insF.run(f.id, f.nazwa, f.typ ?? "firma", j(f.branze ?? []), j(f.pkd ?? []), f.opis ?? null, j(f.oferta ?? []),
      f.miejscowosc ?? null, f.adres ?? null, f.lat ?? null, f.lng ?? null, f.nip ?? null, f.www ?? null,
      f.zweryfikowana ? 1 : 0, realna ? 1 : 0, f.zrodlo ?? null,
      j(f.szukamy ?? []), f.email ?? null, f.telefon ?? null, f.sms ? 1 : 0, f.zasieg ?? 30,
      // Realny podmiot: profil założony z danych publicznych, czeka, aż firma go przejmie i zatwierdzi.
      realna ? (f.zatwierdzony ? 1 : 0) : 1, realna ? (f.rejestr ?? "dane publiczne: " + (f.zrodlo ?? "notatki zespołu")) : null,
      f.forma ?? (f.typ === "gospodarstwo" ? "gospodarstwo" : f.typ === "instytucja" ? "instytucja" : null), f.regon ?? null, f.krs ?? null, j(f.dostepnosc ?? []));
  };
  const realne = readJson("firmy.json");
  realne.forEach((f) => addFirm(f, true));
  let n = { branze: branze.length, realne: realne.length, przyklady: 0, potrzeby: 0 };

  if (przyklady) {
    const p = readJson("przyklady.json");
    p.firmy.forEach((f) => addFirm(f, false));
    n.przyklady = p.firmy.length;
    const insP = db.prepare(`INSERT INTO potrzeby (id,firmaId,branza,tytul,opis,ilosc,budzet,termin,status,wykonawcaId,uzgodnionyTermin,przyklad,zrodlo,utworzono,zrealizowano,kategorie,pilne,lancuchId,etap)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?,datetime('now',?),?,?,?,?,?)`);
    p.potrzeby.forEach((x, i) => {
      insP.run(x.id, x.firmaId, x.branza, x.tytul, x.opis ?? null, x.ilosc ?? null, x.budzet ?? null, x.termin ?? null,
        "otwarta", null, null, x.zrodlo ?? null, `-${i + 1} hours`, null, j(x.kategorie ?? [x.branza]), x.pilne ? 1 : 0, null, null);
    });
    const insL = db.prepare("INSERT INTO lancuchy (id,firmaId,tytul,opis,przyklad,utworzono) VALUES (?,?,?,?,1,datetime('now',?))");
    (p.lancuchy ?? []).forEach((l, i) => {
      insL.run(l.id, l.firmaId, l.tytul, l.opis ?? null, `-${i * 3 + 2} hours`);
      l.etapy.forEach((e, k) => insP.run(`${l.id}-${k + 1}`, l.firmaId, e.branza, e.tytul, e.opis ?? null, e.ilosc ?? null, e.budzet ?? null, e.termin ?? null,
        e.wykonawcaId ? "uzgodniona" : "otwarta", e.wykonawcaId ?? null, e.wykonawcaId ? e.termin ?? null : null, null, `-${i * 3 + 2} hours`, null, j([e.branza]), 0, l.id, k + 1));
    });
    const insO = db.prepare("INSERT INTO odpowiedzi (id,potrzebaId,firmaId,wiadomosc,cena,termin) VALUES (?,?,?,?,?,?)");
    p.odpowiedzi.forEach((o, i) => insO.run(`o-${i + 1}`, o.potrzebaId, o.firmaId, o.wiadomosc, o.cena ?? null, o.termin ?? null));
    const insW = db.prepare("INSERT INTO wiadomosci (id,odpowiedzId,firmaId,tekst) VALUES (?,(SELECT id FROM odpowiedzi WHERE potrzebaId=? LIMIT 1),?,?)");
    (p.wiadomosci ?? []).forEach((w, i) => insW.run(`w-${i + 1}`, w.potrzebaId, w.firmaId, w.tekst));
    const insK = db.prepare("INSERT INTO kontakty (id,imie,telefon,email,sposob,sprawa) VALUES (?,?,?,?,?,?)");
    (p.kontakty ?? []).forEach((k, i) => insK.run(`k-${i + 1}`, k.imie, k.telefon ?? null, k.email ?? null, k.sposob, k.sprawa ?? null));
    const insR = db.prepare("INSERT INTO oceny (id,potrzebaId,odId,dlaId,gwiazdki,komentarz,utworzono,wTerminie) VALUES (?,?,?,?,?,?,COALESCE(?, datetime('now')),?)");
    for (const d of p.zrealizowane) {
      insP.run(d.id, d.firmaId, d.branza, d.tytul, d.opis ?? null, d.ilosc ?? null, d.budzet ?? null, d.termin ?? null,
        "zrealizowana", d.wykonawcaId, d.termin ?? null, null, `-${d.dni ?? 30} days`, d.termin ?? null, j([d.branza]), 0, null, null);
      insR.run(`r-${d.id}`, d.id, d.firmaId, d.wykonawcaId, d.gwiazdki, d.komentarz ?? null, d.termin ?? null, d.wTerminie == null ? null : d.wTerminie ? 1 : 0);
    }
    n.potrzeby = p.potrzeby.length + p.zrealizowane.length;
    // v2.5: specjaliści w firmach i wymiana doświadczeń (dane przykładowe, tylko firmy przykładowe).
    const insS = db.prepare("INSERT INTO specjalisci (id,firmaId,imie,stanowisko,dziedzina,umiejetnosci,lata,konsultacje,przyklad) VALUES (?,?,?,?,?,?,?,?,1)");
    (p.specjalisci ?? []).forEach((x) => insS.run(x.id, x.firmaId, x.imie, x.stanowisko ?? null, x.dziedzina, j(x.umiejetnosci ?? []), x.lata ?? null, x.konsultacje === false ? 0 : 1));
    const insT = db.prepare("INSERT INTO watki (id,firmaId,rodzaj,dziedzina,tytul,tresc,przyklad,utworzono) VALUES (?,?,?,?,?,?,1,datetime('now',?))");
    const insA = db.prepare("INSERT INTO porady (id,watekId,firmaId,specjalistaId,tresc,pomocne,utworzono) VALUES (?,?,?,?,?,?,datetime('now',?))");
    (p.watki ?? []).forEach((t, i) => {
      insT.run(t.id, t.firmaId, t.rodzaj, t.dziedzina, t.tytul, t.tresc, `-${(i + 1) * 5} hours`);
      (t.porady ?? []).forEach((a, k) => insA.run(`${t.id}-p${k + 1}`, t.id, a.firmaId, a.specjalistaId ?? null, a.tresc, j(a.pomocne ?? []), `-${(i + 1) * 5 - k - 1} hours`));
    });
    n.specjalisci = (p.specjalisci ?? []).length; n.watki = (p.watki ?? []).length;
  }
  // Dziennik zdarzeń: ostatnie realizacje (bez komunikatów technicznych).
  const insD = db.prepare("INSERT INTO dziennik (tekst) VALUES (?)");
  if (przyklady) {
    const p = readJson("przyklady.json"), name = Object.fromEntries(p.firmy.map((f) => [f.id, f.nazwa]));
    [...p.zrealizowane].sort((a, b) => (b.dni ?? 30) - (a.dni ?? 30)).forEach((d) =>
      insD.run(`Zrealizowano: ${d.tytul} – ${name[d.wykonawcaId]} dla ${name[d.firmaId]} (${"★".repeat(d.gwiazdki)})`));
  }
  return n;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const n = seed(open(), { przyklady: !process.argv.includes("--bez-przykladow") });
  console.log("Gotowe:", n);
}
