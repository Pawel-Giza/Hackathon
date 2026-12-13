/* Kraśnik Razem: działający prototyp (SPA, dane w localStorage). */
'use strict';
const D = window.SEED;
/* Fikcyjna firma do pokazu rejestracji: dane zmyślone, konto nie jest nigdzie zapisywane */
const DEMO_NIP = '7120000000';
if (!(D.pool || []).some(p => p.nip === DEMO_NIP)) (D.pool = D.pool || []).unshift({
  nip: DEMO_NIP, demoFirm: true,
  reg: { name: 'Sad i Przetwórnia Zielony Gaj (firma fikcyjna)', pkd: '10.39.Z', pkdName: 'Pozostałe przetwarzanie i konserwowanie owoców i warzyw', regon: '000000000',
    addr: 'ul. Przykładowa 1, 23-200 Kraśnik', owner: 'Jan Przykładowy', contact: 'biuro@zielonygaj.example · 81 000 00 00', since: 2015 },
  firm: { kind: 'przetwórnia', town: 'Kraśnik', lat: 50.925, lon: 22.215, about: 'Firma fikcyjna do pokazu: tłoczymy soki i robimy przeciery z owoców z sadów powiatu.', noTake: 'zleceń poniżej 1 000 zł' },
  competences: ['Tłoczenie soków NFC', 'Przecieranie owoców', 'Pasteryzacja', 'HACCP', 'Etykietowanie', 'Transport własny do 30 km'],
  machines: [
    { name: 'Prasa taśmowa do owoców', note: 'do 2 t/h', caps: ['warzenie'], free: 45 },
    { name: 'Rozlewnia butelek', note: '0,3–1 l, 1 500 szt./h', caps: ['rozlew-butelki', 'etykietowanie'], free: 50 },
    { name: 'Chłodnia', note: '40 palet, 2–4°C', caps: ['skladowanie'], free: 35 }],
  rows: [['03.2026', 'Sklep, Kraśnik', 'Sok jabłkowy NFC 1 l', '4 000 szt.', '18 000'], ['06.2026', 'Piekarnia, Kraśnik', 'Przecier malinowy', '600 kg', '7 200'],
    ['09.2026', 'Gospodarstwo, Urzędów', 'Tłoczenie jabłek usługowo', '12 t', '9 600'], ['11.2026', 'Szkoła, Kraśnik', 'Soki 0,3 l', '2 500 szt.', '5 000']]
});
const LS = 'kr-platforma-v2';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const zl = n => Math.round(n).toLocaleString('pl-PL') + ' zł';
const num = n => Math.round(n).toLocaleString('pl-PL');
const dec = (n, d = 1) => n.toLocaleString('pl-PL', {minimumFractionDigits: d, maximumFractionDigits: d});
let PACE = 1;           // podczas autouzupełniania > 1 (wolniej)
const sleep = ms => new Promise(r => setTimeout(r, FAST ? 0 : ms * PACE));
const clone = o => JSON.parse(JSON.stringify(o));
const uid = () => Math.random().toString(36).slice(2, 8);
let FAST = false;

/* ---------- state ---------- */
function fresh() {
  return { me: null, firms: clone(D.firms), needs: [], views: [{type:'offer',id:'o6',ts:Date.now()-3*864e5},{type:'offer',id:'o4',ts:Date.now()-2*864e5},{type:'firm',id:'maliny',ts:Date.now()-864e5}],
    notifs: [], ntfy: '', sideOpen: false, bids: {} };
}
// Stare linki do pokazu prowadzą do tego samego formularza rejestracji.
if (new URLSearchParams(location.search).has('pokaz')) history.replaceState(null, '', location.pathname + '#/rejestracja');
let tourMode = location.hash === '#/rejestracja';
let beforeTour;
let st;
try { st = JSON.parse(localStorage[LS]); } catch (e) {}
if (!st || new URLSearchParams(location.search).has('reset')) st = fresh();
if (tourMode) { beforeTour = st; st = fresh(); }
if (st.me && !st.legacyBidOwner && Object.keys(st.bids || {}).some(k => !k.includes(':'))) st.legacyBidOwner = st.me;
const save = () => { if (tourMode) return; try {
  const tmp = Object.keys(st.firms || {}).filter(k => st.firms[k].temp);
  if (!tmp.length) { localStorage[LS] = JSON.stringify(st); return; }
  const c = JSON.parse(JSON.stringify(st)); tmp.forEach(k => delete c.firms[k]);
  if (tmp.includes(c.me)) c.me = null;
  ['needs', 'myOffers', 'people', 'notifs'].forEach(k => { if (Array.isArray(c[k])) c[k] = c[k].filter(x => !tmp.includes(x.by) && !tmp.includes(x.firm) && !tmp.includes(x.to)); });
  localStorage[LS] = JSON.stringify(c);
} catch (e) {} };
save();
const me = () => st.firms[st.me];
/* ustawienia tego urządzenia (nie kasuje ich reset danych) */
const DEV = 'kr-device';
let device = {}; try { device = JSON.parse(localStorage[DEV] || '{}'); } catch (e) {}
delete device.auto; device.pen = device.pen || {};
const saveDev = () => { localStorage[DEV] = JSON.stringify(device); }; saveDev();

/* ---------- geo ---------- */
const POWIAT = ['Kraśnik','Annopol','Gościeradów','Urzędów','Dzierzkowice','Wilkołaz','Zakrzówek','Szastarka','Trzydnik Duży','Polichna'];
const TOWNS = [
  ['Kraśnik',50.924,22.220],['Annopol',50.886,21.857],['Gościeradów',50.873,21.999],['Urzędów',50.990,22.143],['Dzierzkowice',50.966,22.067],
  ['Wilkołaz',51.006,22.346],['Zakrzówek',50.947,22.375],['Szastarka',50.840,22.316],['Trzydnik Duży',50.848,22.137]];
/* rzeczywiste odległości drogowe: OSRM (OpenStreetMap), z pamięcią podręczną */
const OSRM = 'https://router.project-osrm.org';
const ROAD = 'kr-road-v1';
let road = {}; try { road = JSON.parse(localStorage[ROAD] || '{}'); } catch (e) {}
const roadKey = (a, b) => [a.id, b.id].sort().join('|');
function km(a, b) {
  if (a.id && b.id && a.id !== b.id && road[roadKey(a, b)]) return road[roadKey(a, b)].km;
  return kmAir(a, b);
}
function roadInfo(a, b) { return (a.id && b.id && road[roadKey(a, b)]) || null; }
let roadLoading = null;
function geoPoints() { return [...Object.values(st.firms), ...D.offers].filter(x => x.lat && x.lon && x.id); }
function loadRoads(force) {
  const pts = geoPoints();
  const missing = pts.some((a, i) => pts.some((b, j) => j > i && !road[roadKey(a, b)]));
  if (!missing && !force) return Promise.resolve(false);
  if (roadLoading) return roadLoading;
  const coords = pts.map(p => p.lon.toFixed(5) + ',' + p.lat.toFixed(5)).join(';');
  roadLoading = fetch(`${OSRM}/table/v1/driving/${coords}?annotations=distance,duration`).then(r => r.json()).then(j => {
    if (j.code !== 'Ok') throw new Error(j.code);
    pts.forEach((a, i) => pts.forEach((b, k) => { if (k > i) { const d = Math.max(j.distances[i][k], j.distances[k][i]); const t = Math.max(j.durations[i][k], j.durations[k][i]); road[roadKey(a, b)] = { km: Math.max(1, Math.round(d / 1000)), min: Math.round(t / 60) }; } }));
    localStorage[ROAD] = JSON.stringify(road); roadLoading = null; return true;
  }).catch(e => { console.warn('OSRM', e); roadLoading = null; return false; });
  return roadLoading;
}
const routeCache = {};
function routeGeo(a, b) {
  const k = `${a.lon},${a.lat};${b.lon},${b.lat}`;
  if (!routeCache[k]) routeCache[k] = fetch(`${OSRM}/route/v1/driving/${k}?overview=full&geometries=geojson`).then(r => r.json())
    .then(j => j.code === 'Ok' ? { pts: j.routes[0].geometry.coordinates.map(c => [c[1], c[0]]), km: j.routes[0].distance / 1000, min: j.routes[0].duration / 60 } : null).catch(() => null);
  return routeCache[k];
}
/* mapa Leaflet + OSM z trasami z OSRM */
function routeMap(el, legs, marks, extra) {
  if (!window.L || !el) { if (el) el.innerHTML = '<div class="empty" style="padding:20px">Mapa wymaga internetu.</div>'; return; }
  const map = L.map(el, { zoomControl: true, scrollWheelZoom: false, attributionControl: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap · trasy: OSRM' }).addTo(map);
  const bounds = L.latLngBounds(marks.map(m => [m.p.lat, m.p.lon]));
  map.fitBounds(bounds.pad(0.25));
  marks.forEach(m => {
    L.circleMarker([m.p.lat, m.p.lon], { radius: m.r || 9, color: '#fff', weight: 3, fillColor: m.color, fillOpacity: 1 }).addTo(map)
      .bindTooltip(m.label, { permanent: true, direction: m.dir || 'right', offset: [10, 0], className: 'maplbl' });
    if (m.ring) L.circleMarker([m.p.lat, m.p.lon], { radius: 20, color: m.ring, weight: 2.5, dashArray: '5 5', fill: false }).addTo(map);
  });
  legs.forEach(async (leg, i) => {
    const fallback = L.polyline([[leg.a.lat, leg.a.lon], [leg.b.lat, leg.b.lon]], { color: leg.color, weight: 3, dashArray: '6 8', opacity: .5 }).addTo(map);
    const r = await routeGeo(leg.a, leg.b);
    if (!r) return;
    map.removeLayer(fallback);
    L.polyline(r.pts, { color: '#fff', weight: 8, opacity: .9 }).addTo(map);
    const line = L.polyline(r.pts, { color: leg.color, weight: 5, opacity: .95 }).addTo(map);
    bounds.extend(line.getBounds()); map.fitBounds(bounds.pad(0.12));
    line.bindTooltip(`${dec(r.km)} km · ${Math.round(r.min)} min`, { sticky: true });
    leg.onRoute && leg.onRoute(r);
  });
  setTimeout(() => map.invalidateSize(), 200);
  return map;
}
function kmAir(a, b) {
  const R = 6371, r = x => x * Math.PI / 180;
  const dLa = r(b.lat - a.lat), dLo = r(b.lon - a.lon);
  const h = Math.sin(dLa/2)**2 + Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(dLo/2)**2;
  return Math.max(2, Math.round(2*R*Math.asin(Math.sqrt(h)) * 1.3));   // ×1.3 ≈ droga zamiast linii prostej
}

/* ---------- icons ---------- */
const I = {
  logo:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"><circle cx="6" cy="12" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8.7 10.7l6.6-3.4M8.7 13.3l6.6 3.4"/></svg>',
  home:'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z"/></svg>',
  market:'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7h18M3 12h18M3 17h12"/></svg>',
  list:'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
  user:'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>',
  plus:'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 5v14M5 12h14"/></svg>',
  people:'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 11a3 3 0 100-6 3 3 0 000 6zM16 11a3 3 0 100-6 3 3 0 000 6zM2 20c.7-3 3-5 6-5s5.3 2 6 5M14 15c3 0 5.3 2 6 5"/></svg>',
  bolt:'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>',
  gear:'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/></svg>',
  more:'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>',
  chev:'<svg class="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 9l6 6 6-6"/></svg>',
  bell:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0"/></svg>',
  search:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  spark:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 3l2.5 5.5L20 11l-5.5 2.5L12 19l-2.5-5.5L4 11l5.5-2.5z"/></svg>',
  check:'<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#1f6b4a" stroke-width="3.5"><path d="M4 12l5 5L20 6"/></svg>',
  eye:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  link:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2"><path d="M10 13a5 5 0 007 0l3-3a5 5 0 00-7-7l-1 1M14 11a5 5 0 00-7 0l-3 3a5 5 0 007 7l1-1"/></svg>',
  pin:'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-6-7-11a7 7 0 0114 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  up:'<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 16V4M6 10l6-6 6 6M4 20h16"/></svg>'
};
const avClass = f => f.kind === 'sklep' ? 'shop' : f.kind === 'rolnik' || f.kind === 'las' ? 'farm' : '';
const initials = n => n.split(/\s+/).filter(w => /^[A-ZĄĆĘŁŃÓŚŹŻ]/.test(w)).slice(0, 2).map(w => w[0]).join('') || n.slice(0, 2).toUpperCase();
const stars = r => '★★★★★'.slice(0, Math.round(r)) + '<span style="opacity:.25">' + '★★★★★'.slice(Math.round(r)) + '</span>';

/* ---------- AI scoring ---------- */
function capsOf(f) { const s = new Set(); (f.machines || []).forEach(m => (m.caps || []).forEach(c => s.add(c))); (f.competences||[]).forEach(c=>{ if(/etykiet/i.test(c)) s.add('etykietowanie'); }); return s; }
function freeFor(f, caps) { const ms = (f.machines || []).filter(m => (m.caps || []).some(c => caps.includes(c))); return ms.length ? Math.round(ms.reduce((a, m) => a + (+m.free || 0), 0) / ms.length) : 0; }
function offerFit(f, o) {
  if (!f) return 0;
  if (o.group) return 72;
  const caps = capsOf(f), cov = o.needs.filter(c => caps.has(c)).length;
  if (!cov) return Math.min(30, 12 + (f.kind === 'przetwórnia' ? 0 : 6));
  const d = km(f, o), free = freeFor(f, o.needs);
  return Math.max(10, Math.min(97, Math.round(48 + free * 0.45 + Math.max(0, 22 - d) * 0.6 + (o.clientRating || 4.5) * 3 - (o.budget < 2500 ? 8 : 0))));
}
function fitClass(s) { return s >= 85 ? '' : s >= 70 ? 'b' : s >= 50 ? 'a' : 'g'; }

/* ---------- notifications ---------- */
function notify(to, title, text, href, push) {
  const n = { id: uid(), to, title, text, href, ts: Date.now(), read: false };
  st.notifs.unshift(n); save();
  if (to === st.me) toast(title, text, href);
  if (push && st.ntfy) sendPush(title, text, push);
  refreshBell();
}
function sendPush(title, message, clickPath) {
  const click = /^https?:/.test(location.origin) ? location.origin + location.pathname + clickPath : undefined;
  return fetch('https://ntfy.sh/', { method: 'POST', body: JSON.stringify({ topic: st.ntfy, title, message, click, priority: 4, tags: ['link'] }) })
    .then(r => r.ok).catch(() => false);
}
function toast(title, text, href) {
  const t = document.createElement('div'); t.className = 'toast';
  t.innerHTML = `<div class="av sq" style="background:var(--green);width:34px;height:34px">${I.logo}</div><div><b>${esc(title)}</b><span>${esc(text)}</span></div>`;
  t.onclick = () => { if (href) location.hash = href; t.remove(); };
  $('#toasts').appendChild(t); setTimeout(() => t.remove(), 6500);
}
function ago(ts) { const m = Math.round((Date.now() - ts) / 6e4); if (m < 1) return 'teraz'; if (m < 60) return m + ' min temu'; const h = Math.round(m / 60); if (h < 24) return h + ' godz. temu'; const d = Math.round(h / 24); return d === 1 ? 'wczoraj' : d + ' dni temu'; }

/* ---------- modal ---------- */
function modal(html, onMount) { $('#modalBox').innerHTML = html; $('#modal').classList.add('on'); onMount && onMount($('#modalBox')); }
function closeModal() { $('#modal').classList.remove('on'); }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal(); });

/* ---------- typing (autouzupełnianie piórem) ---------- */
async function typeInto(el, text, speed = 22) {
  if (typeof el === 'string') el = $(el);
  if (!el) return;
  el.scrollIntoView({ block: 'nearest', behavior: FAST ? 'auto' : 'smooth' });
  el.classList.add('typing'); el.value = '';
  if (FAST) el.value = text;
  else for (const ch of text) { if (FAST) { el.value = text; break; } el.value += ch; el.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, speed * PACE)); }
  el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  el.classList.remove('typing');
}

