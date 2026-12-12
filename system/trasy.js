// Trasy i czas dojazdu między adresami firm.
// - Geokodowanie adresu: OpenStreetMap Nominatim (ta sama usługa, której używa geopy.geocoders.Nominatim).
//   Zasady Nominatim: najwyżej 1 zapytanie na sekundę i własny User-Agent, więc kolejka i pamięć podręczna.
// - Czas przejazdu samochodem po drogach: OSRM (router.project-osrm.org).
// - Bez internetu: szacunek z odległości w linii prostej (×1,3 na krętość dróg, 45 km/h średnio, +2 min).
// Wyniki trzymamy w data/trasy-cache.json, więc raz policzona trasa działa potem także offline.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const UA = "KrasnikRazem/2.6 (KRAS-HACK 2026 demo)"; // nagłówki HTTP tylko w ASCII
export const SZACUNEK = { kretosc: 1.3, kmh: 45, minDodatkowo: 2 };

export function trasy(ROOT) {
  const FILE = join(ROOT, "data", "trasy-cache.json");
  let C = {};
  try { C = JSON.parse(readFileSync(FILE, "utf8")); } catch {}
  let saveT;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { writeFileSync(FILE, JSON.stringify(C, null, 1)); } catch {} }, 400); };
  const get = async (url, ms = 6000) => {
    const r = await fetch(url, { headers: { "user-agent": UA, "accept-language": "pl" }, signal: AbortSignal.timeout(ms) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  };

  // Odległość w linii prostej (wzór haversine), km.
  const prosta = (a, b) => {
    const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
  };

  // Adres → { lat, lng, nazwa, dokladnosc } albo null. Gdy pełnego adresu nie ma w OpenStreetMap,
  // próbujemy samej ulicy (bez numeru), a potem samej miejscowości. Rzuca błąd, gdy brak sieci.
  async function geokoduj(adres) {
    const q = String(adres || "").replace(/\s+/g, " ").trim();
    if (!q) return null;
    const czesci = q.split(",").map((s) => s.trim()).filter(Boolean);
    const bezNumeru = q.replace(/\b(ul\.|ulica|al\.|aleja|pl\.|os\.)\s*/gi, "").replace(/\s\d+[a-z]?(\/\d+)?\b/gi, "").replace(/\b\d{2}-\d{3}\b/g, "").replace(/\s+,/g, ",").trim();
    const miejscowosc = czesci.length > 1 ? czesci[czesci.length - 1].replace(/\b\d{2}-\d{3}\b/g, "").trim() : null;
    const proby = [[q, "adres"], [bezNumeru, "ulica"], [miejscowosc, "miejscowość"]].filter(([s], i, arr) => s && arr.findIndex(([t]) => t === s) === i);
    for (const [s, dokladnosc] of proby) {
      const v = await jeden(s);
      if (v) return { ...v, dokladnosc };
    }
    return null;
  }
  let kolejka = Promise.resolve();
  function jeden(q) {
    const k = "g:" + q.toLowerCase();
    if (k in C) return Promise.resolve(C[k]);
    const run = kolejka.then(async () => {
      if (k in C) return C[k];
      const j = await get(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=pl&q=${encodeURIComponent(q)}`);
      await new Promise((r) => setTimeout(r, 1100));
      const v = j[0] ? { lat: +j[0].lat, lng: +j[0].lon, nazwa: j[0].display_name } : null;
      C[k] = v; save();
      return v;
    });
    kolejka = run.catch(() => {});
    return run;
  }

  // Czas i długość przejazdu samochodem z a do b ({ lat, lng }).
  async function przejazd(a, b) {
    if (prosta(a, b) < 0.05) return { km: 0, min: 0, zrodlo: "ten sam adres" };
    const k = `r:${a.lat.toFixed(4)},${a.lng.toFixed(4)};${b.lat.toFixed(4)},${b.lng.toFixed(4)}`;
    if (C[k]) return { ...C[k], zrodlo: "osrm" };
    try {
      const j = await get(`https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=false`);
      const r = j.routes && j.routes[0];
      if (!r) throw new Error("brak trasy");
      const v = { km: Math.round(r.distance / 100) / 10, min: Math.max(1, Math.round(r.duration / 60)) };
      C[k] = v; save();
      return { ...v, zrodlo: "osrm" };
    } catch {
      const km = Math.round(prosta(a, b) * SZACUNEK.kretosc * 10) / 10;
      return { km, min: Math.max(1, Math.round((km / SZACUNEK.kmh) * 60 + SZACUNEK.minDodatkowo)), zrodlo: "szacunek" };
    }
  }

  return { geokoduj, przejazd, prosta };
}
