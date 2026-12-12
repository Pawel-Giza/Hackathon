// Baza danych: SQLite wbudowany w Node (node:sqlite), plik data/gielda.db.
// Schemat + dane startowe (PRZYKŁADY z prototypu app-gielda, nie prawdziwe podmioty).
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const file = process.env.DB_FILE || join(here, "data", "gielda.db");
if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });

export const db = new DatabaseSync(file);
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");

db.exec(`
CREATE TABLE IF NOT EXISTS firms (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('farm','buyer','service')),
  name TEXT NOT NULL,
  place TEXT, gmina TEXT,
  lat REAL NOT NULL, lng REAL NOT NULL,
  nip TEXT, regon TEXT, krs TEXT,
  pkd TEXT NOT NULL DEFAULT '[]',        -- JSON: ["10.39"]
  branze TEXT NOT NULL DEFAULT '[]',     -- JSON: ["Spożywcza"]
  products TEXT NOT NULL DEFAULT '[]',   -- JSON: ["malina_p"]
  offer TEXT,                            -- opis oferty (katalog)
  ha REAL, available REAL DEFAULT 0,     -- rolnik: ha, ile ton może sprzedać
  online INTEGER NOT NULL DEFAULT 1,     -- 0 = bez aplikacji, kontakt przez opiekuna
  phone TEXT, email TEXT,
  verified INTEGER NOT NULL DEFAULT 0,   -- 1 = zweryfikowany (NIP/REGON lub w KCPiI)
  demo INTEGER NOT NULL DEFAULT 0,
  created TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  buyerId TEXT NOT NULL REFERENCES firms(id),
  product TEXT,                 -- klucz z PRODUCTS albo NULL (zlecenie usługowe)
  title TEXT NOT NULL,
  branza TEXT,                  -- dla zleceń bez produktu (dopasowanie po branży)
  qty REAL NOT NULL,            -- w jednostce 'unit'
  unit TEXT NOT NULL,
  price REAL NOT NULL,          -- zł za jednostkę ceny (produkt: zł/kg; usługa: zł/unit)
  deadline TEXT,
  radius REAL NOT NULL DEFAULT 25,
  requirements TEXT, pickup TEXT, transport TEXT,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open','negotiation','confirmed','done','cancelled')),
  created TEXT NOT NULL DEFAULT (datetime('now')),
  confirmedAt TEXT, doneAt TEXT
);
CREATE TABLE IF NOT EXISTS offers (
  id TEXT PRIMARY KEY,
  orderId TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  firmId TEXT NOT NULL REFERENCES firms(id),
  qty REAL NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('invited','offered','accepted','rejected')),
  created TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (orderId, firmId)
);
CREATE TABLE IF NOT EXISTS ratings (
  id TEXT PRIMARY KEY,
  orderId TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  fromId TEXT NOT NULL REFERENCES firms(id),
  toId TEXT NOT NULL REFERENCES firms(id),
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment TEXT,
  created TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (orderId, fromId, toId)
);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  firmId TEXT NOT NULL REFERENCES firms(id) ON DELETE CASCADE,
  orderId TEXT REFERENCES orders(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('app','sms','opiekun')),
  text TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0,
  created TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  firmId TEXT REFERENCES firms(id) ON DELETE CASCADE,
  branza TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('info','question','event')),
  text TEXT NOT NULL,
  date TEXT,                    -- dla wydarzeń
  created TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,
  created TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

// ---------- Słowniki ----------
// factor: ile jednostek ceny w jednostce ilości (t -> kg = 1000)
export const PRODUCTS = {
  malina_p: { name: "Malina przemysłowa", unit: "t", priceUnit: "kg", factor: 1000, price: 15.5, branza: "Rolno-hodowlano-leśna" },
  malina_d: { name: "Malina deserowa", unit: "t", priceUnit: "kg", factor: 1000, price: 20.0, branza: "Rolno-hodowlano-leśna" },
  porzeczka: { name: "Porzeczka", unit: "t", priceUnit: "kg", factor: 1000, price: 4.0, branza: "Rolno-hodowlano-leśna" },
};

// Branże z „koncept rozszerzony” (Drive). pkd = przykładowe działy PKD do dopasowania (do weryfikacji z PKD 2025).
export const BRANZE = [
  { name: "Informatyczna (IT)", pkd: ["62", "63"] },
  { name: "Medyczno-opiekuńcza", pkd: ["86", "87", "88"] },
  { name: "Budowlana", pkd: ["41", "42", "43", "71"] },
  { name: "TSL", pkd: ["49", "52", "53"] },
  { name: "Handlowa", pkd: ["45", "46", "47"] },
  { name: "Finansowo-prawna", pkd: ["64", "66", "69"] },
  { name: "Administracyjno-biurowa", pkd: ["78", "82"] },
  { name: "Edukacyjna", pkd: ["85"] },
  { name: "Gastronomiczno-turystyczna", pkd: ["55", "56", "79"] },
  { name: "Produkcyjno-przetwórcza", pkd: ["22", "25", "28", "29"] },
  { name: "Mechaniczno-motoryzacyjna", pkd: ["33", "45.2"] },
  { name: "Elektro-energetyczna", pkd: ["35", "43.21"] },
  { name: "Spożywcza", pkd: ["10", "11"] },
  { name: "Rolno-hodowlano-leśna", pkd: ["01", "02"] },
  { name: "Ochrony i bezpieczeństwa", pkd: ["80"] },
  { name: "Usługi dla rolnictwa", pkd: ["01.6", "75"], new: true },
  { name: "Drzewna i meblarska", pkd: ["16", "31"], new: true },
  { name: "Marketing, media i druk", pkd: ["18", "73", "74"], new: true },
  { name: "Odpady i usługi komunalne", pkd: ["38", "39", "81"], new: true },
  { name: "Nieruchomości", pkd: ["68"], new: true },
  { name: "Rzemiosło i usługi dla ludności", pkd: ["95", "96"], new: true },
];

export const CONFIG = {
  appName: "Kraśnik Razem",
  center: [50.93, 22.17],
  marginPerKg: 0.5,   // marża skupu ok. 0,44–0,59 zł/kg (UOKiK, sezon 2023), szacunek
  feeRate: 0.01,      // prowizja giełdy 1% (propozycja)
  targets: { firms: 40, contacts: 50, conversion: 0.10 }, // cele roku 1 (szacunek)
  // Dane demonstracyjne na start panelu miasta (nie są prawdziwe)
  baseline: { firms: 18, farms: 27, contacts: 23, deals: 4, tons: 11.5, zl: 178250 },
};

// ---------- Dane startowe (przykłady) ----------
const j = JSON.stringify;
const SEED_FIRMS = [
  { id: "b1", type: "buyer", name: "Przetwórnia owoców (przykład)", place: "Strefa Inwestycji Kraśnik", gmina: "Kraśnik", lat: 50.912, lng: 22.255, pkd: ["10.39"], branze: ["Spożywcza"], offer: "Mrożenie i przetwórstwo owoców", verified: 1 },
  { id: "b2", type: "buyer", name: "Cukiernia (przykład)", place: "Kraśnik, ul. Lubelska", gmina: "Kraśnik", lat: 50.925, lng: 22.225, pkd: ["10.71"], branze: ["Spożywcza"], offer: "Ciasta i desery z lokalnych owoców", verified: 1 },
  { id: "b3", type: "buyer", name: "Chłodnia (przykład)", place: "Zakrzówek", gmina: "Zakrzówek", lat: 50.947, lng: 22.380, pkd: ["52.10"], branze: ["TSL"], offer: "Przechowywanie owoców w chłodni", verified: 1 },
  { id: "g1", type: "farm", name: "Gospodarstwo Malinowe (przykład)", gmina: "Urzędów", lat: 50.995, lng: 22.145, ha: 4, available: 2.0, products: ["malina_p", "malina_d"], online: 1 },
  { id: "g2", type: "farm", name: "Sad Pod Lasem (przykład)", gmina: "Dzierzkowice", lat: 50.965, lng: 22.050, ha: 6, available: 3.0, products: ["malina_p", "porzeczka"], online: 1 },
  { id: "g3", type: "farm", name: "Gospodarstwo Rodzinne (przykład)", gmina: "Wilkołaz", lat: 51.017, lng: 22.340, ha: 2, available: 1.0, products: ["malina_p"], online: 0 },
  { id: "g4", type: "farm", name: "Plantacja na Wzgórzu (przykład)", gmina: "Szastarka", lat: 50.875, lng: 22.320, ha: 3, available: 1.5, products: ["malina_p", "malina_d"], online: 1 },
  { id: "g5", type: "farm", name: "Owoce z Doliny (przykład)", gmina: "Trzydnik Duży", lat: 50.860, lng: 22.150, ha: 5, available: 2.5, products: ["malina_p", "porzeczka"], online: 0 },
  { id: "g6", type: "farm", name: "Gospodarstwo Zielone (przykład)", gmina: "Gościeradów", lat: 50.870, lng: 22.000, ha: 3, available: 1.5, products: ["malina_p"], online: 1 },
  { id: "g7", type: "farm", name: "Jagodowy Zakątek (przykład)", gmina: "Annopol", lat: 50.885, lng: 21.860, ha: 7, available: 4.0, products: ["malina_p", "porzeczka"], online: 1 },
  { id: "g8", type: "farm", name: "Sad u Kowala (przykład)", gmina: "Zakrzówek", lat: 50.950, lng: 22.370, ha: 2, available: 0.5, products: ["malina_p", "malina_d"], online: 1 },
  { id: "s1", type: "service", name: "Transport chłodniczy (przykład)", gmina: "Kraśnik", lat: 50.930, lng: 22.230, pkd: ["49.41"], branze: ["TSL"], offer: "Przewóz owoców chłodnią, 1–5 t" },
  { id: "s2", type: "service", name: "Hurtownia opakowań (przykład)", gmina: "Kraśnik", lat: 50.920, lng: 22.210, pkd: ["46.76"], branze: ["Handlowa"], offer: "Łubianki, skrzynki, palety" },
  { id: "s3", type: "service", name: "Biuro rachunkowe (przykład)", gmina: "Kraśnik", lat: 50.926, lng: 22.222, pkd: ["69.20"], branze: ["Finansowo-prawna"], offer: "Umowy kontraktacji, faktury RR" },
  { id: "s4", type: "service", name: "Serwis maszyn rolniczych (przykład)", gmina: "Kraśnik", lat: 50.940, lng: 22.200, pkd: ["33.12"], branze: ["Mechaniczno-motoryzacyjna", "Usługi dla rolnictwa"], offer: "Naprawa kombajnów do owoców" },
  { id: "s5", type: "service", name: "Piekarnia (przykład)", gmina: "Kraśnik", lat: 50.928, lng: 22.218, pkd: ["10.71"], branze: ["Spożywcza"], offer: "Kupuje owoce do wypieków" },
  { id: "s6", type: "service", name: "Drukarnia etykiet (przykład)", gmina: "Kraśnik", lat: 50.918, lng: 22.240, pkd: ["18.12"], branze: ["Marketing, media i druk"], offer: "Etykiety i opakowania drukowane dla przetwórni" },
  { id: "s7", type: "service", name: "Warsztat obróbki metali (przykład)", gmina: "Kraśnik", lat: 50.915, lng: 22.250, pkd: ["25.62"], branze: ["Produkcyjno-przetwórcza"], offer: "Toczenie i frezowanie CNC, krótkie serie" },
];

export function reset() {
  db.exec("DELETE FROM log; DELETE FROM posts; DELETE FROM notifications; DELETE FROM ratings; DELETE FROM offers; DELETE FROM orders; DELETE FROM firms;");
  const ins = db.prepare(`INSERT INTO firms (id,type,name,place,gmina,lat,lng,pkd,branze,products,offer,ha,available,online,verified,demo)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)`);
  for (const f of SEED_FIRMS) {
    ins.run(f.id, f.type, f.name, f.place ?? null, f.gmina ?? null, f.lat, f.lng, j(f.pkd ?? (f.type === "farm" ? ["01.25"] : [])),
      j(f.branze ?? (f.type === "farm" ? ["Rolno-hodowlano-leśna"] : [])), j(f.products ?? []), f.offer ?? null,
      f.ha ?? null, f.available ?? 0, f.online ?? 1, f.verified ?? 0);
  }
  // Jedno zamówienie już zrealizowane, żeby panel miasta nie był pusty
  db.prepare(`INSERT INTO orders (id,buyerId,product,title,qty,unit,price,deadline,radius,status,created,confirmedAt,doneAt)
    VALUES ('o0','b2','malina_d','Malina deserowa',0.5,'t',20,'2026-07-05',25,'done',datetime('now','-14 days'),datetime('now','-12 days'),datetime('now','-10 days'))`).run();
  db.prepare(`INSERT INTO offers (id,orderId,firmId,qty,status) VALUES ('x0','o0','g8',0.5,'accepted')`).run();
  const post = db.prepare("INSERT INTO posts (id,firmId,branza,kind,text,date) VALUES (?,?,?,?,?,?)");
  post.run("p1", null, "Rolno-hodowlano-leśna", "event", "Spotkanie sieci w KCPiI: kontraktacja malin na sezon 2027", "2027-03-12");
  post.run("p2", "s4", "Usługi dla rolnictwa", "info", "Przegląd kombajnów przed sezonem: wolne terminy w kwietniu");
  post.run("p3", "b1", "Spożywcza", "question", "Kto w powiecie robi certyfikację GLOBALG.A.P. dla małych gospodarstw?");
  db.prepare("INSERT INTO log (text) VALUES (?)").run("Dane demonstracyjne wczytane");
}

const empty = db.prepare("SELECT COUNT(*) n FROM firms").get().n === 0;
if (empty) reset();