/* ---------- router ---------- */
let pen = null;           // akcja przycisku pióra na bieżącym ekranie
const routes = [
  [/^\/?$/, landing, 'bare'],
  [/^\/rejestracja$/, register, 'bare'],
  [/^\/m\/dopasowanie$/, mobile, 'bare'],
  [/^\/rysik$/, penSetup, 'bare'],
  [/^\/panel$/, panel],
  [/^\/gielda$/, market],
  [/^\/oferta\/(\w+)$/, offerView],
  [/^\/zapotrzebowania$/, needsList],
  [/^\/zapotrzebowanie\/nowe$/, needNew],
  [/^\/zapotrzebowanie\/(\w+)$/, needView],
  [/^\/kontrakt\/(\w+)$/, contract],
  [/^\/firma\/(\w+)$/, firmView],
  [/^\/profil$/, () => firmView(st.me)],
  [/^\/rozwoj$/, () => RZ.view()],
  [/^\/rozwiazania$/, () => SOL.list()],
  [/^\/rozwiazania\/(\w+)$/, id => SOL.detail(id)],
  [/^\/kompetencje$/, () => SHEET.people()],
  [/^\/zakupy$/, () => SHEET.groups()],
  [/^\/wkrotce\/(kompetencje|zakupy)$/, w => { location.hash = w === 'zakupy' ? '/zakupy' : '/kompetencje'; }],
  [/^\/ustawienia$/, settings],
  [/^\/wkrotce\/(\w+)$/, soon]
];
function parseHash() { const h = location.hash.slice(1) || '/'; const [path, q] = h.split('?'); return { path, q: new URLSearchParams(q || '') }; }
function render() {
  const { path, q } = parseHash();
  if (path === '/rejestracja' && (!tourMode || st.me)) {
    if (!tourMode) beforeTour = st;
    tourMode = true; st = fresh(); reg = null;
    window.PREZ?.startRegistration();
  } else if (tourMode && path === '/') {
    tourMode = false; st = beforeTour; reg = null;
    window.PREZ?.endRegistration();
  }
  pen = null; learning = null; closeModal();
  let hit = routes.find(r => r[0].test(path));
  if (!hit) { location.hash = st.me ? '/panel' : '/'; return; }
  const args = path.match(hit[0]).slice(1);
  if (hit[2] !== 'bare' && !st.me) { location.hash = '/'; return; }
  if (hit[2] === 'bare') { $('#app').innerHTML = ''; hit[1](...args, q); }
  else {
    if (tourMode && /^\/(kontrakt|zapotrzebowanie)\//.test(path)) {
      const n = st.needs.find(x => x.id === args[0]);
      if (n?.match?.proc.id === 'witabo' && st.firms[n.by]?.temp && n.match.kind === 'dzem') {
        st.me = path.startsWith('/kontrakt/') ? 'witabo' : n.by;
        window.PREZ?.syncOrder(n, path.startsWith('/kontrakt/') ? 'supplier' : 'buyer');
      }
    }
    shell(path); hit[1](...args, q);
  }
  window.scrollTo(0, 0);
}
addEventListener('hashchange', render);

/* ---------- shell ---------- */
function shell(path) {
  document.body.classList.remove('navopen');
  const f = me();
  const isShop = f.kind === 'sklep';
  const navItem = (href, icon, label, extra = '') => `<a href="#${href}" class="${path === href || (href !== '/panel' && path.startsWith(href)) ? 'on' : ''}">${icon}${label}${extra}</a>`;
  const myNeeds = st.needs.filter(n => n.by === st.me).length;
  $('#app').innerHTML = `
  <div class="shell">
    <aside class="side nav">
      <a class="brand" href="#/panel"><i>${I.logo}</i><span>Kraśnik Razem<small>sieć współpracy firm</small></span></a>
      ${navItem('/panel', I.home, 'Panel')}
      ${navItem('/gielda', I.market, 'Giełda zleceń')}
      ${navItem('/zapotrzebowania', I.list, 'Moje zapotrzebowania', myNeeds ? `<span class="badge" style="background:var(--ink2)">${myNeeds}</span>` : '')}
      ${navItem('/profil', I.user, 'Twój profil')}
      ${navItem('/rozwoj', I.people, 'Kompetencje')}
      ${navItem('/rozwiazania', I.link.replace('#fff', 'currentColor').replace('width="20" height="20"', 'width="19" height="19"'), 'Gotowe rozwiązania')}
      <div class="grp ${st.sideOpen ? 'open' : ''}" id="moreGrp">${I.more}Więcej opcji${I.chev}</div>
      <div class="sub ${st.sideOpen ? 'open' : ''}" id="moreSub">
        ${navItem('/zapotrzebowanie/nowe', I.plus, 'Dodaj zapotrzebowanie')}
        ${navItem('/kompetencje', I.people, 'Baza kompetencji')}
        ${navItem('/zakupy', I.bolt, 'Wspólne zakupy')}
        ${navItem('/ustawienia', I.gear, 'Ustawienia')}
      </div>
      <div class="agent"><b><span class="live"></span>Agent AI</b>${isShop ? 'Szuka lokalnych dostawców do Twoich zapotrzebowań i układa najkrótszy łańcuch dostaw.' : 'Sprawdza każde nowe zlecenie pod Twoje maszyny, wolne moce i odległość.'}</div>
    </aside>
    <div class="main">
      <header class="topbar">
        <button class="iconbtn mnav" id="navBtn" aria-label="Menu"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button>
        <form class="search" id="searchForm">${I.search}<input id="q" placeholder="Szukaj zleceń, firm, maszyn…" autocomplete="off"></form>
        <div class="grow"></div>
        ${path === '/zapotrzebowania' ? '' : `<a class="btn r sm" href="#/zapotrzebowanie/nowe">${I.plus}Zapotrzebowanie</a>`}
        <div class="dd"><button class="iconbtn" id="bell">${I.bell}<span class="dot" id="bellDot" hidden></span></button><div class="menu" id="bellMenu"></div></div>
        <div class="dd"><div class="acct" id="acct"><span class="av ${avClass(f)}">${initials(f.name)}</span>${esc(f.name)}${I.chev}</div><div class="menu" id="acctMenu"></div></div>
      </header>
      <main class="content" id="view"></main>
    </div>
    <div class="navShade" id="navShade"></div>
    <nav class="tabbar">
      <a href="#/panel" class="${path === '/panel' ? 'on' : ''}">${I.home}<span>Panel</span></a>
      <a href="#/gielda" class="${path.startsWith('/gielda') || path.startsWith('/oferta') ? 'on' : ''}">${I.market}<span>Giełda</span></a>
      <a href="#/zapotrzebowanie/nowe" class="add">${I.plus}<span>Dodaj</span></a>
      <a href="#/zapotrzebowania" class="${path === '/zapotrzebowania' ? 'on' : ''}">${I.list}<span>Moje</span></a>
      <a id="tabMenu"><svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg><span>Więcej</span></a>
    </nav>
  </div>`;
  const navOpen = v => document.body.classList.toggle('navopen', v);
  $('#navBtn').onclick = () => navOpen(!document.body.classList.contains('navopen'));
  $('#tabMenu').onclick = () => navOpen(true);
  $('#navShade').onclick = () => navOpen(false);
  $$('.side a[href]').forEach(a => a.addEventListener('click', () => navOpen(false)));
  $('#moreGrp').onclick = () => { st.sideOpen = !st.sideOpen; save(); $('#moreGrp').classList.toggle('open', st.sideOpen); $('#moreSub').classList.toggle('open', st.sideOpen); };
  $('#searchForm').onsubmit = e => { e.preventDefault(); location.hash = '/gielda?q=' + encodeURIComponent($('#q').value); };
  $('#bell').onclick = e => { e.stopPropagation(); toggleMenu('#bellMenu'); renderBell(); };
  $('#acct').onclick = e => { e.stopPropagation(); toggleMenu('#acctMenu'); renderAcct(); };
  refreshBell();
}
function toggleMenu(sel) { $$('.menu').forEach(m => { if (m !== $(sel)) m.classList.remove('on'); }); $(sel).classList.toggle('on'); }
document.addEventListener('click', e => { if (!e.target.closest('.dd')) $$('.menu').forEach(m => m.classList.remove('on')); });
function myNotifs() { return st.notifs.filter(n => n.to === st.me); }
function refreshBell() { const c = myNotifs().filter(n => !n.read).length;
  for (const dot of $$('#bellDot, #mBell .dot')) dot.hidden = !c;
  if ($('#bellDot')) $('#bellDot').textContent = c; }
function renderBell() {
  const ns = myNotifs();
  $('#bellMenu').innerHTML = `<h6>Powiadomienia</h6>` + (ns.length ? ns.slice(0, 8).map(n => `<div class="notif ${n.read ? '' : 'unread'}" data-n="${n.id}"><span class="ic">${I.spark}</span><div><b>${esc(n.title)}</b><span>${esc(n.text)}</span><time>${ago(n.ts)}</time></div></div>`).join('') : '<div class="empty" style="padding:10px">Brak powiadomień.</div>');
  $$('#bellMenu .notif').forEach(el => el.onclick = () => { const n = st.notifs.find(x => x.id === el.dataset.n); n.read = true; save(); $('#bellMenu').classList.remove('on'); if (n.href) location.hash = n.href; refreshBell(); });
  ns.forEach(n => n.read = true); save(); setTimeout(refreshBell, 300);
}
function renderAcct() {
  const mine = ['witabo', 'sklep'].map(id => st.firms[id]).filter(f => f && f.registered !== false && f.id !== st.me);
  $('#acctMenu').innerHTML = `<h6>Zalogowano jako</h6><a href="#/profil"><span class="av ${avClass(me())}">${initials(me().name)}</span><span>${esc(me().name)}<small>${esc(me().town)} · zweryfikowano po NIP</small></span></a>
    ${mine.length ? '<h6>Przełącz firmę</h6>' + mine.map(f => `<a data-sw="${f.id}"><span class="av ${avClass(f)}">${initials(f.name)}</span><span>${esc(f.name)}${f.demo ? '<span class="ex">przykład</span>' : ''}<small>${esc(f.town)}</small></span></a>`).join('') : ''}
    <div class="hr" style="margin:6px 0"></div><a href="#/ustawienia">${I.gear}Ustawienia</a><a id="logout">Wyloguj</a>`;
  $$('#acctMenu [data-sw]').forEach(a => a.onclick = () => switchTo(a.dataset.sw));
  $('#logout').onclick = () => { st.me = null; save(); location.hash = '/'; };
}
function switchTo(id) { st.me = id; save(); if (location.hash === '#/panel') render(); else location.hash = '/panel'; }
function recordView(type, id) { st.views = st.views.filter(v => !(v.type === type && v.id === id)); st.views.unshift({ type, id, ts: Date.now() }); st.views = st.views.slice(0, 8); save(); }

/* =================================================================== */
/* LANDING                                                              */
/* =================================================================== */
function landing() {
  $('#app').innerHTML = `
  <div class="land">
    <div class="land-l">
      <div class="brand" style="padding:0"><i>${I.logo}</i><span>Kraśnik Razem<small>sieć współpracy firm powiatu kraśnickiego</small></span></div>
      <div class="hero">
        <span class="tag">Dla firm, rolników i sklepów z powiatu</span>
        <h1 style="margin-top:18px">Zlecenia z Kraśnika<br><em>dla firm z Kraśnika</em></h1>
        <p class="lead">Pokaż, co potrafisz i jakie maszyny masz wolne. Znajdź zlecenia i wybierz najkrótszy łańcuch dostaw, żeby pieniądze zostały w powiecie.</p>
        <div class="row"><a class="btn lg" href="#/rejestracja" data-primary>Rejestracja · rozpocznij pokaz</a><button class="btn o lg" id="showLogin">Zaloguj się</button></div>
        <p style="margin-top:12px">Zarejestruj Zielony Gaj, złóż zamówienie i zobacz, jak WITABO je przyjmuje.</p>
        <form class="login card" id="login" hidden>
          <div class="f"><label>NIP firmy</label><input class="in" id="lnip" inputmode="numeric" placeholder="np. 712 000 00 00"></div>
          <div class="f" style="margin-top:10px"><label>Hasło</label><input class="in" type="password" id="lpass" placeholder="••••••••"></div>
          <div class="row" style="margin-top:14px"><button class="btn">Zaloguj</button><span class="sm rasp" id="lerr"></span></div>
        </form>
      </div>
      <div class="xs mut">Prototyp KRAS/HACK 2026. Dane firm oznaczone „przykład” są przykładowe. · <a class="link" style="font-size:12px" href="#/rysik">Dopasuj rysik</a></div>
    </div>
    <div class="land-r">
      <div class="pt"><span class="num">1</span><div><b>Rejestracja po NIP</b><span>Dane pobieramy z rejestru, nie musisz ich przepisywać.</span></div></div>
      <div class="pt"><span class="num">2</span><div><b>Realizacje, kompetencje, maszyny</b><span>Wgraj realizacje z Excela i pokaż wolne moce maszyn.</span></div></div>
      <div class="pt"><span class="num">3</span><div><b>Dopasowane zlecenia</b><span>Zobacz, dlaczego zlecenie się opłaca.</span></div></div>
      <div class="pt"><span class="num">4</span><div><b>Lokalny łańcuch dostaw</b><span>Zapotrzebowanie łączy rolników, przetwórnie i sklepy z powiatu.</span></div></div>
    </div>
  </div>`;
  $('#showLogin').onclick = () => { $('#login').hidden = false; $('#lnip').focus(); };
  $('#login').onsubmit = e => {
    e.preventDefault();
    const nip = $('#lnip').value.replace(/\D/g, '');
    const f = Object.values(st.firms).filter(x => x.nip === nip && x.registered !== false).pop(); /* przy kilku kontach: najnowsze */
    if (!f) { $('#lerr').textContent = 'Nie znamy tego NIP-u. Załóż konto.'; return; }
    st.me = f.id; save(); location.hash = '/panel';
  };
  pen = () => { location.hash = '/rejestracja'; };
}

