// Baza: SQLite wbudowany w Node 22.5+ (node:sqlite). Bez zewnętrznych pakietów.
// Dane startowe NIE są wpisane w kod: ładuje je skrypt scripts/seed.mjs z plików data/*.json.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = dirname(fileURLToPath(import.meta.url));

export function open(file = process.env.DB_FILE || join(ROOT, "data", "system.db")) {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA);
  // Kolumny profilu (v2.1). ALTER dla baz utworzonych wcześniej.
  for (const col of ["telefon TEXT", "email TEXT", "sms INTEGER NOT NULL DEFAULT 0", "szukamy TEXT NOT NULL DEFAULT '[]'",
    "zasieg INTEGER NOT NULL DEFAULT 30", "zatwierdzony INTEGER NOT NULL DEFAULT 0", "rejestr TEXT", "forma TEXT", "regon TEXT", "krs TEXT"]) {
    try { db.exec(`ALTER TABLE firmy ADD COLUMN ${col}`); } catch { /* już jest */ }
  }
  // v2.3: łańcuchy, kilka kategorii, pilne, terminowość, dostępność.
  const alter = (t, c) => { try { db.exec(`ALTER TABLE ${t} ADD COLUMN ${c}`); } catch { /* już jest */ } };
  ["kategorie TEXT NOT NULL DEFAULT '[]'", "pilne INTEGER NOT NULL DEFAULT 0", "lancuchId TEXT", "etap INTEGER"].forEach((c) => alter("potrzeby", c));
  ["dostepnosc TEXT NOT NULL DEFAULT '[]'", "kontaktPref TEXT"].forEach((c) => alter("firmy", c));
  alter("oceny", "wTerminie INTEGER");
  
  return db;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS branze (
  id TEXT PRIMARY KEY,               -- slug, np. "it"
  nazwa TEXT NOT NULL,
  ikona TEXT NOT NULL DEFAULT '',
  pkd TEXT NOT NULL DEFAULT '[]',     -- JSON: działy PKD 2025 do dopasowania
  kolejnosc INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS firmy (
  id TEXT PRIMARY KEY,
  nazwa TEXT NOT NULL,
  typ TEXT NOT NULL DEFAULT 'firma' CHECK (typ IN ('firma','gospodarstwo','instytucja')),
  branze TEXT NOT NULL DEFAULT '[]',  -- JSON: id branż
  pkd TEXT NOT NULL DEFAULT '[]',
  opis TEXT,
  oferta TEXT NOT NULL DEFAULT '[]',  -- JSON: lista usług/produktów
  miejscowosc TEXT, adres TEXT,
  lat REAL, lng REAL,
  nip TEXT, www TEXT,
  zweryfikowana INTEGER NOT NULL DEFAULT 0,  -- 1 = sprawdzona po NIP/REGON albo w KCPiI
  realna INTEGER NOT NULL DEFAULT 0,         -- 1 = prawdziwy podmiot (dane publiczne), 0 = przykład
  zrodlo TEXT,                                -- skąd dane (URL / notatka)
  utworzono TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS potrzeby (
  id TEXT PRIMARY KEY,
  firmaId TEXT NOT NULL REFERENCES firmy(id) ON DELETE CASCADE,
  branza TEXT NOT NULL REFERENCES branze(id),
  tytul TEXT NOT NULL,
  opis TEXT,
  ilosc TEXT,                 -- dowolny tekst: "5 t", "200 szt.", "3 dni pracy"
  budzet TEXT,                -- dowolny tekst: "do 8 000 zł", "do negocjacji"
  termin TEXT,                -- YYYY-MM-DD: do kiedy potrzebne
  status TEXT NOT NULL DEFAULT 'otwarta'
    CHECK (status IN ('otwarta','uzgodniona','zrealizowana','anulowana')),
  wykonawcaId TEXT REFERENCES firmy(id),
  uzgodnionyTermin TEXT,
  przyklad INTEGER NOT NULL DEFAULT 0,
  zrodlo TEXT,
  utworzono TEXT NOT NULL DEFAULT (datetime('now')),
  zrealizowano TEXT
);
CREATE TABLE IF NOT EXISTS odpowiedzi (
  id TEXT PRIMARY KEY,
  potrzebaId TEXT NOT NULL REFERENCES potrzeby(id) ON DELETE CASCADE,
  firmaId TEXT NOT NULL REFERENCES firmy(id) ON DELETE CASCADE,
  wiadomosc TEXT NOT NULL,
  cena TEXT,
  termin TEXT,                -- proponowany termin realizacji
  status TEXT NOT NULL DEFAULT 'wyslana' CHECK (status IN ('wyslana','przyjeta','odrzucona')),
  utworzono TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (potrzebaId, firmaId)
);
CREATE TABLE IF NOT EXISTS oceny (
  id TEXT PRIMARY KEY,
  potrzebaId TEXT NOT NULL REFERENCES potrzeby(id) ON DELETE CASCADE,
  odId TEXT NOT NULL REFERENCES firmy(id) ON DELETE CASCADE,
  dlaId TEXT NOT NULL REFERENCES firmy(id) ON DELETE CASCADE,
  gwiazdki INTEGER NOT NULL CHECK (gwiazdki BETWEEN 1 AND 5),
  komentarz TEXT,
  utworzono TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (potrzebaId, odId)
);
CREATE TABLE IF NOT EXISTS lancuchy (
  id TEXT PRIMARY KEY,
  firmaId TEXT NOT NULL REFERENCES firmy(id) ON DELETE CASCADE,
  tytul TEXT NOT NULL,
  opis TEXT,
  przyklad INTEGER NOT NULL DEFAULT 0,
  utworzono TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS wiadomosci (
  id TEXT PRIMARY KEY,
  odpowiedzId TEXT NOT NULL REFERENCES odpowiedzi(id) ON DELETE CASCADE,
  firmaId TEXT NOT NULL REFERENCES firmy(id) ON DELETE CASCADE,
  tekst TEXT NOT NULL,
  utworzono TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS kontakty (
  id TEXT PRIMARY KEY,
  imie TEXT NOT NULL,
  telefon TEXT,
  email TEXT,
  sposob TEXT NOT NULL,
  sprawa TEXT,
  status TEXT NOT NULL DEFAULT 'nowa',
  utworzono TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS specjalisci (       -- v2.5: ludzie z kompetencjami w firmach (za ich zgodą)
  id TEXT PRIMARY KEY,
  firmaId TEXT NOT NULL REFERENCES firmy(id) ON DELETE CASCADE,
  imie TEXT NOT NULL,                -- imię i inicjał nazwiska, bez pełnych danych osobowych
  stanowisko TEXT,
  dziedzina TEXT NOT NULL REFERENCES branze(id),
  umiejetnosci TEXT NOT NULL DEFAULT '[]',   -- JSON: [{ "nazwa": "Spawanie TIG", "poziom": 1..3 }]
  lata INTEGER,                      -- lata doświadczenia
  konsultacje INTEGER NOT NULL DEFAULT 1,   -- 1 = chętnie doradzi innym firmom
  przyklad INTEGER NOT NULL DEFAULT 0,
  utworzono TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS watki (             -- v2.5: wymiana doświadczeń między firmami
  id TEXT PRIMARY KEY,
  firmaId TEXT NOT NULL REFERENCES firmy(id) ON DELETE CASCADE,
  rodzaj TEXT NOT NULL CHECK (rodzaj IN ('pytanie','doswiadczenie')),
  dziedzina TEXT NOT NULL REFERENCES branze(id),
  tytul TEXT NOT NULL,
  tresc TEXT NOT NULL,
  przyklad INTEGER NOT NULL DEFAULT 0,
  utworzono TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS porady (
  id TEXT PRIMARY KEY,
  watekId TEXT NOT NULL REFERENCES watki(id) ON DELETE CASCADE,
  firmaId TEXT NOT NULL REFERENCES firmy(id) ON DELETE CASCADE,
  specjalistaId TEXT REFERENCES specjalisci(id) ON DELETE SET NULL,
  tresc TEXT NOT NULL,
  pomocne TEXT NOT NULL DEFAULT '[]',  -- JSON: id firm, które oznaczyły poradę jako pomocną
  utworzono TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS dziennik (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tekst TEXT NOT NULL,
  utworzono TEXT NOT NULL DEFAULT (datetime('now'))
);
`;

export function wipe(db) {
  db.exec("DELETE FROM porady; DELETE FROM watki; DELETE FROM specjalisci; DELETE FROM kontakty; DELETE FROM wiadomosci; DELETE FROM lancuchy; DELETE FROM dziennik; DELETE FROM oceny; DELETE FROM odpowiedzi; DELETE FROM potrzeby; DELETE FROM firmy; DELETE FROM branze;");
}
