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
  branze.forEach((b, i) => insB.run(b.id, b.nazwa, b.ikona ?? "🏢", j(b.pkd ?? []), i));
  const ids = new Set(branze.map((b) => b.id));

  const insF = db.prepare(`INSERT INTO firmy (id,nazwa,typ,branze,pkd,opis,oferta,miejscowosc,adres,lat,lng,nip,www,zweryfikowana,realna,zrodlo,
    szukamy,email,telefon,sms,zasieg,zatwierdzony,rejestr,forma,regon,krs) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const addFirm = (f, realna) => {
    for (const b of f.branze ?? []) if (!ids.has(b)) throw new Error(`Firma ${f.id}: nieznana branża "${b}" (dodaj ją w data/branze.json)`);
    insF.run(f.id, f.nazwa, f.typ ?? "firma", j(f.branze ?? []), j(f.pkd ?? []), f.opis ?? null, j(f.oferta ?? []),
      f.miejscowosc ?? null, f.adres ?? null, f.lat ?? null, f.lng ?? null, f.nip ?? null, f.www ?? null,
      f.zweryfikowana ? 1 : 0, realna ? 1 : 0, f.zrodlo ?? null,
      j(f.szukamy ?? []), f.email ?? null, f.telefon ?? null, f.sms ? 1 : 0, f.zasieg ?? 30,
      // Realny podmiot: profil założony z danych publicznych, czeka, aż firma go przejmie i zatwierdzi.
      realna ? (f.zatwierdzony ? 1 : 0) : 1, realna ? (f.rejestr ?? "dane publiczne: " + (f.zrodlo ?? "notatki zespołu")) : null,
      f.forma ?? (f.typ === "gospodarstwo" ? "gospodarstwo" : f.typ === "instytucja" ? "instytucja" : null), f.regon ?? null, f.krs ?? null);
  };
  const realne = readJson("firmy.json");
  realne.forEach((f) => addFirm(f, true));
  let n = { branze: branze.length, realne: realne.length, przyklady: 0, potrzeby: 0 };

  if (przyklady) {
    const p = readJson("przyklady.json");
    p.firmy.forEach((f) => addFirm(f, false));
    n.przyklady = p.firmy.length;
    const insP = db.prepare(`INSERT INTO potrzeby (id,firmaId,branza,tytul,opis,ilosc,budzet,termin,status,wykonawcaId,uzgodnionyTermin,przyklad,zrodlo,utworzono,zrealizowano)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?,datetime('now',?),?)`);
    p.potrzeby.forEach((x, i) => {
      insP.run(x.id, x.firmaId, x.branza, x.tytul, x.opis ?? null, x.ilosc ?? null, x.budzet ?? null, x.termin ?? null,
        "otwarta", null, null, x.zrodlo ?? null, `-${i + 1} hours`, null);
    });
    const insO = db.prepare("INSERT INTO odpowiedzi (id,potrzebaId,firmaId,wiadomosc,cena,termin) VALUES (?,?,?,?,?,?)");
    p.odpowiedzi.forEach((o, i) => insO.run(`o-${i + 1}`, o.potrzebaId, o.firmaId, o.wiadomosc, o.cena ?? null, o.termin ?? null));
    const insR = db.prepare("INSERT INTO oceny (id,potrzebaId,odId,dlaId,gwiazdki,komentarz,utworzono) VALUES (?,?,?,?,?,?,COALESCE(?, datetime('now')))");
    for (const d of p.zrealizowane) {
      insP.run(d.id, d.firmaId, d.branza, d.tytul, d.opis ?? null, d.ilosc ?? null, d.budzet ?? null, d.termin ?? null,
        "zrealizowana", d.wykonawcaId, d.termin ?? null, null, `-${d.dni ?? 30} days`, d.termin ?? null);
      insR.run(`r-${d.id}`, d.id, d.firmaId, d.wykonawcaId, d.gwiazdki, d.komentarz ?? null, d.termin ?? null);
    }
    n.potrzeby = p.potrzeby.length + p.zrealizowane.length;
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