/* =================================================================== */
/* REJESTRACJA                                                          */
/* =================================================================== */
const SUGGEST = ['HACCP','ISO 9001','Transport własny','Wózki widłowe (UDT)','Sprzedaż hurtowa','Projektowanie 3D','Pierwsza pomoc'];
const poolFor = nip => (D.pool || []).find(p => p.nip === nip);
const CAPS = { 'warzenie':'Warzenie / gotowanie', 'rozlew-sloiki':'Rozlew do słoików', 'pasteryzacja':'Pasteryzacja', 'mrozenie':'Mrożenie', 'skladowanie':'Składowanie chłodnicze', 'etykietowanie':'Etykietowanie', 'przecieranie':'Przecieranie owoców', 'cnc':'Obróbka CNC', 'malowanie':'Malowanie proszkowe', 'giecie':'Gięcie blach', 'wypiek':'Wypiek', 'cnc-drewno':'CNC drewna', 'stolarka':'Stolarka / okleinowanie', 'lakierowanie':'Lakierowanie', 'transport':'Transport / dostawy', 'sprzedaz':'Sprzedaż / ekspozycja', 'palety':'Palety', 'skrzynki':'Skrzynki', 'suszenie':'Suszenie drewna', 'ciecie-drewna':'Cięcie drewna', 'scinka':'Ścinka drewna', 'zrywka':'Zrywka', 'wywoz-drewna':'Wywóz drewna' };
let reg = null;
function register() {
  reg = reg || { step: 0, nip: '', data: null, rows: [], fileName: '', comp: [], machines: [], noTake: '', consent: false };
  const titles = ['Dane firmy', 'Realizacje', 'Kompetencje', 'Maszyny i możliwości', 'Podsumowanie'];
  const done = [!!reg.data, reg.rows.length > 0, reg.comp.length > 0, reg.machines.length > 0, reg.consent];
  const pct = Math.round(done.slice(0, 4).filter(Boolean).length / 4 * 100);
  $('#app').innerHTML = `
  <div class="regw" style="max-width:1240px;margin:0 auto;padding:22px 28px 40px">
    <div class="row" style="margin-bottom:22px"><a class="brand" href="#/" style="padding:0"><i>${I.logo}</i><span>Kraśnik Razem<small>${tourMode ? 'Pokaz · Zielony Gaj i WITABO' : 'Rejestracja firmy'}</small></span></a><div class="grow"></div><a class="link" href="#/">Anuluj</a></div>
    <div class="wiz">
      <div class="card" style="padding:24px 26px">
        <div class="steps">${titles.map((t, i) => `<div class="${i === reg.step ? 'on' : ''} ${i < reg.step ? 'done' : ''}"><i></i>${i + 1}. ${t}</div>`).join('')}</div>
        <div id="stepBody"></div>
        <div class="wiz-foot">
          <button class="btn o" id="back" ${reg.step === 0 ? 'disabled' : ''}>Wstecz</button>
          <button class="btn" id="nextBtn" data-primary>${reg.step === 4 ? 'Załóż konto' : 'Dalej'}</button>
        </div>
      </div>
      <div class="stack">
        <div class="card safe">
          <h2>Twoje dane są bezpieczne</h2>
          <ul style="margin-top:6px">
            <li><span class="ck">${I.check}</span><span><b>Tylko dane z rejestru.</b> NIP, REGON i PKD pobieramy z CEIDG/GUS.</span></li>
            <li><span class="ck">${I.check}</span><span><b>Firma fikcyjna do pokazu.</b> Przycisk „Wypełnij” zakłada konto, którego nie zapisujemy w żadnej bazie.</span></li>
            <li><span class="ck">${I.check}</span><span><b>Oferty widzą tylko zweryfikowane firmy.</b> Serwer stoi w Kraśniku (KCPiI).</span></li>
          </ul>
        </div>
        <div class="card">
          <div class="row"><h2 class="grow">Profil firmy</h2><b style="font-size:20px">${pct}%</b></div>
          <div class="meter"><i style="width:${pct}%"></i></div>
          <div class="todo">${titles.slice(0, 4).map((t, i) => `<div class="${done[i] ? 'done' : ''}">${done[i] ? '✓' : '○'} ${t}</div>`).join('')}</div>
          <div class="xs mut" style="margin-top:10px">Pełny profil dostaje 3× więcej dopasowań.</div>
        </div>
      </div>
    </div>
  </div>`;
  [regStep1, regStep2, regStep3, regStep4, regStep5][reg.step]();

  $('#back').onclick = () => { reg.step--; register(); };
  $('#nextBtn').onclick = regNext;
  if (tourMode && reg.step > 0) {
    const title = $('#stepBody h1');
    const bar = document.createElement('div');
    bar.className = 'row wrap';
    title.before(bar); bar.append(title);
    bar.insertAdjacentHTML('beforeend', `<button type="button" class="btn" id="stepFill" ${done[reg.step] ? 'disabled' : ''}>${I.spark}${done[reg.step] ? 'Wypełniono' : 'Wypełnij'}</button>`);
    $('#stepFill').onclick = () => {
      if (penBusy || !reg) return;
      const pf = poolFor(reg.nip);
      if (reg.step === 1) { reg.rows = clone(pf.rows); reg.fileName = 'realizacje_2024-2026.xlsx'; }
      if (reg.step === 2) reg.comp = pf.competences.slice();
      if (reg.step === 3) { reg.machines = clone(pf.machines); reg.noTake = pf.firm.noTake; }
      if (reg.step === 4) reg.consent = true;
      register();
    };
  }
  window.PREZ?.refreshGuide();
}
function regNext() {
  const need = [() => !!reg.data || 'Najpierw pobierz dane firmy po NIP.', () => true, () => true, () => true, () => reg.consent || 'Zaznacz zgodę, aby założyć konto.'][reg.step]();
  if (need !== true) { toast('Uzupełnij krok', need); return; }
  if (reg.step < 4) { reg.step++; register(); return; }
  /* utworzenie konta */
  const id = 'f' + uid(), pf = poolFor(reg.nip);
  const base = Object.assign({ id, kind: 'firma', town: 'Kraśnik', lat: 50.93, lon: 22.23, rating: 0, reviews: 0, opinions: [], since: reg.data.since }, pf ? clone(pf.firm) : {});
  Object.assign(base, { name: reg.data.name, nip: reg.nip, pkd: reg.data.pkd, registered: true, temp: reg.nip === DEMO_NIP, competences: reg.comp.slice(), machines: clone(reg.machines), noTake: reg.noTake,
    history: reg.rows.map(r => ({ date: r[0], client: r[1], what: r[2], qty: r[3], value: parseFloat(String(r[4]).replace(/\s/g, '').replace(',', '.')) || 0 })) });
  st.firms[id] = base; st.me = id; reg = null; save();
  loadRoads().then(ch => { if (ch && location.hash === '#/panel') render(); });
  location.hash = '/panel';
  const cnt = D.offers.filter(o => !o.group && offerFit(base, o) >= 60).length;
  setTimeout(() => notify(id, 'Konto zweryfikowane', cnt ? `Znaleziono ${cnt} ${cnt === 1 ? 'zlecenie pasujące' : 'zlecenia pasujące'} do Twoich maszyn.` : 'Powiadomimy Cię o pasujących zleceniach.', '/gielda'), 600);
}
/* krok 1: NIP + rejestr */
function regStep1() {
  const d = reg.data;
  const fld = (label, val) => `<div class="f"><label>${label}</label><div class="in-wrap"><input class="in" readonly value="${esc(val || '')}" placeholder="pobierzemy z rejestru"></div></div>`;
  $('#stepBody').innerHTML = `
    <div class="row wrap" style="gap:12px;margin-bottom:8px">
      <h1>Dane firmy</h1>
      <button type="button" class="btn" id="demoFill" style="height:46px;flex:none">${I.spark}Wypełnij</button>
    </div>
    <p class="ink2" style="margin:4px 0 18px">Wybierz „Wypełnij”, aby rozpocząć od danych Zielonego Gaju. Po rejestracji przejdziesz do zamówienia dla WITABO.</p>
    <div class="row wrap" style="align-items:flex-end">
      <div class="f grow" style="flex-basis:180px"><label>NIP</label><input class="in" id="nip" inputmode="numeric" maxlength="13" placeholder="000 000 00 00" value="${esc(reg.nip)}"></div>
      <button class="btn o" id="lookup" style="height:46px">Pobierz z rejestru</button>
    </div>
    <div class="found" id="found" style="margin:10px 0 6px">${d ? (reg.nip === DEMO_NIP ? `${I.check} Ten NIP zawsze wczytuje Zielony Gaj. W pokazie zobaczysz też to samo zamówienie na koncie WITABO. Dane demonstracyjne.` : `${I.check} Firma znaleziona w rejestrze CEIDG`) : ''}</div>
    <div class="grid2">
      ${fld('Nazwa firmy', d && d.name)}${fld('Branża (PKD)', d && (d.pkd + ' · ' + d.pkdName))}
      ${fld('Adres siedziby', d && d.addr, 1)}${fld('Właściciel / reprezentant', d && d.owner, 1)}
      ${fld('REGON', d && d.regon, 1)}${fld('Kontakt', d && d.contact, 1)}
    </div>`;
  const look = async () => {
    reg.nip = $('#nip').value.replace(/\D/g, '');
    if (reg.nip.length !== 10) { $('#found').innerHTML = '<span class="rasp">NIP ma 10 cyfr.</span>'; return; }
    $('#found').innerHTML = '<span class="spin"></span><span class="ink2" style="font-weight:500">Sprawdzam w CEIDG i GUS…</span>';
    await sleep(600);
    const pf = poolFor(reg.nip), r = pf ? pf.reg : D.registry[reg.nip];
    /* ta sama firma może być rejestrowana wielokrotnie (demo): każda rejestracja tworzy nowe konto */
    if (!r) { $('#found').innerHTML = '<span class="rasp">Nie znaleźliśmy firmy o tym NIP-ie. Sprawdź numer.</span>'; return; }
    if (tourMode && reg.nip !== DEMO_NIP) {
      tourMode = false; st = beforeTour; window.PREZ?.endRegistration();
    }
    reg.data = r; register();
  };
  $('#lookup').onclick = look;
  $('#demoFill').onclick = () => { if (!penBusy && pen) penPress(); };
  $('#nip').onkeydown = e => { if (e.key === 'Enter') look(); };
  pen = reg.data ? null : async () => {
    const n = DEMO_NIP, txt = `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6, 8)} ${n.slice(8)}`; await typeInto('#nip', txt, 1000 / txt.length / PACE); /* NIP wpisuje się w 1 s */ await look(); };
}
/* krok 2: realizacje z Excela */
function regStep2() {
  $('#stepBody').innerHTML = `
    <h1>Dotychczasowe realizacje</h1><p class="ink2" style="margin:4px 0 18px">Wgraj plik z Excela (.xlsx) albo CSV. Odczytamy, co i dla kogo robiłeś. Nazwy klientów pozostaną ukryte.</p>
    <label class="drop" id="drop"><input type="file" id="file" accept=".xlsx,.csv,.txt" hidden>
      <div style="color:var(--green)">${I.up}</div><b>Przeciągnij plik tutaj albo dotknij, aby wybrać</b><div class="sm mut">Kolumny: Data, Klient, Produkt / usługa, Ilość, Wartość · <a class="link" id="tpl">pobierz szablon</a></div></label>
    <div id="sheetBox"></div>`;
  const drop = $('#drop');
  ['dragover', 'dragenter'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => e.dataTransfer.files[0] && loadFile(e.dataTransfer.files[0]));
  $('#file').onchange = e => e.target.files[0] && loadFile(e.target.files[0]);
  $('#tpl').onclick = e => { e.preventDefault(); e.stopPropagation(); const csv = '﻿Data;Klient;Produkt / usługa;Ilość;Wartość\n' + D.pool[0].rows.map(r => r.join(';')).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'realizacje-szablon.csv'; a.click(); };
  drawSheet(false);
  pen = reg.rows.length ? null : async () => {
    const pf = poolFor(reg.nip) || D.pool[0];
    reg.fileName = 'realizacje_2024-2026.xlsx'; reg.rows = [];
    drawSheet(true);
    for (const r of pf.rows) { reg.rows.push(r.slice()); drawSheet(false, true); await sleep(260); }
    register();
  };
}
async function loadFile(file) {
  try {
    let rows;
    if (/\.xlsx$/i.test(file.name)) rows = await parseXlsx(await file.arrayBuffer());
    else { const t = await file.text(); const sep = t.split('\n')[0].includes(';') ? ';' : ','; rows = t.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim()).map(l => l.split(sep).map(c => c.replace(/^"|"$/g, '').trim())); }
    if (rows.length && rows[0].some(c => /data|klient|produkt/i.test(c || ''))) rows.shift();
    reg.rows = rows.filter(r => r.some(Boolean)).map(r => [0, 1, 2, 3, 4].map(i => r[i] ?? ''));
    reg.fileName = file.name; register();
  } catch (e) { toast('Nie udało się odczytać pliku', String(e.message || e)); }
}
function drawSheet(fly, lastNew) {
  const box = $('#sheetBox'); if (!box) return;
  if (!reg.fileName) { box.innerHTML = ''; return; }
  const total = reg.rows.reduce((a, r) => a + (parseFloat(String(r[4]).replace(/\s/g, '').replace(',', '.')) || 0), 0);
  const show = reg.rows.slice(0, 7);
  box.innerHTML = `
    <div class="file ${fly ? 'fly' : ''}" style="margin-top:14px"><div class="xlico">X</div><div class="grow"><b>${esc(reg.fileName)}</b><div class="sm mut">${reg.rows.length} pozycji · łącznie ${zl(total)}</div></div>${reg.rows.length ? `<span class="tag">${I.spark}Odczytano ${reg.rows.length} realizacji</span>` : '<span class="spin"></span>'}</div>
    <div class="sheet"><div class="bar"><span>Arkusz1 · podgląd</span><span>klienci ukryci</span></div><table>
      <tr><th></th><th>Data</th><th>Klient</th><th>Produkt / usługa</th><th>Ilość</th><th>Wartość</th></tr>
      ${show.map((r, i) => `<tr class="${lastNew && i === show.length - 1 ? 'new' : ''}"><td>${i + 2}</td><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td><td>${esc(r[3])}</td><td>${esc(r[4])}${/\d$/.test(r[4]) ? ' zł' : ''}</td></tr>`).join('')}
      ${reg.rows.length > 7 ? `<tr><td></td><td colspan="5" class="mut">i jeszcze ${reg.rows.length - 7}…</td></tr>` : ''}
    </table></div>`;
}
/* minimalny czytnik .xlsx (zip + XML) bez bibliotek */
async function parseXlsx(buf) {
  const dv = new DataView(buf), dec8 = new TextDecoder();
  let e = buf.byteLength - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('To nie jest plik .xlsx');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const files = {};
  for (let i = 0; i < n; i++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
    files[dec8.decode(new Uint8Array(buf, p + 46, nl))] = { method, csize, lho }; p += 46 + nl + xl + cl;
  }
  const get = async name => {
    const f = files[name]; if (!f) return null;
    const start = f.lho + 30 + dv.getUint16(f.lho + 26, true) + dv.getUint16(f.lho + 28, true);
    const data = new Uint8Array(buf, start, f.csize);
    if (f.method === 0) return dec8.decode(data);
    return await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  };
  const xml = s => new DOMParser().parseFromString(s, 'application/xml');
  const strings = []; const ss = await get('xl/sharedStrings.xml');
  if (ss) xml(ss).querySelectorAll('si').forEach(si => strings.push([...si.querySelectorAll('t')].map(t => t.textContent).join('')));
  const sheetName = Object.keys(files).find(k => /^xl\/worksheets\/sheet\d*\.xml$/.test(k));
  const doc = xml(await get(sheetName));
  const col = ref => { let c = 0; for (const ch of ref.replace(/\d/g, '')) c = c * 26 + ch.charCodeAt(0) - 64; return c - 1; };
  const rows = [];
  doc.querySelectorAll('sheetData row').forEach(r => {
    const row = [];
    r.querySelectorAll('c').forEach(c => {
      const t = c.getAttribute('t'), v = c.querySelector('v');
      let val = t === 's' ? strings[+v.textContent] : t === 'inlineStr' ? c.querySelector('is').textContent : v ? v.textContent : '';
      row[col(c.getAttribute('r'))] = val;
    });
    rows.push(row);
  });
  /* daty Excela (liczby seryjne) w pierwszej kolumnie */
  rows.forEach((r, i) => { if (i && /^\d{5}(\.\d+)?$/.test(r[0] || '')) { const d = new Date(Date.UTC(1899, 11, 30) + (+r[0]) * 864e5); r[0] = String(d.getUTCMonth() + 1).padStart(2, '0') + '.' + d.getUTCFullYear(); } });
  return rows;
}
/* krok 3: kompetencje */
function regStep3() {
  const pf = poolFor(reg.nip);
  const all = [...new Set([...(pf ? pf.competences : []), ...SUGGEST, ...reg.comp])];
  $('#stepBody').innerHTML = `
    <h1>Kompetencje</h1><p class="ink2" style="margin:4px 0 18px">Co umiecie Wy i Wasi ludzie? Na tej podstawie dobieramy zlecenia. Proponujemy kompetencje typowe dla PKD ${esc(reg.data.pkd)}.</p>
    <div class="chips" id="chips">${all.map(c => `<span class="chip ${reg.comp.includes(c) ? 'on' : ''}" data-c="${esc(c)}">${reg.comp.includes(c) ? '✓ ' : '+ '}${esc(c)}</span>`).join('')}</div>
    <form class="row" id="addComp" style="margin-top:16px"><input class="in grow" id="compIn" placeholder="Dodaj własną, np. operator CNC, 8 lat"><button class="btn o">Dodaj</button></form>
    <div class="quote" style="margin-top:18px">Kompetencje ludzi, nie tylko firmy. O taką bazę prosiła firma z panelu KRAS/HACK, z logowaniem pracodawców po NIP.</div>`;
  $$('#chips .chip').forEach(ch => ch.onclick = () => { const c = ch.dataset.c; reg.comp = reg.comp.includes(c) ? reg.comp.filter(x => x !== c) : [...reg.comp, c]; register(); });
  $('#addComp').onsubmit = e => { e.preventDefault(); const v = $('#compIn').value.trim(); if (v) { reg.comp.push(v); register(); } };
  pen = reg.comp.length ? null : async () => {
    for (const c of (pf ? pf.competences : SUGGEST.slice(0, 3))) { reg.comp.push(c); const ch = $(`#chips .chip[data-c="${c}"]`); if (ch) { ch.classList.add('on'); ch.textContent = '✓ ' + c; } await sleep(140); }
    register();
  };
}
/* krok 4: maszyny */
function regStep4() {
  $('#stepBody').innerHTML = `
    <h1>Maszyny i możliwości</h1><p class="ink2" style="margin:4px 0 14px">Pokaż, co masz i ile mocy jest wolne. Wolne moce to najcenniejsza informacja dla zleceniodawców.</p>
    <div id="machs">${reg.machines.length ? reg.machines.map((m, i) => machRow(m, i, true)).join('') : '<div class="empty">Nie dodano jeszcze maszyn.</div>'}</div>
    <form class="newm" id="newM">
      <div class="grid2"><div class="f"><label>Maszyna / linia</label><input class="in" id="mName" placeholder="np. Kocioł warzelny 500 l"></div><div class="f"><label>Wydajność / opis</label><input class="in" id="mNote" placeholder="np. do 1 200 szt./h"></div></div>
      <div class="f" style="margin-top:10px"><label>Co potrafi</label><div class="chips" id="mCaps">${Object.entries(CAPS).filter(([k]) => k !== 'przecieranie').map(([k, v]) => `<span class="chip" data-k="${k}">${v}</span>`).join('')}</div></div>
      <div class="row" style="margin-top:10px"><div class="f grow"><label>Wolne moce: <b id="mFreeV">30%</b></label><input type="range" id="mFree" min="0" max="100" value="30" style="accent-color:var(--green)"></div><button class="btn">Dodaj maszynę</button></div>
    </form>
    <div class="f" style="margin-top:14px"><label>Czego nie przyjmujecie?</label><input class="in" id="noTake" placeholder="np. zleceń poniżej 2 000 zł" value="${esc(reg.noTake)}"></div>`;
  $$('#mCaps .chip').forEach(c => c.onclick = () => c.classList.toggle('on'));
  $('#mFree').oninput = e => $('#mFreeV').textContent = e.target.value + '%';
  $('#noTake').oninput = e => reg.noTake = e.target.value;
  $$('#machs [data-del]').forEach(b => b.onclick = () => { reg.machines.splice(+b.dataset.del, 1); register(); });
  $('#newM').onsubmit = e => {
    e.preventDefault(); const name = $('#mName').value.trim(); if (!name) return;
    reg.machines.push({ name, note: $('#mNote').value.trim(), caps: $$('#mCaps .chip.on').map(c => c.dataset.k), free: +$('#mFree').value }); register();
  };
  requestAnimationFrame(() => $$('#machs .cap .b i').forEach(i => i.style.width = i.dataset.w + '%'));
  const pf = poolFor(reg.nip) || D.pool[0];
  pen = reg.machines.length ? null : async () => {
    for (const m of pf.machines) {
      await typeInto('#mName', m.name, 14); await typeInto('#mNote', m.note, 10);
      $$('#mCaps .chip').forEach(c => c.classList.toggle('on', m.caps.includes(c.dataset.k)));
      $('#mFree').value = m.free; $('#mFreeV').textContent = m.free + '%'; await sleep(250);
      reg.machines.push(clone(m)); const nt = reg.noTake; register(); reg.noTake = nt; await sleep(250);
    }
    await typeInto('#noTake', pf.firm.noTake, 14); reg.noTake = $('#noTake').value; register();
  };
}
function machRow(m, i, del) {
  return `<div class="mach"><div class="nm">${esc(m.name)}<small>${esc(m.note || '')}${m.caps && m.caps.length ? ' · ' + m.caps.map(c => CAPS[c] || c).join(', ') : ''}</small></div>
    <div class="cap"><div class="t"><span>wolne moce</span><b>${m.free}%</b></div><div class="b"><i data-w="${m.free}" style="width:${del ? 0 : m.free}%"></i></div></div>${del ? `<button class="btn o sm" data-del="${i}">Usuń</button>` : ''}</div>`;
}
/* krok 5: podsumowanie */
function regStep5() {
  const d = reg.data;
  $('#stepBody').innerHTML = `
    <h1>Podsumowanie</h1><p class="ink2" style="margin:4px 0 18px">Tak zobaczą Cię inne zweryfikowane firmy.</p>
    <div class="card" style="box-shadow:none;border:1px solid var(--line)">
      <div class="row"><span class="av lg">${initials(d.name)}</span><div class="grow"><h2>${esc(d.name)} <span class="tag">${I.check}Zweryfikowano po NIP</span></h2><div class="sm ink2">${esc(d.pkdName)} · ${esc((poolFor(reg.nip) || { firm: { town: "Kraśnik" } }).firm.town)}</div></div></div>
      <div class="grid3" style="margin-top:16px">
        <div class="kpi" style="box-shadow:none;background:#f6f8f7"><div class="l">Realizacje</div><div class="n">${reg.rows.length}</div></div>
        <div class="kpi" style="box-shadow:none;background:#f6f8f7"><div class="l">Kompetencje</div><div class="n">${reg.comp.length}</div></div>
        <div class="kpi" style="box-shadow:none;background:#f6f8f7"><div class="l">Maszyny</div><div class="n">${reg.machines.length}</div></div>
      </div>
      <div class="chips" style="margin-top:14px">${reg.comp.slice(0, 6).map(c => `<span class="chip on">${esc(c)}</span>`).join('')}</div>
    </div>
    <label class="check" style="margin-top:18px"><input type="checkbox" id="consent" ${reg.consent ? 'checked' : ''}>Akceptuję regulamin. Moje dane kontaktowe, klienci i kwoty będą widoczne tylko dla zweryfikowanych firm, którym na to pozwolę.</label>`;
  $('#consent').onchange = e => { reg.consent = e.target.checked; register(); };
  pen = reg.consent ? null : async () => { $('#consent').checked = true; reg.consent = true; register(); $('#nextBtn').classList.add('flash'); pen = null; };
}

