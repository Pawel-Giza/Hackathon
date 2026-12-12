// Import firm z pliku CSV (np. wyniki scrapingu albo eksport z CEIDG/REGON).
//   node scripts/import-csv.mjs firmy.csv
// Separator: średnik albo przecinek. Pierwszy wiersz = nagłówki. Rozpoznawane kolumny:
//   nazwa (wymagana), branza (id albo nazwa z data/branze.json; kilka rozdziel "|"),
//   pkd, opis, oferta (kilka rozdziel "|"), miejscowosc, adres, lat, lng, nip, www, zrodlo
// Firma bez współrzędnych dostaje środek Kraśnika. Istniejąca firma (to samo id) jest aktualizowana.
import { readFileSync } from "node:fs";
import { open } from "../db.js";

const file = process.argv[2];
if (!file) { console.error("Użycie: node scripts/import-csv.mjs plik.csv"); process.exit(1); }

const text = readFileSync(file, "utf8").replace(/^﻿/, "");
const sep = (text.split("\n")[0].match(/;/g) || []).length >= (text.split("\n")[0].match(/,/g) || []).length ? ";" : ",";

function parse(line) {
  const out = []; let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === sep) { out.push(cur); cur = ""; } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const lines = text.split(/\r?\n/).filter((l) => l.trim());
const head = parse(lines[0]).map((h) => h.toLowerCase());
const db = open();
const branze = db.prepare("SELECT id, nazwa FROM branze").all();
const findB = (s) => {
  const k = s.trim().toLowerCase();
  return branze.find((b) => b.id === k || b.nazwa.toLowerCase() === k || b.nazwa.toLowerCase().startsWith(k))?.id;
};
const slug = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

const up = db.prepare(`INSERT INTO firmy (id,nazwa,typ,branze,pkd,opis,oferta,miejscowosc,adres,lat,lng,nip,www,zweryfikowana,realna,zrodlo)
  VALUES (?,?,'firma',?,?,?,?,?,?,?,?,?,?,0,1,?)
  ON CONFLICT(id) DO UPDATE SET nazwa=excluded.nazwa, branze=excluded.branze, pkd=excluded.pkd, opis=excluded.opis,
    oferta=excluded.oferta, miejscowosc=excluded.miejscowosc, adres=excluded.adres, lat=excluded.lat, lng=excluded.lng,
    nip=excluded.nip, www=excluded.www, zrodlo=excluded.zrodlo`);

let ok = 0, skip = [];
for (const line of lines.slice(1)) {
  const r = Object.fromEntries(parse(line).map((v, i) => [head[i], v]));
  if (!r.nazwa) { skip.push("(brak nazwy)"); continue; }
  const br = (r.branza || "").split("|").map(findB).filter(Boolean);
  if (!br.length) { skip.push(`${r.nazwa}: nieznana branża "${r.branza || ""}"`); continue; }
  const list = (s) => JSON.stringify((s || "").split("|").map((x) => x.trim()).filter(Boolean));
  up.run(r.nip ? `nip-${r.nip.replace(/\D/g, "")}` : slug(r.nazwa), r.nazwa, JSON.stringify(br), list(r.pkd), r.opis || null,
    list(r.oferta), r.miejscowosc || "Kraśnik", r.adres || null, Number(r.lat) || 50.925, Number(r.lng) || 22.22,
    r.nip || null, r.www || null, r.zrodlo || `import: ${file}`);
  ok++;
}
db.prepare("INSERT INTO dziennik (tekst) VALUES (?)").run(`Import CSV: ${ok} firm z ${file}`);
console.log(`Zaimportowano ${ok} firm.`);
if (skip.length) console.log("Pominięte:\n  " + skip.join("\n  "));