/* =================================================================== */
/* PANEL                                                                */
/* =================================================================== */
function contractsFor(id) { return st.needs.filter(n => n.match && n.match.proc && n.match.proc.id === id && n.status !== 'odrzucony'); }
function demoPrompt() {
  const order = st.needs.find(n => n.by === st.me && n.match?.proc.id === 'witabo' && n.match.kind === 'dzem');
  if (order) return analysisChoices(order, '');
  return `<div class="card row wrap" style="margin-bottom:16px;background:#edf8f1">
    <div class="grow" style="flex-basis:240px"><span class="tag">${I.spark} Propozycja Agenta AI · demo</span>
    <h2 style="margin:8px 0">Dżem malinowy dla Zielonego Gaju</h2>10 000 słoików · 5 dostaw po 2 000 szt. · produkcja WITABO</div>
    <a class="btn" href="#/zapotrzebowanie/nowe?demo=dzem">Wypełnij zamówienie</a></div>`;
}
function analysisChoices(n, active) {
  const m = n.match;
  if (!tourMode || !st.firms[n.by]?.temp || m?.proc.id !== 'witabo' || m.kind !== 'dzem') return '';
  const tab = (side, name, metric, desc) => `<a data-analysis="${side}" href="#/${side}/${n.id}" ${side===active?'aria-current="page"':''}
    style="flex:1 1 235px;min-width:0;display:grid;gap:4px;padding:14px;border:2px solid ${side===active?'#1f6b4a':'#d7e5dc'};background:${side===active?'#edf8f1':'white'};border-radius:14px">
    <b class="green">${name} · ${side===active?'otwarta analiza':'Zobacz analizę →'}</b><strong style="font-size:19px">${metric}</strong><span class="sm ink2">${desc}</span></a>`;
  return `<section class="card" style="margin-bottom:16px"><span class="tag">${I.spark} Agent AI · symulacja</span>
    <h2 style="margin:8px 0">Dwie analizy tego samego zamówienia</h2>
    <p class="sm ink2">${esc(n.title)} · ${num(n.qtyN)} ${esc(n.unit)} · ${m.suppliers.length} dostawców → WITABO → Zielony Gaj</p>
    <div class="row wrap" style="gap:10px;margin-top:12px">
    ${tab('zapotrzebowanie','Zielony Gaj',zl(m.shopSaving)+' oszczędności','Łańcuch dostaw, trasa i porównanie cen')}
    ${tab('kontrakt','WITABO','Wynik kontraktu: '+zl(m.profit),'Przychód, koszty, harmonogram i ryzyko')}</div></section>`;
}
function panel() {
  const f = me();
  if (f.kind === 'sklep') return shopPanel();
  const scored = D.offers.map(o => ({ o, s: offerFit(f, o) })).sort((a, b) => b.s - a.s);
  const top = scored.filter(x => x.s >= 60 && !x.o.group).slice(0, 3);
  const freeAvg = f.machines && f.machines.length ? Math.round(f.machines.reduce((a, m) => a + (+m.free || 0), 0) / f.machines.length) : 0;
  const ctrs = contractsFor(f.id);
  $('#view').innerHTML = `
    <div class="page-h"><div class="grow"><h1>Dzień dobry, ${esc(f.name)}</h1><p>${top.length ? `Agent AI ma dla Ciebie ${top.length} dopasowania z powiatu.` : 'Uzupełnij maszyny, a dopasujemy zlecenia.'}</p></div><a class="btn o" href="#/gielda">Otwórz giełdę</a></div>
    ${tourMode && f.temp ? demoPrompt() : ''}
    ${ctrs.map(n => `<a class="banner" href="#/kontrakt/${n.id}"><span class="ic">${I.link}</span><div class="grow"><div class="tag r">Możliwy kontrakt · ${n.status === 'zaakceptowany' ? 'przyjęty' : 'nowy'}</div><h2 style="margin-top:6px">${esc(n.title)}</h2><div class="sm ink2">${esc(st.firms[n.by].name)} · ${num(n.qtyN)} ${esc(n.unit)} · Przygotowano kosztorys, zyski i ocenę ryzyka</div></div><span class="btn r">Zobacz analizę</span></a>`).join('')}
    <div class="grid3" style="margin-bottom:20px">
      <div class="kpi"><div class="l">Średnie wolne moce maszyn</div><div class="n">${freeAvg}%</div></div>
      <div class="kpi"><div class="l">Dopasowania w tym tygodniu</div><div class="n">${top.length + ctrs.length}</div></div>
      <div class="kpi"><div class="l">Ocena po zleceniach</div><div class="n">${f.rating ? dec(f.rating) : '–'} <span class="stars" style="font-size:15px">${f.rating ? stars(f.rating) : ''}</span></div></div>
    </div>
    <div class="dash">
      <div class="stack" style="gap:12px">
        <div class="sec-h" style="margin:0"><h2>Proponowane dla Ciebie</h2><a class="link" href="#/gielda">Wszystkie zlecenia →</a></div>
        ${top.map((x, i) => offerCard(x.o, x.s, f, i === 0)).join('') || '<div class="card empty">Brak dopasowań. Dodaj maszyny w profilu.</div>'}
      </div>
      <div class="stack">
        <div class="card"><div class="sec-h"><h2>Ostatnio oglądane</h2></div>${recentHtml()}</div>
        <div class="card"><div class="sec-h"><h2>Potencjalni kupcy</h2></div>
          ${f.kind === 'przetwórnia' ? `<div class="mini" onclick="location.hash='/firma/sklep'"><div class="ic" style="background:var(--rasp2);color:var(--rasp)">PB</div><div><b>Sklep Pod Basztą</b><span>szuka lokalnych dżemów · ${km(f, st.firms.sklep)} km</span></div></div>` : ''}
          ${[...new Set(scored.filter(x => x.s >= 50 && !x.o.group).map(x => x.o))].slice(0, 3).map(o => `<div class="mini" onclick="location.hash='/oferta/${o.id}'"><div class="ic" style="background:var(--rasp2);color:var(--rasp)">${initials(o.by)}</div><div><b>${esc(o.by)}</b><span>zamawia u firm takich jak Twoja · ${km(f, o)} km</span></div></div>`).join('')}
          <div class="mini"><div class="ic">+</div><div><b>Kolejni kupcy w powiecie</b><span>Powiadomimy Cię, gdy złożą zlecenie</span></div></div></div>
        <div class="card"><div class="sec-h"><h2>Twoje opinie</h2><span class="stars">${stars(f.rating || 0)}</span><b>${f.rating ? dec(f.rating) : ''}</b></div>
          ${(f.opinions || []).slice(0, 2).map(o => `<div class="op"><p>„${esc(o.text)}”</p><div class="xs mut">${esc(o.who)} · ${o.stars}★</div></div>`).join('') || '<div class="empty">Pierwsza opinia pojawi się po zrealizowanym zleceniu.</div>'}
          <div class="xs mut" style="margin-top:8px">Ocenić można tylko po zrealizowanym zleceniu.</div></div>
      </div>
    </div>`;
  bindOffers();
  pen = async () => { const open = ctrs.find(n => n.status !== 'zaakceptowany'); const o = $('.offer:not(.open)'); if (open) location.hash = '/kontrakt/' + open.id; else if (o) o.querySelector('.aibtn').click(); else if (st.firms.sklep) switchTo('sklep'); };
}
function offerCard(o, s, f, open) {
  const why = (o.why || []).map(w => w.replace('{free_warzenie}', freeFor(f, ['warzenie'])));
  return `<div class="offer ${open ? 'open' : ''}" data-o="${o.id}">
    <div class="hd"><span class="fit ${fitClass(s)}">${s}%</span><h3><a href="#/oferta/${o.id}">${esc(o.title)}</a><span class="ex">przykład</span></h3><span class="tag g">${I.pin}${km(f, o)} km</span></div>
    <div class="meta"><span>Termin: ${esc(o.due)}</span>${o.budget ? `<span>Budżet: ${zl(o.budget)}</span>` : ''}<span>${esc(o.by)}</span>${o.clientRating ? `<span class="stars">${stars(o.clientRating)}</span>` : ''}</div>
    ${why.length ? `<button class="aibtn">${I.spark}${open ? 'Ukryj analizę AI' : 'Analiza AI: dlaczego to się opłaca'}</button>
    <div class="aibox ${open ? 'on' : ''}"><div class="in2"><ul>${why.map(w => `<li>${esc(w)}</li>`).join('')}</ul>
      <div class="nums"><div>Szac. marża<b>≈ ${zl(o.margin)}</b></div><div>Czas pracy<b>${o.days} ${o.days === 1 ? 'dzień' : 'dni'}</b></div><div>Ryzyko<b class="green">niskie</b></div></div></div></div>` : ''}
  </div>`;
}
function bindOffers() {
  $$('.offer .aibtn').forEach(b => b.onclick = () => {
    const c = b.closest('.offer'), on = !c.classList.contains('open');
    c.classList.toggle('open', on); c.querySelector('.aibox').classList.toggle('on', on);
    b.innerHTML = I.spark + (on ? 'Ukryj analizę AI' : 'Analiza AI: dlaczego to się opłaca');
    if (on) recordView('offer', c.dataset.o);
  });
}
function recentHtml() {
  const items = st.views.slice(0, 4).map(v => {
    if (v.type === 'offer') { const o = D.offers.find(x => x.id === v.id); return o && `<div class="mini" onclick="location.hash='/oferta/${o.id}'"><div class="ic">${o.cat === 'Metalowa' ? 'MET' : o.group ? 'GR' : 'ZL'}</div><div><b>${esc(o.title)}</b><span>${esc(o.town)} · ${ago(v.ts)}</span></div></div>`; }
    const f = st.firms[v.id]; return f && `<div class="mini" onclick="location.hash='/firma/${f.id}'"><div class="ic ${avClass(f)}">${initials(f.name)}</div><div><b>${esc(f.name)}</b><span>${esc(f.town)} · ${ago(v.ts)}</span></div></div>`;
  }).filter(Boolean);
  return items.join('') || '<div class="empty">Nic jeszcze nie oglądałeś.</div>';
}
function shopPanel() {
  const f = me(), mine = st.needs.filter(n => n.by === f.id);
  $('#view').innerHTML = `
    <div class="page-h"><div class="grow"><h1>Dzień dobry, ${esc(f.name)}</h1><p>Opisz, czego potrzebujesz. Agent AI znajdzie lokalnych wykonawców i dostawców.</p></div><a class="btn r" href="#/zapotrzebowanie/nowe">${I.plus}Dodaj zapotrzebowanie</a></div>
    <div class="dash">
      <div class="stack" style="gap:12px"><h2>Twoje zapotrzebowania</h2>${mine.length ? mine.map(needRow).join('') : `<div class="card"><div class="empty">Nie masz jeszcze zapotrzebowań.</div><a class="btn" href="#/zapotrzebowanie/nowe" style="margin-top:8px">Dodaj pierwsze</a></div>`}
        ${(() => { const sv = D.offers.filter(o => !o.group).map(o => ({ o, s: offerFit(f, o) })).filter(x => x.s >= 50).sort((a, b) => b.s - a.s).slice(0, 3); return sv.length ? `<h2 style="margin-top:8px">Zlecenia dla Twoich usług</h2>` + sv.map(x => offerCard(x.o, x.s, f, false)).join('') : ''; })()}</div>
      <div class="stack"><div class="card"><h2>Ostatnio oglądane</h2>${recentHtml()}</div>
        <div class="card"><h2>Lokalni dostawcy</h2>${['witabo', 'maliny', 'p3'].map(id => st.firms[id]).map(x => `<div class="mini" onclick="location.hash='/firma/${x.id}'"><div class="ic">${initials(x.name)}</div><div><b>${esc(x.name)}</b><span>${esc(x.town)} · ${km(f, x)} km · ${dec(x.rating)}★</span></div></div>`).join('')}</div></div>
    </div>`;
  bindOffers();
  pen = () => { st.sideOpen = true; save(); location.hash = '/zapotrzebowanie/nowe'; };
}
function needRow(n) {
  const m = n.match;
  return `<a class="offer" href="#/zapotrzebowanie/${n.id}" style="display:block"><div class="hd"><span class="fit ${m ? '' : 'g'}">${m ? m.score + '%' : '…'}</span><h3>${esc(n.title)}</h3><span class="tag ${n.status === 'zaakceptowany' ? '' : 'r'}">${n.status === 'zaakceptowany' ? 'kontrakt przyjęty' : m ? 'znaleziono połączenie' : 'analiza'}</span></div>
    <div class="meta"><span>${num(n.qtyN)} ${esc(n.unit)}</span><span>${esc(n.termTxt)}</span>${m ? `<span>${esc(m.proc.name)} + ${m.suppliers.length} dostawców · ${m.kmCycle} km</span>` : ''}</div></a>`;
}

/* =================================================================== */
/* GIEŁDA + OFERTA                                                      */
/* =================================================================== */
function market(q) {
  const f = me(); const state = { q: q.get('q') || '', cat: 'Wszystkie', dist: 50, mine: f.kind === 'przetwórnia', view: q.get('v') === 'oferty' ? 'oferty' : 'zlecenia' };
  $('#view').innerHTML = `
    <div class="page-h"><div class="grow"><h1>Giełda zleceń</h1><p>Zlecenia od zweryfikowanych firm z powiatu kraśnickiego i to, co firmy mogą zaoferować innym.</p></div><button class="btn" id="addOffer">${I.plus}Dodaj ofertę</button></div>
    <div class="seg" id="mview" style="margin-bottom:12px">${[['zlecenia', 'Zlecenia'], ['oferty', 'Oferty firm']].map(([k, l]) => `<button data-v="${k}" class="${state.view === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="filters">
      <div class="search" style="max-width:340px;height:42px">${I.search}<input id="mq" placeholder="Szukaj…" value="${esc(state.q)}"></div>
      <div class="seg" id="cats">${['Wszystkie', 'Spożywcza', 'Metalowa', 'Drzewna', 'Usługi'].map(c => `<button class="${c === state.cat ? 'on' : ''}">${c}</button>`).join('')}</div>
      <select class="sel" id="dist"><option value="10">do 10 km</option><option value="25">do 25 km</option><option value="50" selected>cały powiat</option></select>
      <label class="toggle"><input type="checkbox" id="mine" ${state.mine ? 'checked' : ''}>Tylko pasujące do moich maszyn</label>
    </div>
    <div class="dash"><div class="stack" style="gap:12px" id="list"></div>
      <div class="stack"><div class="card marketInfo" style="background:linear-gradient(135deg,#1f6b4a,#154a33);color:#fff"><b style="display:flex;gap:8px;align-items:center">${I.spark}Agent AI</b><p style="font-size:14px;opacity:.9;margin-top:6px">Sortuję zlecenia według dopasowania do Twoich maszyn, wolnych mocy, odległości i wiarygodności zleceniodawcy.</p></div>
      <div class="card"><h2>Ostatnio oglądane</h2>${recentHtml()}</div></div></div>`;
  const draw = () => {
    const list = D.offers.map(o => ({ o, s: offerFit(f, o) }))
      .filter(x => !state.q || (x.o.title + x.o.by + x.o.town).toLowerCase().includes(state.q.toLowerCase()))
      .filter(x => state.cat === 'Wszystkie' || x.o.cat === state.cat)
      .filter(x => km(f, x.o) <= state.dist)
      .filter(x => !state.mine || x.s >= 50)
      .sort((a, b) => b.s - a.s);
    $('#mine').parentElement.style.display = state.view === 'oferty' ? 'none' : '';
    if (state.view === 'oferty') {
      const ofs = OFR.all().filter(o => !state.q || (o.title + o.desc + (st.firms[o.by] || {}).name).toLowerCase().includes(state.q.toLowerCase()))
        .filter(o => state.cat === 'Wszystkie' || o.cat === state.cat)
        .filter(o => o.by === st.me || km(f, { lat: o.lat || (st.firms[o.by] || {}).lat, lon: o.lon || (st.firms[o.by] || {}).lon }) <= state.dist)
        .sort((a, b) => (b.by === st.me) - (a.by === st.me));
      $('#list').innerHTML = ofs.map(o => OFR.card(o, f)).join('') || '<div class="card empty">Brak ofert dla tych filtrów.</div>';
      OFR.bind(draw); return;
    }
    $('#list').innerHTML = list.map(x => offerCard(x.o, x.s, f, false)).join('') || '<div class="card empty">Brak zleceń dla tych filtrów.</div>';
    bindOffers();
  };
  $('#mq').oninput = e => { state.q = e.target.value; draw(); };
  $$('#cats button').forEach(b => b.onclick = () => { state.cat = b.textContent; $$('#cats button').forEach(x => x.classList.toggle('on', x === b)); draw(); });
  $('#dist').onchange = e => { state.dist = +e.target.value; draw(); };
  $('#mine').onchange = e => { state.mine = e.target.checked; draw(); };
  $$('#mview button').forEach(b => b.onclick = () => { state.view = b.dataset.v; $$('#mview button').forEach(x => x.classList.toggle('on', x === b)); draw(); });
  $('#addOffer').onclick = () => OFR.modal(() => { state.view = 'oferty'; $$('#mview button').forEach(x => x.classList.toggle('on', x.dataset.v === 'oferty')); draw(); });
  draw();
  pen = () => { const o = $('.offer:not(.open) .aibtn'); if (o) o.click(); };
}
function offerView(id) {
  const o = D.offers.find(x => x.id === id), f = me(); if (!o) return;
  recordView('offer', id);
  const s = offerFit(f, o), bid = st.bids[st.me + ':' + id] || (st.me === st.legacyBidOwner && st.bids[id]);
  $('#view').innerHTML = `
    <div class="crumbs"><a href="#/gielda">Giełda zleceń</a> / ${esc(o.cat)}</div>
    <div class="page-h"><div class="grow"><h1>${esc(o.title)} <span class="ex">przykład</span></h1><p>${esc(o.by)} · ${esc(o.town)} · ${km(f, o)} km od Ciebie</p></div><span class="fit ${fitClass(s)}" style="font-size:18px;padding:10px 14px">${s}% dopasowania</span></div>
    <div class="dash">
      <div class="stack">
        <div class="card pad0" style="overflow:hidden"><div class="row" style="padding:16px 18px 10px"><h2 class="grow">Trasa do zleceniodawcy</h2><span class="tag g" id="rInfo"><span class="spin" style="width:12px;height:12px"></span>wyznaczam trasę</span></div>
          <div id="omap" style="height:300px;margin:0 12px"></div>
          <div class="nums" style="padding:0 12px 4px" id="rNums"></div><div id="rCost" style="padding:10px 18px 16px"></div></div>
        <div class="card"><h2>Szczegóły</h2><table class="tbl" style="margin-top:8px">
          <tr><td>Termin</td><td>${esc(o.due)}</td></tr><tr><td>Budżet</td><td>${o.budget ? zl(o.budget) : 'do ustalenia'}</td></tr>
          <tr><td>Wymagane możliwości</td><td>${o.needs.map(c => CAPS[c] || c).join(', ') || '—'}</td></tr>
          <tr><td>Zleceniodawca</td><td>${esc(o.by)} ${o.clientRating ? `· ${dec(o.clientRating)}★ (${o.clientJobs} zleceń)` : ''}</td></tr></table></div>
        ${o.why ? `<div class="card"><h2 class="green" style="display:flex;gap:8px;align-items:center">${I.spark}Analiza AI: dlaczego to się opłaca</h2><ul class="why" style="margin-top:10px">${o.why.map(w => `<li>${esc(w.replace('{free_warzenie}', freeFor(f, ['warzenie'])))}</li>`).join('')}</ul>
          <div class="nums"><div style="background:#f6f8f7">Szac. marża<b>≈ ${zl(o.margin)}</b></div><div style="background:#f6f8f7">Czas pracy<b>${o.days} dni</b></div><div style="background:#f6f8f7">Ryzyko<b class="green">niskie</b></div></div></div>`
          : `<div class="card"><h2>Analiza AI</h2><p class="ink2" style="margin-top:6px">${s < 50 ? 'Nie masz maszyn do tego zlecenia. Możesz je przekazać firmie z sieci, która je ma.' : 'Zlecenie grupowe: im więcej firm, tym niższa cena dla każdej.'}</p></div>`}
      </div>
      <div class="stack"><div class="card">${bid ? `<div class="status">${I.check} Oferta wysłana: ${zl(bid.price)}, ${esc(bid.date)}</div>` : `<h2>Złóż ofertę</h2>
        <form id="bid" class="stack" style="gap:10px;margin-top:10px"><div class="f"><label>Twoja cena (zł)</label><input class="in" id="bp" inputmode="decimal" value="${o.budget ? Math.round(o.budget * 0.96) : ''}"></div>
        <div class="f"><label>Termin realizacji</label><input class="in" id="bd" value="${esc(o.due)}"></div><div class="f"><label>Wiadomość</label><textarea class="in" id="bm" placeholder="Krótko o tym, jak wykonasz zlecenie"></textarea></div>
        <button class="btn" data-primary>Wyślij ofertę</button></form>`}</div></div>
    </div>`;
  /* podgląd trasy: moja firma -> zleceniodawca (OSRM po drogach) */
  const leg = { a: f, b: o, color: '#1f6b4a', onRoute: r => {
    const days = Math.max(1, Math.min(o.days || 1, 20)), trips = o.days > 20 ? 20 : days;
    $('#rInfo').className = 'tag'; $('#rInfo').textContent = `${dec(r.km)} km · ${Math.round(r.min)} min jazdy`;
    /* koszty logistyczne: kursy tam i z powrotem, paliwo, kierowca */
    const nTrips = o.trips || 2, truck = o.vehicle === 'ciężarówka';
    const kmAll = r.km * 2 * nTrips, hAll = r.min * 2 * nTrips / 60;
    const fuel = kmAll * (truck ? 1.65 : 0.85), driver = hAll * 45, wear = kmAll * (truck ? 0.45 : 0.25);
    const total = fuel + driver + wear, share = o.budget ? total / o.budget * 100 : 0;
    $('#rNums').innerHTML = `<div style="background:#f6f8f7">Dystans po drogach<b>${dec(r.km)} km</b></div><div style="background:#f6f8f7">Czas jazdy<b>${Math.round(r.min)} min</b></div><div style="background:#f6f8f7">Koszty logistyczne razem<b>≈ ${zl(total)}</b></div>`;
    $('#rCost').innerHTML = `<h3 style="margin-bottom:6px">Koszty logistyczne</h3><table class="tbl">
      <tr><td>Kursy (${truck ? 'ciężarówka' : 'samochód dostawczy'}, tam i z powrotem)</td><td>${nTrips} × ${dec(r.km * 2)} km = ${num(kmAll)} km</td></tr>
      <tr><td>Paliwo (${truck ? '1,65' : '0,85'} zł/km)</td><td>${zl(fuel)}</td></tr>
      <tr><td>Kierowca (${dec(hAll)} h × 45 zł)</td><td>${zl(driver)}</td></tr>
      <tr><td>Zużycie pojazdu</td><td>${zl(wear)}</td></tr>
      <tr class="tot"><td>Razem${o.budget ? ` · ${dec(share)}% budżetu zlecenia` : ''}</td><td>${zl(total)}</td></tr></table>
      <div class="sm ink2" style="margin-top:8px">${I.spark} ${share > 10 ? 'Koszt dojazdu jest wysoki. Połącz kursy z innym zleceniem na tej trasie albo poproś o odbiór własny.' : 'Koszt dojazdu jest niski w stosunku do wartości zlecenia. Opłaca się.'}</div>`; } };
  routeMap($('#omap'), [leg], [{ p: f, color: '#1f6b4a', label: '<b>' + esc(f.name) + '</b> (Ty)', dir: 'left' }, { p: o, color: '#b3264a', label: esc(o.by) }]);
  setTimeout(async () => { const r = await routeGeo(f, o); if (!r) { $('#rInfo').className = 'tag a'; $('#rInfo').textContent = 'brak internetu: odległość szacunkowa ' + km(f, o) + ' km'; } }, 50);
  const form = $('#bid');
  if (form) {
    form.insertAdjacentHTML('afterbegin', `<button type="button" class="btn o" id="bidFill">${I.spark}Wypełnij</button>`);
    $('#bidFill').onclick = () => {
      $('#bp').value ||= o.budget ? Math.round(o.budget * 0.96) : '';
      $('#bd').value ||= o.due || '';
      $('#bm').value ||= 'Możemy wykonać zlecenie „' + o.title + '”. Proponujemy uzgodnienie szczegółów dostawy.';
    };
    form.onsubmit = e => { e.preventDefault(); st.bids[st.me + ':' + id] = { price: +$('#bp').value.replace(/\s/g, '') || 0, date: $('#bd').value }; save(); window.MOB?.sent('Oferta wysłana') || toast('Oferta wysłana', o.by + ' dostał Twoją ofertę.'); offerView(id); };
    pen = async () => { if (!$('#bm').value) await typeInto('#bm', 'Mamy wolny kocioł w styczniu, odbiór z naszego zakładu. Robiliśmy już nadzienia dla piekarni.', 14); else form.requestSubmit(); };
  }
}

/* =================================================================== */
/* ZAPOTRZEBOWANIE: formularz, dopasowanie, łańcuch                     */
/* =================================================================== */
function needsList() {
  const mine = st.needs.filter(n => n.by === st.me);
  $('#view').innerHTML = `<div class="page-h"><div class="grow"><h1>Moje zapotrzebowania</h1><p>Szukamy wykonawców i dostawców w powiecie.</p></div><a class="btn r" href="#/zapotrzebowanie/nowe">${I.plus}Dodaj zapotrzebowanie</a></div>
    <div class="stack" style="gap:12px;max-width:900px">${mine.map(needRow).join('') || '<div class="card empty">Nie masz jeszcze zapotrzebowań. Opisz, czego potrzebujesz, a znajdziemy lokalnych wykonawców.</div>'}</div>`;
  pen = () => location.hash = '/zapotrzebowanie/nowe';
}
function needNew(query) {
  st.sideOpen = true; save(); $('#moreGrp') && ($('#moreGrp').classList.add('open'), $('#moreSub').classList.add('open'));
  $('#view').innerHTML = `
    <div class="crumbs"><a href="#/zapotrzebowania">Moje zapotrzebowania</a> / nowe</div>
    <div class="page-h"><div class="grow"><h1>Dodaj zapotrzebowanie</h1><p>Opisz zwykłymi słowami, czego potrzebujesz. Dobierzemy wykonawców i łańcuch dostaw.</p></div><button type="button" class="btn" id="needFill">${I.spark}Wypełnij${tourMode ? " · dżem malinowy" : ""}</button></div>
    <div class="need-grid">
      <form class="card stack" id="needF" style="gap:14px">
        <div class="f"><label>Tytuł</label><input class="in" id="nt" required placeholder="np. Stały kontrakt na dżem malinowy"></div>
        <div class="f"><label>Opis</label><textarea class="in" id="nd" placeholder="Co dokładnie, w jakiej formie, dla kogo"></textarea></div>
        <div class="grid2">
          <div class="f"><label>Ilość</label><div class="row" style="gap:8px"><input class="in" id="nq" inputmode="numeric" placeholder="np. 10 000"><select class="sel" id="nu" style="height:46px"><option>szt.</option><option>kg</option><option>t</option><option>l</option><option>m³</option><option>m²</option></select></div></div>
          <div class="f"><label>Kosztorys: cena za jednostkę (zł)</label><input class="in" id="nb" inputmode="decimal" placeholder="np. 8,50"><span class="hint" id="nbT"></span></div>
          <div class="f"><label>Przyjmowanie ofert do</label><input class="in" type="date" id="nOff"></div>
          <div class="f"><label>Start dostaw</label><input class="in" type="date" id="n1"></div>
          <div class="f"><label>Czas trwania kontraktu</label><div class="row" style="gap:8px"><input class="in" id="nDur" inputmode="numeric" value="5" style="max-width:110px"><span class="ink2">mies.</span><input type="hidden" id="n2"></div><span class="hint" id="nDurT"></span></div>
          <div class="f"><label>Częstotliwość dostaw</label><select class="sel" id="nFr" style="height:46px"><option value="4.33">co tydzień</option><option value="2.17">co 2 tygodnie</option><option value="1" selected>co miesiąc</option><option value="0">jednorazowo</option></select><span class="hint" id="nFrT"></span></div>
        </div>
        <div class="grid2"><div class="f"><label>Logistyka</label><input class="in" id="nl" placeholder="np. dostawa do sklepu co miesiąc"></div>
        <div class="f"><label>Dodatkowe informacje</label><input class="in" id="na" placeholder="np. surowiec z powiatu, bez konserwantów"></div></div>
        <div class="f"><label>Samoocena: jak elastyczny jest termin? <b id="nfV">3 / 5</b></label><input type="range" id="nf" min="1" max="5" value="3"></div>
        <div class="row" style="justify-content:flex-end"><button class="btn r lg" data-primary>Wyślij do systemu</button></div>
      </form>
      <div class="stack">
        <div class="card"><h2>Wolne moce w powiecie</h2>${Object.values(st.firms).filter(f => f.id !== st.me && (f.machines || []).length).map(f => ({ f, fr: Math.round(f.machines.reduce((s, m) => s + (+m.free || 0), 0) / f.machines.length) })).sort((a, b) => b.fr - a.fr).slice(0, 5).map(x => `<a class="mini" href="#/firma/${x.f.id}"><div class="ic">${x.fr}%</div><div><b>${esc(x.f.name)}</b><span>${esc(x.f.town)} · ${km(x.f, me()) ? dec(km(x.f, me())) + ' km' : 'u Ciebie'}</span></div></a>`).join('')}</div>
        <div class="card"><h2>Surowiec dostępny teraz</h2>${Object.values(st.firms).filter(f => (f.stock || []).length).flatMap(f => f.stock.map(s => ({ f, s }))).map(x => `<a class="mini" href="#/firma/${x.f.id}"><div class="ic" style="font-size:12px">${dec(x.s.t)}<br>${x.s.product.startsWith('drewno') ? 'm³' : 't'}</div><div><b>${esc(x.s.product)}${x.s.unsold ? ' <span class="tag a" style="font-size:11px">bez odbiorcy</span>' : ''}</b><span>${esc(x.f.town)} · ${dec(x.s.price, x.s.price < 50 ? 2 : 0)} zł/${x.s.product.startsWith('drewno') ? 'm³' : 'kg'}</span></div></a>`).join('')}</div>
      </div>
    </div>`;
  const upd = () => {
    const q = parseNum($('#nq').value), b = parseNum($('#nb').value), dur = Math.max(1, Math.round(parseNum($('#nDur').value) || 1)), fr = +$('#nFr').value;
    $('#nbT').textContent = q && b ? 'Razem ok. ' + zl(q * b) : '';
    if ($('#n1').value) { const s = new Date($('#n1').value), e = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + dur, 0)); $('#n2').value = e.toISOString().slice(0, 10); $('#nDurT').textContent = 'do ' + e.toLocaleDateString('pl-PL'); } else $('#nDurT').textContent = '';
    const cnt = fr ? Math.max(1, Math.round(dur * fr)) : 1;
    $('#nFrT').textContent = q ? `${cnt} ${cnt === 1 ? 'dostawa' : cnt < 5 ? 'dostawy' : 'dostaw'} po ok. ${num(q / cnt)} ${$('#nu').value}` : '';
  };
  ['#nq', '#nb', '#nDur', '#n1'].forEach(s => $(s).oninput = upd); $('#nFr').onchange = upd; $('#nu').onchange = upd; $('#n1').onchange = upd;
  $('#nf').oninput = e => $('#nfV').textContent = e.target.value + ' / 5';
  $('#needF').onsubmit = e => {
    e.preventDefault();
    const n = { id: uid(), by: st.me, ts: Date.now(), title: $('#nt').value.trim(), desc: $('#nd').value.trim(), qty: $('#nq').value, unit: $('#nu').value, budget: $('#nb').value,
      from: $('#n1').value, to: $('#n2').value, offersBy: $('#nOff').value, dur: +$('#nDur').value || 0, freq: $('#nFr').selectedOptions[0].textContent, freqN: +$('#nFr').value, logistics: $('#nl').value, ai: $('#na').value, flex: +$('#nf').value, status: 'nowy' };
    if (!n.title) return;
    n.qtyN = parseNum(n.qty) || 0; n.termTxt = termTxt(n);
    st.needs.unshift(n);
    if (tourMode && me().temp) window.PREZ?.syncOrder(n, 'buyer');
    save(); location.hash = '/zapotrzebowanie/' + n.id + '?run=1';
  };
  const example = /tartak|stolarnia/.test(me().kind || '') ? D.demo.needWood : D.demo.need;
  function fillExample() {
    if (penBusy) return;
    for (const [field,key] of Object.entries({nt:'title',nd:'desc',nq:'qty',nu:'unit',nb:'budget',nOff:'offersBy',n1:'from',nDur:'dur',nFr:'freq',nl:'logistics',na:'ai',nf:'flex'})) {
      $('#' + field).value = example[key];
    }
    upd(); $('#nfV').textContent = example.flex + ' / 5';
    if (tourMode) window.PREZ?.readyToSend();
  }
  $('#needFill').onclick = fillExample;
  if (tourMode && query?.get('demo') === 'dzem') fillExample();
  pen = async () => {
    if ($('#nt').value) { $('#needF').requestSubmit(); return; }
    const d = example;
    $('#nu').value = d.unit;
    await typeInto('#nt', d.title); await typeInto('#nd', d.desc, 9); await typeInto('#nq', d.qty, 60);
    await typeInto('#nb', d.budget, 80); $('#nOff').value = d.offersBy; $('#n1').value = d.from; await sleep(150); $('#nDur').value = ''; await typeInto('#nDur', String(d.dur), 120);
    $('#nFr').value = d.freq; upd(); await sleep(250);
    await typeInto('#nl', d.logistics, 14); await typeInto('#na', d.ai, 12);
    $('#nf').value = d.flex; $('#nfV').textContent = d.flex + ' / 5';
  };
}
function parseNum(s) { return parseFloat(String(s || '').replace(/\s/g, '').replace(',', '.')) || 0; }
function months(n) { if (n.dur) return n.dur; if (!n.from || !n.to) return 5; const a = new Date(n.from), b = new Date(n.to); return Math.max(1, (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1); }
const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
function termTxt(n) { return termTxt0(n) + (n.freq ? ', ' + n.freq : ''); }
function termTxt0(n) { if (!n.from || !n.to) return 'termin do ustalenia'; const a = new Date(n.from), b = new Date(n.to); return `${MONTHS[a.getMonth()]} – ${MONTHS[b.getMonth()]} ${b.getFullYear()}`; }

/* silnik dopasowania */
function computeMatch(n) {
  const text = (n.title + ' ' + n.desc + ' ' + n.ai).toLowerCase();
  const buyer = st.firms[n.by], qty = n.qtyN || 0, mths = months(n);
  const req = [], raw = [];
  const wood = /drewn|kłod|klod|dłużyc|dluzyc|tarcic|sosn/.test(text), kind = wood ? 'drewno' : 'dzem', PR = D.profiles[kind];
  if (wood) { req.push('scinka', 'zrywka', 'wywoz-drewna'); raw.push({ product: 'drewno sosnowe', per: 1, unit: 'm³', mult: 1 }); }
  if (/dżem|dzem|konfitur|powidł/.test(text)) req.push('warzenie', 'rozlew-sloiki', 'pasteryzacja');
  if (/sok|przecier/.test(text)) req.push('warzenie');
  const fruit = (product, kgPer) => raw.push({ product, per: kgPer / 1000, unit: 't', mult: 1000 });
  if (!wood && /malin/.test(text)) fruit('maliny', 0.18);
  if (!wood && /truskaw/.test(text)) fruit('truskawki', 0.18);
  if (!wood && /kwaśn|kwasn|bez kwasku|porzecz/.test(text)) { fruit('porzeczka', 0.04); req.push('przecieranie'); }
  if (!wood && !req.length && !raw.length) return null; /* brak znanego łańcucha: agent szuka dalej */
  const firms = Object.values(st.firms);
  const procs = firms.filter(f => f.kind === (wood ? 'usługi leśne' : 'przetwórnia') && f.registered !== false && f.id !== n.by).map(f => {
    const caps = capsOf(f), missing = [...new Set(req)].filter(c => !caps.has(c)), free = freeFor(f, req), d = km(f, buyer);
    const score = Math.round(70 + free * 0.5 - missing.length * 6 - d * 0.3 + (f.rating || 4) * 2);
    return { f, missing, free, d, score: Math.max(20, Math.min(97, score)) };
  }).sort((a, b) => b.score - a.score);
  const best = (tourMode && kind==='dzem' && procs.find(p=>p.f.id==='witabo')) || procs[0]; if (!best) return null;
  const P = best.f;
  const suppliers = [];
  raw.forEach(r => {
    let needT = qty * r.per;
    const cands = firms.filter(f => (f.stock || []).some(s => s.product === r.product)).map(f => ({ f, s: f.stock.find(s => s.product === r.product), d: km(f, P) })).sort((a, b) => a.d - b.d);
    for (const c of cands) { if (needT <= 0.0001) break; const t = Math.min(needT, c.s.t); suppliers.push({ id: c.f.id, name: c.f.name, town: c.f.town, product: r.product, t: Math.round(t * 100) / 100, u: r.unit, mult: r.mult, price: c.s.price, d: c.d, unsold: c.s.unsold }); needT -= t; }
  });
  const mach = best.missing.map(c => D.machineCatalog[c]).filter(Boolean);
  const kmCycle = suppliers.reduce((a, s) => a + s.d, 0) + best.d;
  const allLocal = [buyer, P, ...suppliers.map(s => st.firms[s.id])].every(f => POWIAT.includes(f.town));
  /* kosztorys (wartości szacunkowe) */
  const budget = parseNum(n.budget) || PR.defaultBudget, price = Math.round((budget - 0.1) * 100) / 100;
  const cost = [];
  suppliers.forEach(s => cost.push([`${s.product[0].toUpperCase() + s.product.slice(1)} ${dec(s.t)} ${s.u} (${s.town})`, s.t * s.mult * s.price]));
  if (req.includes('rozlew-sloiki')) { cost.push(['Cukier, pektyna', qty * 0.28]); cost.push(['Słoiki, wieczka, etykiety', qty * 1.45]); }
  cost.push([PR.labour[0], qty * PR.labour[1]]);
  const transport = Math.round(mths * kmCycle * PR.transportRate); cost.push([`Transport (${mths} × ${kmCycle} km)`, transport]);
  mach.forEach(m => cost.push([`Rata za maszynę (${mths} mies.)`, m.lease * mths]));
  const revenue = qty * price, costSum = cost.reduce((a, c) => a + c[1], 0), profit = revenue - costSum;
  const unsoldOf = f => (f.stock || []).filter(s => s.unsold && raw.some(r => r.product === s.product));
  const unsoldT = firms.flatMap(unsoldOf).reduce((a, s) => a + s.t, 0);
  const unsoldFarms = firms.filter(f => unsoldOf(f).length).length, unsoldMult = (raw.find(r => firms.some(f => unsoldOf(f).some(s => s.product === r.product))) || { mult: 1 }).mult;
  const unsoldU = wood ? 'm³' : 't';
  const hurt = PR.altPrice, km0 = PR.km0;
  const aiScore = Math.max(30, Math.min(95, Math.round(50 + (profit / revenue) * 80 + (allLocal ? 10 : 0) - mach.length * 3 + best.free * 0.15)));
  return {
    kind, unsoldU, unsoldValue: unsoldT * unsoldMult * PR.unsoldPrice, score: best.score, proc: { id: P.id, name: P.name, town: P.town, d: best.d, free: best.free, rating: P.rating }, alt: procs.filter(p=>p!==best).map(p => ({ name: p.f.name, town: p.f.town, score: p.score, missing: p.missing.length, free: p.free })),
    req: [...new Set(req)], missing: best.missing, machines: mach, suppliers, kmCycle, allLocal, months: mths, price, revenue, cost, profit, transport,
    transportAlt: Math.round(mths * km0 * (wood ? 8 : 3.4)), km0, unsoldT, unsoldFarms, shopSaving: Math.max(0, qty * (hurt - price)), co2: Math.max(0, (km0 - kmCycle) * mths * 0.9 / 1000), aiScore
  };
}
function needView(id, q) {
  const n = st.needs.find(x => x.id === id); if (!n) { location.hash = '/zapotrzebowania'; return; }
  const run = q.get('run') && !n.match;
  $('#view').innerHTML = `
    <div class="crumbs"><a href="#/zapotrzebowania">Moje zapotrzebowania</a> / ${esc(n.title)}</div>
    <div class="page-h"><div class="grow"><h1>${esc(n.title)}</h1><p>${num(n.qtyN)} ${esc(n.unit)} · ${esc(n.termTxt)} · ${esc(n.logistics || '')}</p></div><span class="tag ${n.match ? '' : 'a'}" id="stTag">${n.match ? 'znaleziono połączenie' : 'analiza…'}</span></div>
    <div id="mBody"></div>`;
  if (run) runScan(n); else if (n.match) drawMatch(n); else { n.match = computeMatch(n); save(); drawMatch(n); }
}
async function runScan(n) {
  await loadRoads();
  const m = computeMatch(n);
  const sup = m ? m.suppliers.length : 0, PR = D.profiles[(m && m.kind) || 'dzem'];
  const steps = [
    ['Szukam wykonawców z odpowiednimi maszynami', m ? `${m.alt.length + 1} ${PR.procPlural}` : 'brak'],
    ['Sprawdzam wolne moce', m ? `${m.proc.name}: ${m.proc.free}% wolne` : ''],
    [PR.supScan, `${sup} ${m && m.kind === 'drewno' ? 'lasy' : `gospodarstw${sup === 1 ? 'o' : sup < 5 && sup > 1 ? 'a' : ''}`}`],
    ['Liczę trasy po drogach (OpenStreetMap)', m ? `najkrótsza: ${m.kmCycle} km` : ''],
    ['Sprawdzam, czego brakuje do wykonania', m && m.missing.length ? `brakuje ${m.missing.length} maszyny` : 'nic']
  ];
  $('#mBody').innerHTML = `<div class="card" style="max-width:640px"><h2>Agent AI analizuje zapotrzebowanie</h2><div class="scan" style="margin-top:12px">${steps.map(s => `<div class="st"><span class="s mut">○</span>${s[0]}<b></b></div>`).join('')}</div></div>`;
  const els = $$('#mBody .st');
  for (let i = 0; i < steps.length; i++) {
    els[i].classList.add('on'); els[i].querySelector('.s').innerHTML = '<span class="spin"></span>'; await sleep(700);
    const warn = i === 4 && m && m.missing.length;
    if (warn) els[i].classList.add('warn');
    els[i].querySelector('.s').textContent = warn ? '!' : '✓'; els[i].querySelector('.s').classList.remove('mut'); els[i].querySelector('.s').style.color = warn ? '' : 'var(--green)';
    els[i].querySelector('b').textContent = steps[i][1];
  }
  await sleep(500);
  n.match = m; save();
  if (location.hash.includes(n.id)) history.replaceState(null, '', '#/zapotrzebowanie/' + n.id);
  if (m) {
    const qs = new URLSearchParams({ n: n.id, f: m.proc.id, t: n.title, q: num(n.qtyN) + ' ' + n.unit, km: m.kmCycle, s: m.score, sup: m.suppliers.length, miss: m.machines[0] ? m.machines[0].name : '' });
    notify(n.by, 'Znaleźliśmy połączenie!', `${n.title}: ${m.proc.name} i ${m.suppliers.length} dostawców z powiatu. Dopasowanie ${m.score}%.`, '/zapotrzebowanie/' + n.id, '#/m/dopasowanie?' + qs);
    if (n.by === st.me && !tourMode) window.MOB?.sent('Znaleziono wykonawcę');
    notify(m.proc.id, 'Możliwy kontrakt dla Ciebie', `${st.firms[n.by].name}: ${n.title}. Przygotowano kosztorys.`, '/kontrakt/' + n.id);
  }
  drawMatch(n);
}
function drawMatch(n) {
  const m = n.match; const tag = $('#stTag');
  if (!m) { $('#mBody').innerHTML = '<div class="card empty">Nie znaleźliśmy wykonawcy w powiecie. Powiadomimy Cię, gdy się pojawi.</div>'; return; }
  if (tag) { tag.className = 'tag'; tag.textContent = n.status === 'zaakceptowany' ? 'kontrakt przyjęty' : 'znaleziono połączenie'; }
  const buyer = st.firms[n.by], P = st.firms[m.proc.id], PR = D.profiles[m.kind || 'dzem'];
  const byProd = {}; m.suppliers.forEach(s => (byProd[s.product] = byProd[s.product] || []).push(s));
  const supTxt = Object.entries(byProd).map(([p, ss]) => `<div class="nd f" onclick="location.hash='/firma/${ss[0].id}'"><b>${ss.length > 1 ? ss.length + ' ' + PR.supMany : esc(ss[0].name)}</b><span>${esc(p)} ${dec(ss.reduce((a, s) => a + s.t, 0))} ${ss[0].u || 't'} · ${esc([...new Set(ss.map(s => s.town))].join(', '))}</span></div>`).join('<div style="height:6px"></div>');
  $('#mBody').innerHTML = `
    ${analysisChoices(n, 'zapotrzebowanie')}
    ${tourMode ? `<div class="card" style="margin-bottom:14px"><h2>A · Zielony Gaj · ${zl(m.shopSaving)} oszczędności w symulacji</h2>
      ${num(n.qtyN)} szt. × ${dec(m.price,2)} zł od ${esc(P.name)} zamiast ${dec(PR.altPrice,2)} zł z hurtowni. Łącznie ${zl(m.revenue)} zamiast ${zl(n.qtyN*PR.altPrice)}.</div>` : ''}
    <div class="match">
      <div class="stack">
        <div class="card pad0" style="overflow:hidden"><div style="padding:16px 18px 10px" class="row"><h2 class="grow">Dopasowany łańcuch dostaw</h2><span class="tag">${m.allLocal ? 'wszystko w powiecie' : 'część spoza powiatu'}</span></div>
          <div class="map" style="margin:0 12px 12px"><div id="lmap" style="height:430px"></div><div class="leg" style="z-index:500"><span><i style="background:#2e8b5f"></i>surowiec</span><span><i style="background:var(--rasp)"></i>dostawa do Ciebie</span></div></div>
          <div id="legs" style="padding:0 18px 14px" class="sm ink2"></div></div>
        <div class="card"><div class="chain"><div style="flex:1;display:flex;flex-direction:column">${supTxt}</div>
          <div class="ar">${Math.round(m.suppliers.reduce((a, s) => a + s.d, 0) / Math.max(1, m.suppliers.length))} km<i></i>śr.</div>
          <div class="nd w" onclick="location.hash='/firma/${P.id}'"><b>${esc(P.name)}</b><span>${esc(P.town)} · ${dec(P.rating)}★<br>wolne moce ${m.proc.free}%</span></div>
          <div class="ar">${m.proc.d} km<i></i></div>
          <div class="nd s"><b>${esc(buyer.name)}</b><span>${esc(buyer.town)}<br>${num(n.qtyN)} ${esc(n.unit)}</span></div></div></div>
      </div>
      <div class="stack">
        <div class="card"><span class="tag">Dopasowanie ${m.score}%</span><div class="big" style="margin-top:8px">${m.suppliers.length + 2} ogniwa, ${m.allLocal ? '100%' : 'część'}</div><div class="sm ink2">wartości kontraktu zostaje w powiecie kraśnickim</div>
          <div class="cmp" style="margin-top:12px"><div class="ln"><span>Lokalnie</span><i style="width:${Math.max(6, m.kmCycle / m.km0 * 220)}px;background:var(--green)"></i>${m.kmCycle} km / dostawa</div>
            <div class="ln"><span>${PR.altLabel}</span><i style="width:220px;background:#cbd4cf"></i>≈ ${m.km0} km</div></div>
          <div class="sm ink2" style="margin-top:6px">Najtańsza dostawa: ok. <b>${zl(m.transport / m.months)}</b> za cykl zamiast ok. ${zl(m.transportAlt / m.months)}.</div></div>
        ${m.machines.length ? `<div class="missbox"><b class="rasp">Kontrakt jest możliwy, ale brakuje jednej maszyny</b><p>${esc(P.name)} musi dokupić: <b>${esc(m.machines[0].name)}</b>. ${PR.missWhy} Wysłaliśmy firmie kosztorys i ocenę ryzyka.</p></div>` : ''}
        <div class="card"><h2>${PR.procAlt}</h2>${m.alt.map(a => `<div class="mini" style="cursor:default"><div class="ic">${a.score}%</div><div><b>${esc(a.name)}</b><span>${esc(a.town)} · wolne moce ${a.free}% · brakuje ${a.missing} możliwości</span></div></div>`).join('') || '<div class="empty">Brak innych.</div>'}</div>
        <div class="row"><a class="btn" href="#/firma/${P.id}">Profil ${esc(P.name)}</a><button class="btn o" id="meet">Umów spotkanie</button></div>
      </div>
    </div>`;
  $('#meet').onclick = () => meeting(P);
  /* rzeczywista mapa i trasy */
  const legRows = [];
  const legs = m.suppliers.map(s => ({ a: st.firms[s.id], b: P, color: '#2e8b5f', name: `${s.town} → ${P.name}`, what: `${s.product} ${dec(s.t)} ${s.u || 't'}` }));
  legs.push({ a: P, b: buyer, color: '#b3264a', name: `${P.name} → ${buyer.name}`, what: n.freqN === 0 ? `${num(n.qtyN)} ${n.unit} jednorazowo` : `${num(n.qtyN / Math.max(1, Math.round(m.months * (n.freqN || 1))))} ${n.unit} ${n.freq || 'co miesiąc'}` });
  const drawLegs = () => { const box = $('#legs'); if (box) box.innerHTML = '<div style="font-weight:700;color:var(--ink);margin-bottom:4px">Trasy po drogach</div>' + legs.map((l, i) => `<div class="row" style="gap:10px;padding:4px 0;border-bottom:1px solid var(--line2)"><i style="width:14px;height:4px;border-radius:2px;background:${l.color};display:inline-block"></i><span class="grow">${esc(l.name)} <span class="mut">· ${esc(l.what)}</span></span><b style="color:var(--ink)">${legRows[i] ? dec(legRows[i].km) + ' km · ' + Math.round(legRows[i].min) + ' min' : '<span class="spin" style="width:12px;height:12px"></span>'}</b></div>`).join(''); };
  legs.forEach((l, i) => l.onRoute = r => { legRows[i] = r; drawLegs(); });
  drawLegs();
  const marks = [
    ...m.suppliers.map(s => ({ p: st.firms[s.id], color: '#2e8b5f', label: `${esc(s.town)} · ${esc(s.product)}`, dir: 'top' })),
    { p: P, color: '#1f6b4a', r: 11, label: `<b>${esc(P.name)}</b>`, ring: m.machines.length ? '#b3264a' : null },
    { p: buyer, color: '#b3264a', label: esc(buyer.name), dir: 'bottom' }];
  routeMap($('#lmap'), legs, marks);
  pen = () => { switchTo(P.id); };
}
function proj(lat, lon) { const x = (lon - 21.78) / (22.46 - 21.78) * 640, y = (51.06 - lat) / (51.06 - 50.80) * 400; return [Math.round(x), Math.round(y)]; }
function mapSvg(m, buyer, P) {
  const pts = m.suppliers.map(s => st.firms[s.id]);
  const [px, py] = proj(P.lat, P.lon), [bx, by] = proj(buyer.lat, buyer.lon);
  const curve = (a, b, bend) => { const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 - bend; return `M${a[0]} ${a[1]} Q${mx} ${my} ${b[0]} ${b[1]}`; };
  return `<svg viewBox="0 0 640 400">
    <rect x="18" y="14" width="604" height="372" rx="40" fill="#e9f1ec" stroke="#d3e3da" stroke-dasharray="6 6"/>
    <text x="40" y="44" class="lbl" style="fill:#8aa597;font-size:13px">powiat kraśnicki</text>
    <path d="M30 330 C 120 300, 160 360, 260 340 S 420 300, 520 360" fill="none" stroke="#cfe0ef" stroke-width="10" stroke-linecap="round"/>
    ${TOWNS.map(([t, la, lo]) => { const [x, y] = proj(la, lo); const used = t === 'Kraśnik' || pts.some(f => f.town === t); return `<circle cx="${x}" cy="${y}" r="4" class="town"/>${used ? '' : `<text x="${x + 8}" y="${y - 6}" class="lbl" style="fill:#9aaba3">${t}</text>`}`; }).join('')}
    ${pts.map((f, i) => { const a = proj(f.lat, f.lon); return `<path d="${curve(a, [px, py], 30)}" fill="none" stroke="#2e8b5f" stroke-width="3" class="draw" style="animation-delay:${i * .25}s"/>`; }).join('')}
    <path d="${curve([px, py], [bx, by], -24)}" fill="none" stroke="var(--rasp)" stroke-width="3.5" class="draw" style="animation-delay:${pts.length * .25}s"/>
    ${pts.map(f => { const [x, y] = proj(f.lat, f.lon); return `<circle cx="${x}" cy="${y}" r="9" fill="#fff" stroke="#2e8b5f" stroke-width="3"/><text x="${x + 12}" y="${y + 18}" class="lbl" style="fill:var(--ink)">${esc(f.town)}</text>`; }).join('')}
    ${m.machines.length ? `<circle cx="${px}" cy="${py}" r="22" fill="none" stroke="var(--rasp)" stroke-width="2.5" stroke-dasharray="5 4"/>` : ''}
    <circle cx="${px}" cy="${py}" r="12" fill="var(--green)"/><text x="${px + 26}" y="${py - 10}" class="lbl" style="fill:var(--ink);font-size:14px;font-weight:800">${esc(P.name)}</text>
    <circle cx="${bx}" cy="${by}" r="9" fill="var(--rasp)"/><text x="${bx - 12}" y="${by + 26}" text-anchor="end" class="lbl" style="fill:var(--rasp);font-weight:800">${esc(buyer.name)}</text>
  </svg>`;
}
function meeting(f) {
  const days = []; const d = new Date(); for (let i = 1; days.length < 6; i++) { const x = new Date(d.getTime() + i * 864e5); if (x.getDay() % 6) days.push(x); }
  modal(`<h2>Umów spotkanie: ${esc(f.name)}</h2><p class="sm ink2" style="margin-top:4px">Wybierz termin. Firma dostanie zaproszenie w aplikacji.</p>
    <div class="slots">${days.map((x, i) => `<button data-i="${i}">${x.toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric', month: 'numeric' })}<br><span class="mut">${i % 2 ? '13:00' : '10:00'}</span></button>`).join('')}</div>
    <div class="f"><label>Miejsce</label><select class="sel" id="mp"><option>U nas</option><option>W ${esc(f.name)}</option><option>KCPiI, Kraśnik</option><option>Wideorozmowa</option></select></div>
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn o" data-close>Anuluj</button><button class="btn" id="mOk" disabled>Wyślij zaproszenie</button></div>`, box => {
    let sel = null;
    $$('.slots button', box).forEach(b => b.onclick = () => { sel = b; $$('.slots button', box).forEach(x => x.classList.toggle('on', x === b)); $('#mOk').disabled = false; });
    $('#mOk').onclick = () => { const when = sel.textContent.replace(/(\d{2}:\d{2})/, ' $1'); notify(f.id, 'Zaproszenie na spotkanie', `${me().name}: ${when}, ${$('#mp').value}.`, '/panel'); closeModal(); toast('Zaproszenie wysłane', `${f.name} dostał zaproszenie: ${when}.`); };
  });
}

/* =================================================================== */
/* KONTRAKT (widok przetwórni)                                          */
/* =================================================================== */
function contract(id) {
  const n = st.needs.find(x => x.id === id); if (!n || !n.match) { location.hash = '/panel'; return; }
  const m = n.match, buyer = st.firms[n.by], P = st.firms[m.proc.id], mach = m.machines[0], PR = D.profiles[m.kind || 'dzem'];
  const extra = mach ? mach.extraMarginYear : 0;
  const start = n.from ? new Date(n.from) : new Date(2027, 1, 1);
  const tl = []; if (mach) tl.push(`<div class="mm"><i>maszyna</i>${MONTHS[(start.getMonth() + 11) % 12]}</div>`);
  for (let i = 0; i < Math.min(m.months, 8); i++) tl.push(`<div><i>${num(n.qtyN / m.months)}</i>${MONTHS[(start.getMonth() + i) % 12]}</div>`);
  const risks = [];
  if (m.kind === 'drewno') risks.push(['a', 'średnie', PR.risk[0], PR.risk[1]]);
  if (m.suppliers.some(s => s.product === 'maliny')) risks.push(['a', 'średnie', 'Słabszy zbiór malin', `Zapas w Twojej mroźni (${P.machines && P.machines.find(x => /mroźnia/i.test(x.name)) ? '20 wolnych palet' : 'zamrożony surowiec'}) i drugi dostawca w rezerwie.`]);
  risks.push(['a', 'średnie', 'Wzrost cen surowca', 'Klauzula waloryzacyjna ±8% w umowie ramowej.']);
  if (mach) risks.push(['', 'niskie', 'Opóźnienie dostawy maszyny', `Dostawa w ${mach.leadWeeks} tyg., pierwsza partia dopiero w ${MONTHS[start.getMonth()]}.`]);
  risks.push(['', 'niskie', 'Odbiorca się wycofa', `Umowa ramowa na ${m.months} mies. Przed produkcją ustal zaliczkę i harmonogram płatności.`]);
  const accepted = n.status === 'zaakceptowany';
  $('#view').innerHTML = `
    <div class="crumbs"><a href="#/panel">Panel</a> / możliwy kontrakt</div>
    <div class="page-h"><div class="grow"><span class="tag b">${I.spark}Analiza tylko dla ${esc(P.name)}</span><h1 style="margin-top:8px">${esc(n.title)}</h1><p>${esc(buyer.name)} · ${num(n.qtyN)} ${esc(n.unit)} · ${esc(n.termTxt)} · ${m.kmCycle} km łańcucha</p></div><span class="tag g">liczby szacunkowe do weryfikacji</span></div>
    ${analysisChoices(n, 'kontrakt')}
    ${tourMode ? `<div class="card" style="margin-bottom:14px"><h2>B · ${esc(P.name)} · szacowany wynik kontraktu ${zl(m.profit)}</h2>Przychód ${zl(m.revenue)} − koszty ${zl(m.revenue-m.profit)} · ${m.months} miesięcy · dane demonstracyjne</div>` : ''}
    <div class="ctr">
      <div class="stack">
        <div class="card"><h2>Kosztorys kontraktu</h2><table class="tbl" style="margin-top:6px">
          <tr class="pos"><td>Przychód: ${num(n.qtyN)} × ${dec(m.price, 2)} zł</td><td>${zl(m.revenue)}</td></tr>
          ${m.cost.map(c => `<tr class="neg"><td>${esc(c[0])}</td><td>−${zl(c[1])}</td></tr>`).join('')}
          <tr class="tot"><td>Zysk z samego kontraktu</td><td class="green">≈ ${zl(m.profit)}</td></tr></table></div>
        <div class="card"><h2>Terminarz</h2><div class="tl" style="margin-top:10px">${tl.join('')}</div></div>
      </div>
      <div class="stack">
        ${mach ? `<div class="missbox"><b class="rasp">Brakuje Ci maszyny: ${esc(mach.name)}</b>
          <p>Koszt ok. <b>${zl(mach.price)}</b>, leasing ${mach.leaseMonths} mies. ≈ ${zl(mach.lease)}/mies. Dostawa w ${mach.leadWeeks} tygodni. Zwrot ok. <b>${Math.round(mach.price / ((m.profit + extra) / 12))} mies.</b>, bo maszyna nie służy tylko temu kontraktowi:</p>
          <div class="uses">${mach.uses.map(u => `<span>${esc(u)}</span>`).join('')}</div>
          <p style="margin-top:8px">${PR.extraTxt}: <b>+ ok. ${zl(extra)} marży rocznie</b> (szacunek).</p></div>` : ''}
        <div class="card"><h2>Ryzyko</h2>${risks.map(r => `<div class="risk"><span class="tag ${r[0]}">${r[1]}</span><div><b>${r[2]}</b>${esc(r[3])}</div></div>`).join('')}</div>
      </div>
      <div class="stack">
        <div class="card"><div class="row"><div class="ring" style="--p:${m.aiScore}"><b>${m.aiScore}</b></div><div><h2>Ocena AI: ${m.aiScore >= 70 ? 'warto' : 'do przemyślenia'}</h2><p class="sm ink2" style="margin-top:4px">Kontrakt zapełnia wolne moce${mach ? ', a maszyna zwraca się na kolejnych produktach' : ''}.</p></div></div>
          <ul class="why" style="margin-top:12px"><li>Stały odbiorca na ${m.months} mies., płaci co miesiąc</li><li>Twoje maszyny mają dziś ${m.proc.free}% wolnych mocy</li><li>Surowiec od ${PR.supFrom} z ${Math.min(...m.suppliers.map(s => s.d))}–${Math.max(...m.suppliers.map(s => s.d))} km</li>${mach ? `<li>${PR.newLine}</li>` : ''}</ul></div>
        <div class="card"><h2>Kto zyskuje</h2>
          ${m.unsoldT && !tourMode ? `<div class="ben"><span class="av farm">R</span><div><b>${PR.unsoldBen} (${m.unsoldFarms})</b><br>zbyt dla ${dec(m.unsoldT)} ${m.unsoldU || 't'} ${PR.unsoldWhat}</div><em>≈ ${zl(m.unsoldValue != null ? m.unsoldValue : m.unsoldT * 1000 * 3.5)}${m.kind === 'drewno' ? '' : '/rok'}</em></div>` : ''}
          <div class="ben"><span class="av">${initials(P.name)}</span><div><b>${esc(P.name)}</b><br>wynik kontraktu</div><em>≈ ${zl(m.profit)}</em></div>
          <div class="ben"><span class="av shop">${initials(buyer.name)}</span><div><b>${esc(buyer.name)}</b><br>${PR.buyerBen}</div><em>≈ ${zl(m.shopSaving)}</em></div>
          <div class="ben"><span class="av" style="background:#eef1ef;color:var(--ink2)">K</span><div><b>Kraśnik</b><br>pieniądze w powiecie, ok. ${dec(m.co2)} t CO₂ mniej</div><em>${m.allLocal ? '100%' : '—'}</em></div>
          <div class="row" style="margin-top:14px">${accepted ? `<div class="status grow">${I.check} Kontrakt przyjęty</div>` : `<button class="btn grow" id="acc" data-primary>Przyjmij kontrakt</button>`}<button class="btn o grow" id="meet2">Umów spotkanie</button></div></div>
      </div>
    </div>`;
  $('#meet2').onclick = () => meeting(buyer);
  const acc = $('#acc');
  if (acc) acc.onclick = () => { n.status = 'zaakceptowany'; save(); if (tourMode) window.PREZ?.syncOrder(n, 'supplier'); notify(n.by, 'Kontrakt przyjęty', `${P.name} przyjął: ${n.title}.`, '/zapotrzebowanie/' + n.id, '#/m/dopasowanie?' + new URLSearchParams({ n: n.id, f: P.id, t: n.title + ' (przyjęty)', q: num(n.qtyN) + ' ' + n.unit, km: m.kmCycle, s: m.score, sup: m.suppliers.length })); toast('Kontrakt przyjęty', `${buyer.name} dostał powiadomienie.`); contract(id); };
  pen = acc ? () => acc.click() : null;
}

/* =================================================================== */
/* PROFIL FIRMY                                                         */
/* =================================================================== */
function firmView(id) {
  const f = st.firms[id]; if (!f) { location.hash = '/panel'; return; }
  const own = id === st.me; if (!own) recordView('firm', id);
  const d = st.me && !own ? km(me(), f) : 0;
  $('#view').innerHTML = `
    <div class="page-h"><span class="av lg ${avClass(f)}">${initials(f.name)}</span><div class="grow"><h1>${esc(f.name)}${f.demo ? '<span class="ex">przykład</span>' : ''} <span class="tag">${I.check}Zweryfikowano po NIP</span></h1><p>${esc(f.about || '')}</p></div>
      ${own ? '' : `<button class="btn o" id="meet">Umów spotkanie</button><button class="btn" id="contact">Kontakt</button>`}</div>
    <div class="prof">
      <div class="stack">
        ${(f.machines || []).length ? `<div class="card"><h2>Dostępne maszyny</h2>${f.machines.map((m, i) => machRow(m, i, false)).join('')}</div>` : ''}
        ${(f.stock || []).length ? `<div class="card"><h2>Oferowany surowiec</h2>${f.stock.map(s => `<div class="mach"><div class="nm">${esc(s.product)}<small>${dec(s.t)} t · ${dec(s.price, 2)} zł/kg</small></div>${s.unsold ? '<span class="tag r">niesprzedane w 2026</span>' : ''}</div>`).join('')}</div>` : ''}
        <div class="card"><h2>Historia usług</h2>${(f.history || []).length ? `<table class="hist" style="width:100%;margin-top:6px"><tr><th>Data</th><th>Klient</th><th>Co</th><th>Ilość</th></tr>${f.history.map(h => `<tr><td>${esc(h.date)}</td><td>${esc(h.client)}</td><td>${esc(h.what)}</td><td>${esc(h.qty)}</td></tr>`).join('')}</table>` : '<div class="empty">Brak realizacji na platformie.</div>'}</div>
      </div>
      <div class="stack">
        <div class="card"><h2>Informacje</h2><table class="tbl" style="margin-top:6px"><tr><td>Lokalizacja</td><td>${esc(f.town)}${d ? ` · ${d} km` : ''}</td></tr>${f.since ? `<tr><td>Na rynku od</td><td>${f.since}</td></tr>` : ''}<tr><td>Właściciel</td><td>Jan Kowalski</td></tr><tr><td>Ocena</td><td>${f.rating ? dec(f.rating) + '★ (' + f.reviews + ')' : '–'}</td></tr></table></div>
        ${(f.competences || []).length ? `<div class="card"><h2>Kompetencje</h2><div class="chips" style="margin-top:10px">${f.competences.map(c => `<span class="chip">${esc(c)}</span>`).join('')}</div></div>` : ''}
        <div class="card"><h2>Opinie <span class="stars">${stars(f.rating || 0)}</span></h2>${(f.opinions || []).map(o => `<div class="op"><p>„${esc(o.text)}”</p><div class="xs mut">${esc(o.who)} · ${o.stars}★</div></div>`).join('') || '<div class="empty">Brak opinii.</div>'}</div>
      </div>
    </div>`;
  if (!own) { $('#meet').onclick = () => meeting(f); $('#contact').onclick = () => modal(`<h2>Kontakt: ${esc(f.name)}</h2><p class="ink2" style="margin:8px 0">Dane kontaktowe widzą zweryfikowane firmy.</p><div class="card" style="box-shadow:none;border:1px solid var(--line)"><div>tel. 81 000 00 00</div><div>e-mail biuro@firma.pl</div></div><div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn" data-close>Zamknij</button></div>`); }
  pen = own ? null : () => meeting(f);
}

/* =================================================================== */
/* USTAWIENIA, WKRÓTCE                                                  */
/* =================================================================== */
function settings() {
  $('#view').innerHTML = `
    <div class="page-h"><div class="grow"><h1>Ustawienia</h1></div></div>
    <div class="stack" style="max-width:720px">
      <div class="card"><h2>Powiadomienia na telefon</h2><p class="sm ink2" style="margin:4px 0 12px">Zainstaluj na iPhonie aplikację <b>ntfy</b> i zasubskrybuj ten sam temat. Gdy znajdziemy połączenie, dostaniesz powiadomienie z podglądem.</p>
        <div class="row"><input class="in grow" id="topic" placeholder="np. krasnik-razem-${uid()}" value="${esc(st.ntfy)}"><button class="btn" id="saveT">Zapisz</button><button class="btn o" id="testT">Wyślij test</button></div>
        <div class="xs mut" style="margin-top:8px">Powiadomienie idzie przez publiczny serwis ntfy.sh. Wymyśl temat trudny do zgadnięcia.</div></div>
      <div class="card"><h2>Tryb deweloperski</h2><p class="sm ink2" style="margin:4px 0 12px">Zaznaczasz błędy i rzeczy do poprawy prosto na stronie. Uwagi ze zrzutem ekranu trafiają do zespołu, który poprawia je na bieżąco.</p>
        <label class="toggle"><input type="checkbox" id="devT" ${device.dev ? 'checked' : ''}>Włączony na tym urządzeniu</label>
        <p class="xs mut" style="margin-top:8px">Skróty: <b>Caps Lock + D</b> włącza zaznaczanie błędów, <b>Caps Lock + Q</b> pokazuje kod QR do strony, <b>Shift + Caps Lock</b> pełny ekran.</p></div>
            <div class="card"><h2>Rysik</h2><p class="sm ink2" style="margin:4px 0 12px">Przycisk rysika wypełnia formularze przykładowymi danymi. Dopasuj go do swojego pióra.</p><a class="btn o" href="#/rysik">Dopasuj rysik</a></div>
      <div class="card"><h2>Dane demonstracyjne</h2><p class="sm ink2" style="margin:4px 0 12px">Przywraca stan początkowy: brak kont, zapotrzebowań i powiadomień.</p><button class="btn o" id="reset">Resetuj dane</button></div>
    </div>`;
  $('#devT').onchange = e => window.devEnable && window.devEnable(e.target.checked);
  $('#saveT').onclick = () => { st.ntfy = $('#topic').value.trim(); save(); toast('Zapisano', st.ntfy ? 'Powiadomienia pójdą na temat ' + st.ntfy : 'Powiadomienia na telefon wyłączone.'); };
  $('#testT').onclick = async () => { st.ntfy = $('#topic').value.trim(); save(); if (!st.ntfy) return toast('Brak tematu', 'Wpisz temat ntfy.'); const ok = await sendPush('Kraśnik Razem: test', 'Powiadomienia działają.', '#/m/dopasowanie?f=witabo&t=Test&s=94&km=0&q=-'); toast(ok ? 'Wysłano' : 'Nie udało się', ok ? 'Sprawdź telefon.' : 'Brak internetu albo blokada.'); };
  $('#reset').onclick = () => { const t = st.ntfy; st = fresh(); st.ntfy = t; save(); reg = null; location.hash = '/'; };
}
function soon(what) {
  const t = what === 'kompetencje' ? ['Baza kompetencji', 'Anonimowe profile specjalistów z regionu (np. „operator CNC, 8 lat”). Pracodawcy logują się po NIP i zapraszają na rozmowę albo zadanie testowe.'] : ['Wspólne zakupy', 'Firmy łączą się w grupy zakupowe: energia, opakowania, transport. Im więcej firm, tym niższa cena.'];
  $('#view').innerHTML = `<div class="card" style="max-width:640px"><span class="tag g">etap 2</span><h1 style="margin-top:10px">${t[0]}</h1><p class="ink2" style="margin-top:8px">${t[1]}</p><button class="btn" style="margin-top:16px" onclick="toast('Zapisano','Damy znać, gdy moduł ruszy.')">Powiadom mnie</button></div>`;
}

/* =================================================================== */
/* WIDOK MOBILNY (otwierany z powiadomienia na iPhonie)                 */
/* =================================================================== */
function mobile(q) {
  const f = (st.firms[q.get('f')] || D.firms[q.get('f')]) || D.firms.witabo;
  const n = st.needs.find(x => x.id === q.get('n'));
  document.body.style.background = 'var(--bg)';
  $('#app').innerHTML = `
  <div class="m">
    <div class="top"><span class="av sq" style="background:var(--green)">${I.logo}</span><b class="grow">Kraśnik Razem</b><span class="tag">Dopasowanie ${esc(q.get('s') || '')}%</span></div>
    <div class="hit"><div class="xs" style="opacity:.8">ZNALEŹLIŚMY POŁĄCZENIE</div><div style="font-size:18px;font-weight:700;margin:4px 0 8px">${esc(q.get('t') || '')}</div>
      <div class="row" style="gap:18px"><div><div class="big">${esc(q.get('km') || '–')} km</div><div class="xs" style="opacity:.8">łańcuch dostaw</div></div><div><div class="big">${esc(q.get('sup') || '–')}</div><div class="xs" style="opacity:.8">dostawców z powiatu</div></div><div><div class="big" style="font-size:20px;margin-top:6px">${esc(q.get('q') || '')}</div></div></div></div>
    <div class="sec"><div class="row" style="gap:12px"><span class="av lg">${initials(f.name)}</span><div><h2>${esc(f.name)}</h2><div class="sm ink2">${esc(f.town)} · <span class="stars">${stars(f.rating)}</span> ${dec(f.rating)} · ${f.reviews} opinii</div></div></div></div>
    <div class="sec"><h4>Historia firmy</h4><div class="ink2" style="font-size:14.5px">${esc(f.about)} Na rynku od ${f.since}. <b style="color:var(--ink)">${(f.history || []).length} realizacji</b> na platformie, wszystkie w terminie.</div></div>
    <div class="sec"><h4>Dostępne maszyny</h4>${(f.machines || []).map(m => `<div class="li"><span>${esc(m.name)}</span><b>${m.free}% wolne</b></div>`).join('')}${q.get('miss') ? `<div class="li"><span>${esc(q.get('miss'))}</span><b class="rasp">w zakupie</b></div>` : ''}</div>
    <div class="sec"><h4>Opinie</h4>${(f.opinions || []).slice(0, 2).map(o => `<div style="padding:5px 0"><i class="ink2">„${esc(o.text)}”</i><div class="xs mut">${esc(o.who)} · ${o.stars}★</div></div>`).join('')}</div>
    <div class="cta"><button class="btn" id="mm">Umów spotkanie</button><a class="btn o" href="tel:000000000">Zadzwoń</a></div>
  </div>`;
  $('#mm').onclick = () => { $('#mm').textContent = 'Zaproszenie wysłane ✓'; $('#mm').disabled = true; };
}

/* =================================================================== */
/* PIÓRO, KLAWIATURA, DOTYK                                             */
/* =================================================================== */
let penBusy = false, lastPen = 0, lastType = 'mouse', lastBtns = 0, learning = null;
const penLog = [];
async function penPress() {
  if (penBusy) { FAST = true; return; }
  if ($('#modal').classList.contains('on')) { const b = $('#modal .btn:not([data-close]):not([disabled])'); if (b) b.click(); return; }
  if (!pen) { const b = $('[data-primary]:not([disabled])'); if (b) { b.classList.add('flash'); setTimeout(() => b.click(), 150); } return; }
  penBusy = true; PACE = 1.9;
  try { await pen(); } catch (e) { console.error(e); }
  penBusy = false; FAST = false; PACE = 1;
}
const goBack = () => history.back();
const sig = x => JSON.stringify(x);
function describe(x) {
  if (!x) return 'nie przypisano';
  if (x.t === 'pen') return { 2: 'przycisk na obudowie rysika', 32: 'gumka / górny przycisk rysika', 4: 'środkowy przycisk rysika', 8: 'przycisk rysika „wstecz”', 16: 'przycisk rysika „dalej”' }[x.b] || 'przycisk rysika (' + x.b + ')';
  if (x.t === 'ctx') return 'prawy klik (menu kontekstowe)';
  if (x.t === 'mouse') return 'przycisk ' + x.b + ' (mysz / rysik)';
  if (x.t === 'key') return 'klawisz ' + (x.m ? x.m.split('').map(c => ({ C: 'Ctrl', A: 'Alt', S: 'Shift', M: 'Win' }[c])).join('+') + '+' : '') + x.c;
  return '?';
}
function trig(fn) { if (Date.now() - lastPen < 400) return; lastPen = Date.now(); fn(); }
/* każdy sygnał z rysika przechodzi tutaj */
function signal(x, e, fallback) {
  penLog.unshift({ x, ts: Date.now() }); penLog.length = Math.min(penLog.length, 6);
  log('sygnał: ' + describe(x)); window.onPenLog && window.onPenLog();
  if (learning) { e && e.preventDefault(); learning(x); return true; }
  if (device.pen.next && sig(device.pen.next) === sig(x)) { e && e.preventDefault(); trig(penPress); return true; }
  if (device.pen.back && sig(device.pen.back) === sig(x)) { e && e.preventDefault(); trig(goBack); return true; }
  if (fallback) { e && e.preventDefault(); trig(fallback); return true; }
  return false;
}
/* rysik: przyciski działają też, gdy pióro wisi nad ekranem (zmiana bitów buttons) */
['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerout'].forEach(type => addEventListener(type, e => {
  lastType = e.pointerType;
  if (e.pointerType !== 'pen') { if (type === 'pointerdown' && e.pointerType === 'mouse' && e.button > 2) signal({ t: 'mouse', b: e.button }, e); return; }
  if (type === 'pointercancel' || type === 'pointerout') { lastBtns = 0; return; }
  const newly = e.buttons & ~lastBtns; lastBtns = e.buttons;
  if (type === 'pointerdown' && e.button === 5 && !(newly & 32)) { signal({ t: 'pen', b: 32 }, e, goBack); return; }
  for (const b of [2, 32, 4, 8, 16]) if (newly & b) { signal({ t: 'pen', b }, e, b === 2 ? penPress : b === 32 ? goBack : null); return; }
}, { capture: true }));
addEventListener('contextmenu', e => { e.preventDefault(); if (lastType === 'touch') return; signal({ t: 'ctx' }, e, penPress); });
addEventListener('keydown', e => {
  if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'].includes(e.key)) return;
  const x = { t: 'key', c: e.code || e.key, m: (e.ctrlKey ? 'C' : '') + (e.altKey ? 'A' : '') + (e.shiftKey ? 'S' : '') + (e.metaKey ? 'M' : '') };
  if (learning) { if (e.key === 'Escape') { learning = null; window.onPenLog && window.onPenLog(); return; } signal(x, e); return; }
  if ([device.pen.next, device.pen.back].some(b => b && sig(b) === sig(x))) { signal(x, e); return; }
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (e.key === 'F9' || (e.altKey && e.key.toLowerCase() === 'a') || (!typing && e.key === 'PageDown')) { e.preventDefault(); penPress(); }
  else if (!typing && e.key === 'PageUp') { e.preventDefault(); history.back(); }
  else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') { const d = $('#dbg'); d.style.display = d.style.display === 'block' ? 'none' : 'block'; }
  else if (e.key === 'Escape') closeModal();
});

/* klik w logo „Kraśnik Razem”: uzupełnia resztę danych */
async function fillAllReg() {
  /* jedno kliknięcie = jedna strona: uzupełnij bieżący krok i przejdź do następnego */
  /* krok niewypełniony: wypełnij (wolno) i zostań na stronie; krok wypełniony: przejdź o jedną stronę */
  if (penBusy) { FAST = true; return; }
  penBusy = true; PACE = 1.9;
  try {
    if (pen) await pen();
    else if (reg && location.hash === '#/rejestracja' && reg.step < 4 && (reg.step > 0 || reg.data)) { reg.step++; register(); }
  } catch (e) { console.error(e); }
  penBusy = false; FAST = false; PACE = 1;
}
document.addEventListener('click', e => {
  const b = e.target.closest('.brand'); if (!b) return;
  if (location.hash === '#/rejestracja') { e.preventDefault(); fillAllReg(); return; }
  if (pen) { e.preventDefault(); penPress(); }
}, true);

/* ekran: dopasuj rysik */
function penSetup() {
  const draw = () => {
    $('#app').innerHTML = `
    <div style="max-width:760px;margin:0 auto;padding:28px">
      <div class="row" style="margin-bottom:20px"><a class="brand" href="#/" style="padding:0"><i>${I.logo}</i><span>Kraśnik Razem<small>ustawienia rysika na tym urządzeniu</small></span></a><div class="grow"></div><a class="link" href="javascript:history.back()">Wróć</a></div>
      <div class="card">
        <h1>Dopasuj rysik</h1>
        <p class="ink2" style="margin:6px 0 18px">Kliknij „Przypisz”, potem przytrzymaj rysik nad ekranem i naciśnij wybrany przycisk. Strona zapamięta sygnał tego przycisku w tej przeglądarce.</p>
        ${[['next', 'Wypełnij formularz / dalej', 'Przycisk na obudowie (domyślnie)'], ['back', 'Wstecz', 'Gumka lub górny przycisk (domyślnie)']].map(([k, t, d]) => `
          <div class="mach" style="padding:16px 0"><div class="nm">${t}<small>${learning && learning.kind === k ? '<b class="rasp">Naciśnij teraz przycisk rysika… (Esc anuluje)</b>' : device.pen[k] ? 'Przypisano: <b style="color:var(--ink)">' + esc(describe(device.pen[k])) + '</b>' : d}</small></div>
            <button class="btn ${learning && learning.kind === k ? 'r' : 'o'}" data-learn="${k}">${learning && learning.kind === k ? 'Czekam…' : 'Przypisz'}</button></div>`).join('')}
        <div class="row" style="margin-top:6px"><button class="btn o sm" id="penReset">Przywróć domyślne</button></div>
      </div>
      <div class="card" style="margin-top:16px">
        <h2>Test</h2><p class="sm ink2" style="margin:4px 0 10px">Naciskaj przyciski rysika. Tu zobaczysz, co odbiera przeglądarka.</p>
        <div id="penLogBox" style="min-height:150px;border:2px dashed var(--line);border-radius:12px;padding:12px;font-size:14.5px"></div>
      </div>
    </div>`;
    $$('[data-learn]').forEach(b => b.onclick = ev => {
      ev.stopPropagation(); const kind = b.dataset.learn;
      const fn = x => { device.pen[kind] = x; saveDev(); learning = null; toast('Rysik przypisany', (kind === 'next' ? 'Wypełnij / dalej: ' : 'Wstecz: ') + describe(x)); draw(); };
      fn.kind = kind; learning = fn; draw();
    });
    $('#penReset').onclick = () => { device.pen = {}; saveDev(); learning = null; draw(); };
    window.onPenLog();
  };
  window.onPenLog = () => {
    const box = $('#penLogBox'); if (!box) { window.onPenLog = null; return; }
    box.innerHTML = penLog.length ? penLog.map((p, i) => `<div style="padding:4px 0;${i ? 'color:var(--mut)' : 'font-weight:700'}">${i ? '' : '→ '}${esc(describe(p.x))} <span class="xs mut">${new Date(p.ts).toLocaleTimeString('pl-PL')}</span></div>`).join('') : '<span class="mut">Czekam na przycisk rysika…</span>';
    if (learning === null && $('[data-learn].r')) draw();
  };
  draw();
}

const rip = document.createElement('div'); rip.id = 'ripple'; document.body.appendChild(rip);
const dbg = document.createElement('div'); dbg.id = 'dbg'; document.body.appendChild(dbg);
addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; rip.style.left = e.clientX + 'px'; rip.style.top = e.clientY + 'px'; rip.classList.remove('on'); void rip.offsetWidth; rip.classList.add('on'); });
function log(s) { if (dbg.style.display !== 'block') return; dbg.textContent = (s + '\n' + dbg.textContent).split('\n').slice(0, 8).join('\n'); }

{ const qs = new URLSearchParams(location.search); if (qs.has('reset') || qs.has('auto')) history.replaceState(null, '', location.pathname + (qs.has('reset') ? '#/' : location.hash)); }
render();
loadRoads().then(ch => { if (ch && /panel|gielda|oferta|zapotrzebowanie\/|kontrakt/.test(location.hash)) render(); });
