// =====================================================================
//  Kraśnik Razem: Giełda zamówień (prototyp na KRAS/HACK 2026, wyzwanie 01)
//  Trzy widoki: Firma (kupuje) / Rolnik (dostarcza) / KCPiI-Miasto (panel i opiekun sieci).
//  Dane: data.js. Stan: localStorage, a przy server.py wspólny dla wielu urządzeń.
// =====================================================================

const STORE_KEY = "krasnik-gielda-v1";

// ---------- Stan ----------
function freshState() {
  const farms = DATA.farms.map(f => ({ ...f, products: [...f.products] }));
  return {
    role: "firm",
    firmId: "b1",
    farmId: "g1",
    farms,
    orders: [
      // Jedno zamówienie już zrealizowane, żeby panel miasta nie był pusty
      { id: "o0", firmId: "b2", product: "malina_d", qty: 0.5, price: 20, deadline: "2026-07-05", radius: 25,
        status: "done", created: "2 tyg. temu",
        offers: [{ farmId: "g8", qty: 0.5, status: "accepted" }] },
    ],
    log: [{ t: "Cukiernia (przykład) odebrała 0,5 t malin deserowych z Zakrzówka", when: "2 tyg. temu" }],
    onboarded: [],
    openOrderId: null,
  };
}
let S = load();
function load() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || freshState(); }
  catch { return freshState(); }
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch { /* tryb prywatny */ }
  if (SYNC.on) pushState();
}

// ---------- Synchronizacja z server.py (wiele urządzeń: telefon rolnika, laptop firmy, monitor miasta) ----------
const SYNC = { on: false, v: -1 };
const LOCAL_KEYS = ["role", "firmId", "farmId", "openOrderId"]; // to, co każde urządzenie wybiera samo
function shared() { const o = { ...S }; LOCAL_KEYS.forEach(k => delete o[k]); return o; }
async function pushState() {
  try {
    const r = await fetch("/api/state", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(shared()) });
    SYNC.v = (await r.json()).v;
  } catch { /* serwer niedostępny */ }
}
async function pullState() {
  try {
    const r = await fetch("/api/state", { cache: "no-store" });
    const remote = await r.json();
    if (remote.v === SYNC.v) return;
    SYNC.v = remote.v;
    const mine = Object.fromEntries(LOCAL_KEYS.map(k => [k, S[k]]));
    if (!remote.data) { S = { ...freshState(), ...mine }; pushState(); return render(); }
    const beforeOrders = S.orders.length;
    S = { ...remote.data, ...mine };
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch {}
    const typing = document.activeElement && ["INPUT", "SELECT"].includes(document.activeElement.tagName);
    if (!typing) render();
    if (S.role === "farm" && S.orders.length > beforeOrders) toast("🔔 Nowe zamówienie w okolicy!");
  } catch { /* offline */ }
}
async function startSync() {
  if (!location.protocol.startsWith("http")) return;
  try {
    const r = await fetch("/api/state", { cache: "no-store" });
    if (!r.ok) return;
    const remote = await r.json();
    SYNC.on = true; SYNC.v = remote.v;
    if (remote.data) { S = { ...remote.data, ...Object.fromEntries(LOCAL_KEYS.map(k => [k, S[k]])) }; render(); }
    else pushState();
    setInterval(pullState, 1000);
  } catch { /* zwykły serwer statyczny: tryb lokalny */ }
}

// ---------- Narzędzia ----------
const $ = sel => document.querySelector(sel);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = n => Math.round(n).toLocaleString("pl-PL");
const t1 = n => (Math.round(n * 10) / 10).toLocaleString("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
function toast(msg) {
  const el = $("#toast"); el.textContent = msg; el.classList.add("show");
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove("show"), 2600);
}
function km(a, b) {
  const R = 6371, r = x => x * Math.PI / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const buyer = id => DATA.buyers.find(b => b.id === id);
const farm = id => S.farms.find(f => f.id === id);
const prod = id => DATA.products[id];
const order = id => S.orders.find(o => o.id === id);
const fmtDate = d => new Date(d + "T12:00").toLocaleDateString("pl-PL", { day: "numeric", month: "long" });
function log(t) { S.log.unshift({ t, when: "przed chwilą" }); S.log = S.log.slice(0, 30); }

const STATUS = { open: ["open", "Otwarte"], confirmed: ["confirmed", "Umowa potwierdzona"], done: ["done", "Zrealizowane"] };
const statusTag = s => `<span class="status ${STATUS[s][0]}">${STATUS[s][1]}</span>`;
const accepted = o => o.offers.filter(x => x.status === "accepted");
const acceptedQty = o => accepted(o).reduce((s, x) => s + x.qty, 0);
const offeredQty = o => o.offers.filter(x => x.status === "offered" || x.status === "accepted").reduce((s, x) => s + x.qty, 0);
const orderValue = o => acceptedQty(o) * 1000 * o.price;

// Dopasowanie + agregacja: najbliższe gospodarstwa z tym produktem, aż pokryją ilość
function candidates(o) {
  const b = buyer(o.firmId);
  return S.farms
    .filter(f => f.products.includes(o.product) && f.available > 0)
    .map(f => ({ f, d: km(b, f) }))
    .filter(x => x.d <= o.radius)
    .sort((a, b2) => a.d - b2.d);
}
function suggestSet(o) {
  let left = o.qty - o.offers.reduce((t, x) => t + x.qty, 0); // zaproszeni też się liczą
  const taken = new Set(o.offers.map(x => x.farmId));
  const set = [];
  for (const c of candidates(o)) {
    if (left <= 0.001) break;
    if (taken.has(c.f.id)) continue;
    const q = Math.min(c.f.available, left);
    set.push({ ...c, q }); left -= q;
  }
  return { set, left: Math.max(0, left) };
}

// ---------- Statystyki (panel miasta) ----------
function stats() {
  const done = S.orders.filter(o => o.status === "done");
  const tons = done.reduce((s, o) => s + acceptedQty(o), 0);
  const zl = done.reduce((s, o) => s + orderValue(o), 0);
  const contacts = S.orders.reduce((s, o) => s + o.offers.length, 0);
  const dists = done.flatMap(o => accepted(o).map(x => km(buyer(o.firmId), farm(x.farmId))));
  const c = DATA.cityStart;
  return {
    firms: c.firms + S.onboarded.filter(x => x.kind === "firma").length,
    farms: c.farms + S.onboarded.filter(x => x.kind === "gospodarstwo").length,
    orders: S.orders.length,
    meetings: c.meetings + contacts,
    deals: c.deals + done.length,
    tons: c.tons + tons,
    zl: c.zl + zl,
    margin: (c.tons + tons) * 1000 * DATA.marginPerKg,
    avgKm: dists.length ? dists.reduce((a, b) => a + b, 0) / dists.length : null,
  };
}

// ---------- Widoki ----------
const TABS = {
  firm: [["orders", "📋", "Zamówienia"], ["new", "➕", "Nowe"], ["dir", "🔎", "Katalog"]],
  farm: [["near", "🔔", "W okolicy"], ["mine", "🤝", "Moje"], ["profile", "🌱", "Profil"]],
  city: [["panel", "📊", "Panel"], ["map", "🗺️", "Mapa"], ["agent", "🧑‍💼", "Opiekun"]],
};
let tab = null;

function render() {
  document.querySelectorAll("#roles button").forEach(b => b.classList.toggle("active", b.dataset.role === S.role));
  if (!tab || !TABS[S.role].some(t => t[0] === tab)) tab = TABS[S.role][0][0];
  $("#tabs").innerHTML = TABS[S.role].map(([id, ico, name]) =>
    `<button data-tab="${id}" class="${id === tab ? "active" : ""}"><span class="ico">${ico}</span>${name}</button>`).join("");
  const v = VIEWS[S.role + "_" + tab];
  $("#view").innerHTML = v();
  if (AFTER[S.role + "_" + tab]) AFTER[S.role + "_" + tab]();
}

// ===== FIRMA =====
function firmPicker() {
  return `<div class="who"><label style="white-space:nowrap">Jestem:</label>
    <select id="pickFirm">${DATA.buyers.map(b => `<option value="${b.id}" ${b.id === S.firmId ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</select></div>`;
}
const VIEWS = {};
const AFTER = {};

VIEWS.firm_orders = () => {
  if (S.openOrderId && order(S.openOrderId)) return orderDetail(order(S.openOrderId));
  const mine = S.orders.filter(o => o.firmId === S.firmId);
  return firmPicker() + `<h2>Moje zamówienia</h2>` +
    (mine.length ? mine.map(o => {
      const p = prod(o.product), cov = Math.min(1, offeredQty(o) / o.qty);
      return `<div class="card" data-open="${o.id}" style="cursor:pointer">
        <div class="switch"><b>${p.icon} ${t1(o.qty)} t · ${esc(p.name)}</b>${statusTag(o.status)}</div>
        <div class="muted">do ${fmtDate(o.deadline)} · ${t1(o.price)} zł/kg · promień ${o.radius} km</div>
        <div class="progress"><div style="width:${cov * 100}%"></div></div>
        <div class="muted">zgłoszono ${t1(offeredQty(o))} z ${t1(o.qty)} t · ${o.offers.length} gospodarstw</div></div>`;
    }).join("") : `<div class="card muted">Brak zamówień. Dodaj pierwsze w zakładce ➕ Nowe.</div>`);
};

function orderDetail(o) {
  const p = prod(o.product), b = buyer(o.firmId);
  const sug = o.status === "open" ? suggestSet(o) : { set: [], left: 0 };
  const offers = o.offers.map(x => {
    const f = farm(x.farmId), d = km(b, f);
    const act = o.status === "open" && x.status === "offered"
      ? `<button class="btn small" data-accept="${f.id}">Przyjmij</button>`
      : `<span class="badge ${x.status === "accepted" ? "" : "gold"}">${{ invited: "zaproszono", offered: "zgłosił się", accepted: "przyjęte" }[x.status]}</span>`;
    return `<div class="list-item"><div class="ico">🌱</div><div class="grow"><div class="title">${esc(f.name)}</div>
      <div class="muted">${esc(f.gmina)} · ${t1(d)} km · ${x.status === "invited" ? "do " + t1(x.qty) : t1(x.qty)} t</div></div>${act}</div>`;
  }).join("");
  const accQ = acceptedQty(o);
  return `<button class="btn small ghost" id="back">← Wróć</button>
    <div class="card" style="margin-top:10px">
      <div class="switch"><h2 style="margin:0">${p.icon} ${t1(o.qty)} t · ${esc(p.name)}</h2>${statusTag(o.status)}</div>
      <div class="muted">${esc(b.name)} · do ${fmtDate(o.deadline)} · ${t1(o.price)} zł/kg</div>
      <div class="progress"><div style="width:${Math.min(1, accQ / o.qty) * 100}%"></div></div>
      <div class="muted">przyjęto ${t1(accQ)} z ${t1(o.qty)} t · wartość <b>${fmt(orderValue(o))} zł</b></div>
    </div>
    ${o.status === "open" && sug.set.length ? `<div class="card"><h3 style="margin-top:0">🧩 Proponowany zestaw dostawców</h3>
      <div class="muted">System łączy kilka małych gospodarstw w jedną dostawę.</div>
      ${sug.set.map(c => `<div class="list-item"><div class="ico">📍</div><div class="grow"><div class="title">${esc(c.f.name)}</div>
        <div class="muted">${esc(c.f.gmina)} · ${t1(c.d)} km · ${t1(c.q)} t ${c.f.online ? "" : '· <span class="tag-off">bez aplikacji: zadzwoni opiekun KCPiI</span>'}</div></div></div>`).join("")}
      ${sug.left > 0 ? `<div class="note">Brakuje ${t1(sug.left)} t w promieniu ${o.radius} km. Zwiększ promień albo poproś opiekuna o dodanie gospodarstw.</div>` : ""}
      <button class="btn block" id="invite" style="margin-top:8px">Wyślij zaproszenia (${sug.set.length})</button></div>` : ""}
    ${o.offers.length ? `<div class="card"><h3 style="margin-top:0">Dostawcy</h3>${offers}
      ${o.status === "open" && o.offers.some(x => x.status === "invited") ? `<button class="btn small ghost" id="simulate" style="margin-top:8px">⚡ Demo: rolnicy odpowiadają</button>` : ""}</div>` : ""}
    ${o.status === "open" && accQ >= o.qty - 0.001 ? `<button class="btn block" id="confirm">✅ Potwierdź umowę z ${accepted(o).length} gospodarstwami</button>` : ""}
    ${o.status === "open" && accQ > 0 && accQ < o.qty - 0.001 ? `<button class="btn block ghost" id="confirm">Potwierdź częściowo (${t1(accQ)} t)</button>` : ""}
    ${o.status === "confirmed" ? `<button class="btn block" id="done">📦 Odbiór zrealizowany</button>
      <div class="note">Obie strony potwierdzają odbiór. Tylko takie transakcje liczą się do wskaźników miasta.</div>` : ""}
    ${o.status === "done" ? `<div class="hero"><div class="l">zostało w powiecie</div><div class="v">${fmt(orderValue(o))} zł</div>
      <div class="note" style="color:#fff">w tym ok. ${fmt(acceptedQty(o) * 1000 * DATA.marginPerKg)} zł marży, która nie poszła do pośrednika (szacunek)</div></div>` : ""}`;
}

AFTER.firm_orders = () => {
  const pf = $("#pickFirm"); if (pf) pf.onchange = e => { S.firmId = e.target.value; save(); render(); };
  document.querySelectorAll("[data-open]").forEach(el => el.onclick = () => { S.openOrderId = el.dataset.open; render(); });
  const o = order(S.openOrderId); if (!o) return;
  $("#back").onclick = () => { S.openOrderId = null; render(); };
  const inv = $("#invite"); if (inv) inv.onclick = () => {
    const { set } = suggestSet(o);
    set.forEach(c => o.offers.push({ farmId: c.f.id, qty: c.q, status: "invited" }));
    log(`${buyer(o.firmId).name} zaprosiła ${set.length} gospodarstw do dostawy ${t1(o.qty)} t`);
    save(); render(); toast(`🔔 Powiadomienie poszło do ${set.length} gospodarstw`);
  };
  const sim = $("#simulate"); if (sim) sim.onclick = () => {
    o.offers.filter(x => x.status === "invited").forEach(x => x.status = "offered");
    save(); render(); toast("Rolnicy zgłosili gotowość dostawy");
  };
  document.querySelectorAll("[data-accept]").forEach(el => el.onclick = () => {
    const x = o.offers.find(y => y.farmId === el.dataset.accept); x.status = "accepted"; save(); render();
  });
  const cf = $("#confirm"); if (cf) cf.onclick = () => {
    o.status = "confirmed";
    o.offers = o.offers.filter(x => x.status === "accepted");
    o.offers.forEach(x => { const f = farm(x.farmId); f.available = Math.max(0, f.available - x.qty); });
    log(`Umowa: ${buyer(o.firmId).name} + ${o.offers.length} gospodarstw, ${t1(acceptedQty(o))} t`);
    save(); render(); toast("✅ Umowa potwierdzona przez obie strony");
  };
  const dn = $("#done"); if (dn) dn.onclick = () => {
    o.status = "done";
    log(`Zrealizowano: ${t1(acceptedQty(o))} t, ${fmt(orderValue(o))} zł zostało w powiecie`);
    save(); render(); toast(`🎉 ${fmt(orderValue(o))} zł zostało w powiecie`);
  };
};

VIEWS.firm_new = () => {
  const d = new Date(); d.setDate(d.getDate() + 14);
  return firmPicker() + `<h2>Nowe zamówienie</h2>
  <div class="card">
    <label>Produkt</label>
    <select id="nProd">${Object.entries(DATA.products).map(([id, p]) => `<option value="${id}">${p.icon} ${esc(p.name)}</option>`).join("")}</select>
    <div class="row2"><div><label>Ilość (t)</label><input id="nQty" type="number" min="0.1" step="0.1" value="5"></div>
      <div><label>Cena (zł/kg)</label><input id="nPrice" type="number" min="0" step="0.1" value="${DATA.products.malina_p.price}"></div></div>
    <div class="row2"><div><label>Termin dostawy</label><input id="nDate" type="date" value="${d.toISOString().slice(0, 10)}"></div>
      <div><label>Promień (km)</label><input id="nRad" type="number" min="5" step="5" value="25"></div></div>
    <div class="muted" id="nPreview"></div>
    <button class="btn block" id="nGo" style="margin-top:8px">Opublikuj na giełdzie</button>
  </div>
  <div class="note">Cena domyślna: malina przemysłowa 14,50–16,50 zł/kg w skupach pod Kraśnikiem (X 2026, sad24.pl).</div>`;
};
AFTER.firm_new = () => {
  $("#pickFirm").onchange = e => { S.firmId = e.target.value; save(); render(); };
  const prev = () => {
    const o = { firmId: S.firmId, product: $("#nProd").value, qty: +$("#nQty").value || 0, radius: +$("#nRad").value || 0, offers: [] };
    const c = candidates(o), cap = c.reduce((s, x) => s + x.f.available, 0);
    $("#nPreview").innerHTML = `W promieniu ${o.radius} km: <b>${c.length} gospodarstw</b>, razem do <b>${t1(cap)} t</b>. Wartość zamówienia: <b>${fmt(o.qty * 1000 * (+$("#nPrice").value || 0))} zł</b>.`;
  };
  $("#nProd").onchange = () => { $("#nPrice").value = DATA.products[$("#nProd").value].price; prev(); };
  ["#nQty", "#nRad", "#nPrice"].forEach(s => $(s).oninput = prev); prev();
  $("#nGo").onclick = () => {
    const o = { id: "o" + Date.now(), firmId: S.firmId, product: $("#nProd").value, qty: +$("#nQty").value, price: +$("#nPrice").value,
      deadline: $("#nDate").value, radius: +$("#nRad").value, status: "open", created: "dziś", offers: [] };
    if (!(o.qty > 0) || !o.deadline) return toast("Podaj ilość i termin");
    S.orders.unshift(o); S.openOrderId = o.id; tab = "orders";
    log(`${buyer(o.firmId).name}: zapotrzebowanie ${t1(o.qty)} t (${prod(o.product).name}) do ${fmtDate(o.deadline)}`);
    save(); render(); toast("📣 Zamówienie opublikowane");
  };
};

let dirBranch = "Wszystkie";
VIEWS.firm_dir = () => {
  const b = buyer(S.firmId);
  const all = [
    ...DATA.directory.map(x => ({ ...x, ico: "🏢" })),
    ...S.farms.map(f => ({ name: f.name, branch: "Rolno-hodowlana", pkd: "01.25", lat: f.lat, lng: f.lng, offer: f.products.map(p => prod(p).name).join(", ") + ` · ${t1(f.available)} t`, ico: "🌱" })),
  ].map(x => ({ ...x, d: km(b, x) })).sort((a, c) => a.d - c.d);
  const branches = ["Wszystkie", ...new Set(all.map(x => x.branch))];
  const list = all.filter(x => dirBranch === "Wszystkie" || x.branch === dirBranch);
  return firmPicker() + `<h2>Katalog: najbliżej mnie</h2>
    <div class="chips">${branches.map(x => `<span class="chip ${x === dirBranch ? "active" : ""}" data-br="${esc(x)}">${esc(x)}</span>`).join("")}</div>
    <div class="card">${list.map(x => `<div class="list-item"><div class="ico">${x.ico}</div><div class="grow">
      <div class="title">${esc(x.name)}</div><div class="muted">${esc(x.offer)}</div>
      <span class="pill">PKD ${esc(x.pkd)}</span><span class="pill">${esc(x.branch)}</span></div><b>${t1(x.d)} km</b></div>`).join("")}</div>
    <div class="note">Profile powstają z rejestrów KRS/CEIDG (kod PKD) i są uzupełniane przez firmę albo opiekuna sieci.</div>`;
};
AFTER.firm_dir = () => {
  $("#pickFirm").onchange = e => { S.firmId = e.target.value; save(); render(); };
  document.querySelectorAll("[data-br]").forEach(el => el.onclick = () => { dirBranch = el.dataset.br; render(); });
};

// ===== ROLNIK =====
function farmPicker() {
  return `<div class="who"><label style="white-space:nowrap">Jestem:</label>
    <select id="pickFarm">${S.farms.map(f => `<option value="${f.id}" ${f.id === S.farmId ? "selected" : ""}>${esc(f.name)} (${esc(f.gmina)})</option>`).join("")}</select></div>`;
}
const bindFarm = () => { const p = $("#pickFarm"); if (p) p.onchange = e => { S.farmId = e.target.value; save(); render(); }; };

VIEWS.farm_near = () => {
  const me = farm(S.farmId);
  const open = S.orders.filter(o => o.status === "open" && me.products.includes(o.product))
    .map(o => ({ o, d: km(buyer(o.firmId), me), my: o.offers.find(x => x.farmId === me.id) }))
    .filter(x => x.d <= x.o.radius).sort((a, b) => (b.my?.status === "invited") - (a.my?.status === "invited") || a.d - b.d);
  const inv = open.filter(x => x.my && x.my.status === "invited").length;
  return farmPicker() + (inv ? `<div class="notif">🔔 Masz <b>${inv}</b> ${inv === 1 ? "zaproszenie" : "zaproszenia"} do dostawy.</div>` : "") +
    `<h2>Zamówienia w okolicy</h2>` +
    (open.length ? open.map(({ o, d, my }) => {
      const p = prod(o.product), left = Math.max(0, o.qty - offeredQty(o)), b = buyer(o.firmId);
      const def = my ? my.qty : Math.min(me.available, left || me.available);
      return `<div class="card"><div class="switch"><b>${p.icon} ${t1(o.qty)} t · ${esc(p.name)}</b>${my ? `<span class="badge ${my.status === "invited" ? "gold" : ""}">${{ invited: "zaproszenie", offered: "zgłoszono", accepted: "przyjęte" }[my.status]}</span>` : ""}</div>
        <div class="muted">${esc(b.name)} · ${t1(d)} km · do ${fmtDate(o.deadline)}</div>
        <div class="muted">${t1(o.price)} zł/kg · brakuje jeszcze <b>${t1(left)} t</b></div>
        ${!my || my.status === "invited" ? `<div class="row2" style="margin-top:8px"><input type="number" step="0.1" min="0.1" id="q_${o.id}" value="${t1(def).replace(",", ".")}" style="margin:0">
          <button class="btn" data-offer="${o.id}">Dostarczę (t)</button></div>
          <div class="note">= ${fmt(def * 1000 * o.price)} zł dla Twojego gospodarstwa</div>` : ""}
      </div>`;
    }).join("") : `<div class="card muted">Brak otwartych zamówień w Twojej okolicy. Dostaniesz powiadomienie, gdy się pojawią.</div>`);
};
AFTER.farm_near = () => {
  bindFarm();
  document.querySelectorAll("[data-offer]").forEach(el => el.onclick = () => {
    const o = order(el.dataset.offer), me = farm(S.farmId);
    const q = Math.min(+$("#q_" + o.id).value || 0, me.available);
    if (!(q > 0)) return toast("Podaj ilość (masz " + t1(me.available) + " t)");
    let my = o.offers.find(x => x.farmId === me.id);
    if (!my) { my = { farmId: me.id, qty: q, status: "offered" }; o.offers.push(my); } else { my.qty = q; my.status = "offered"; }
    log(`${me.name} zgłosił ${t1(q)} t dla ${buyer(o.firmId).name}`);
    save(); render(); toast("✅ Zgłoszenie wysłane do firmy");
  });
};

VIEWS.farm_mine = () => {
  const me = farm(S.farmId);
  const mine = S.orders.map(o => ({ o, x: o.offers.find(y => y.farmId === me.id) })).filter(z => z.x && z.x.status !== "invited");
  const earned = mine.filter(z => z.o.status === "done").reduce((s, z) => s + z.x.qty * 1000 * z.o.price, 0);
  return farmPicker() + `<div class="hero"><div class="l">sprzedane bezpośrednio lokalnym firmom</div><div class="v">${fmt(earned)} zł</div></div>
    <h2>Moje dostawy</h2>` + (mine.length ? mine.map(({ o, x }) => `<div class="card">
      <div class="switch"><b>${prod(o.product).icon} ${t1(x.qty)} t → ${esc(buyer(o.firmId).name)}</b>${o.status === "open" ? `<span class="badge gold">${x.status === "accepted" ? "przyjęte" : "czeka"}</span>` : statusTag(o.status)}</div>
      <div class="muted">do ${fmtDate(o.deadline)} · ${fmt(x.qty * 1000 * o.price)} zł</div></div>`).join("")
    : `<div class="card muted">Jeszcze nic. Zgłoś się do zamówienia w zakładce 🔔.</div>`);
};
AFTER.farm_mine = bindFarm;

VIEWS.farm_profile = () => {
  const me = farm(S.farmId);
  return farmPicker() + `<h2>Profil gospodarstwa</h2><div class="card">
    <div class="title"><b>${esc(me.name)}</b></div><div class="muted">gmina ${esc(me.gmina)} · ${me.ha} ha · ${me.online ? "w aplikacji" : "profil prowadzi opiekun KCPiI"}</div>
    <label style="margin-top:10px;display:block">Mogę sprzedać w sezonie (t)</label>
    <input id="pAvail" type="number" step="0.5" min="0" value="${me.available}">
    <label>Uprawiam</label>
    <div class="chips">${Object.entries(DATA.products).map(([id, p]) => `<span class="chip ${me.products.includes(id) ? "active" : ""}" data-p="${id}">${p.icon} ${esc(p.name)}</span>`).join("")}</div>
    <button class="btn block" id="pSave">Zapisz</button></div>
    <div class="note">Rolników nie ma w KRS/CEIDG, dlatego profil może założyć opiekun sieci z KCPiI albo doradca LODR podczas wizyty.</div>`;
};
AFTER.farm_profile = () => {
  bindFarm();
  const me = farm(S.farmId);
  document.querySelectorAll("[data-p]").forEach(el => el.onclick = () => {
    const id = el.dataset.p; me.products = me.products.includes(id) ? me.products.filter(x => x !== id) : [...me.products, id]; render();
  });
  $("#pSave").onclick = () => { me.available = Math.max(0, +$("#pAvail").value || 0); save(); toast("Zapisano profil"); };
};

// ===== KCPiI / MIASTO =====
VIEWS.city_panel = () => {
  const s = stats(), T = DATA.targets;
  const conv = s.meetings ? s.deals / s.meetings : 0;
  const bar = (v, t) => `<div class="bar"><div style="width:${Math.min(100, v / t * 100)}%"></div></div>`;
  return `<div class="hero"><div class="l">zostało w powiecie dzięki giełdzie</div><div class="v">${fmt(s.zl)} zł</div>
      <div class="note" style="color:#fff">${t1(s.tons)} t owoców sprzedanych lokalnie · ok. ${fmt(s.margin)} zł marży zostało u rolników (szacunek)</div></div>
    <div class="kpis">
      <div class="kpi"><div class="v">${s.firms}</div><div class="l">firm w sieci (cel ${T.firms})</div>${bar(s.firms, T.firms)}</div>
      <div class="kpi"><div class="v">${s.farms}</div><div class="l">gospodarstw</div></div>
      <div class="kpi"><div class="v">${s.meetings}</div><div class="l">kontaktów firma–dostawca (cel ${T.meetings})</div>${bar(s.meetings, T.meetings)}</div>
      <div class="kpi"><div class="v">${s.deals}</div><div class="l">potwierdzonych transakcji</div></div>
      <div class="kpi"><div class="v">${Math.round(conv * 100)}%</div><div class="l">kontaktów kończy się umową (cel ${Math.round(T.conversion * 100)}%)</div>${bar(conv, T.conversion)}</div>
      <div class="kpi"><div class="v">${s.avgKm == null ? "–" : t1(s.avgKm) + " km"}</div><div class="l">średnia odległość dostawy</div></div>
    </div>
    <h3>Ostatnie zdarzenia</h3>
    <div class="card history">${S.log.slice(0, 8).map(l => `<div class="list-item"><div class="grow"><div class="title">${esc(l.t)}</div><div class="muted">${esc(l.when)}</div></div></div>`).join("")}</div>
    <div class="note">Liczby startowe to dane demonstracyjne. Cele roku 1 to szacunek. Transakcja liczy się dopiero po potwierdzeniu odbioru przez obie strony.</div>`;
};

VIEWS.city_map = () => `<h2>Kto z kim handluje</h2><div id="cmap"></div>
  <div class="muted">🏭 kupujący · 🌱 gospodarstwa (szare: bez aplikacji) · linie: potwierdzone dostawy</div>`;
AFTER.city_map = () => {
  if (typeof L === "undefined") { $("#cmap").innerHTML = '<div class="muted" style="padding:20px">Mapa potrzebuje internetu.</div>'; return; }
  const m = L.map("cmap").setView(DATA.center, 10);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap" }).addTo(m);
  const icon = (e, grey) => L.divIcon({ html: `<div style="font-size:22px;${grey ? "filter:grayscale(1);opacity:.6" : ""}">${e}</div>`, className: "", iconSize: [24, 24] });
  DATA.buyers.forEach(b => L.marker([b.lat, b.lng], { icon: icon("🏭") }).addTo(m).bindPopup(esc(b.name)));
  S.farms.forEach(f => L.marker([f.lat, f.lng], { icon: icon("🌱", !f.online) }).addTo(m).bindPopup(`${esc(f.name)}<br>${t1(f.available)} t`));
  S.orders.filter(o => o.status !== "open").forEach(o => accepted(o).forEach(x => {
    const b = buyer(o.firmId), f = farm(x.farmId);
    L.polyline([[f.lat, f.lng], [b.lat, b.lng]], { color: o.status === "done" ? "#b0174f" : "#1d4f9a", weight: 2 + x.qty }).addTo(m);
  }));
};

VIEWS.city_agent = () => {
  const off = S.farms.filter(f => !f.online);
  return `<h2>Opiekun sieci (KCPiI)</h2>
  <div class="card"><b>Do odwiedzenia</b><div class="muted">Gospodarstwa bez aplikacji. Opiekun dzwoni, gdy jest dla nich zamówienie.</div>
    ${off.map(f => `<div class="list-item"><div class="ico">📞</div><div class="grow"><div class="title">${esc(f.name)}</div><div class="muted">${esc(f.gmina)} · ${t1(f.available)} t</div></div>
      <button class="btn small ghost" data-online="${f.id}">Założono konto</button></div>`).join("") || '<div class="muted">Wszyscy są w aplikacji 🎉</div>'}</div>
  <div class="card"><b>Dodaj podmiot do sieci</b>
    <label>Rodzaj</label><select id="aKind"><option value="gospodarstwo">🌱 Gospodarstwo</option><option value="firma">🏭 Firma</option></select>
    <label>Nazwa</label><input id="aName" placeholder="np. Gospodarstwo w Urzędowie">
    <label>Skąd (kanał dotarcia)</label><select id="aSrc"><option>wizyta opiekuna</option><option>doradca LODR</option><option>LGD</option><option>Dni przedsiębiorczości KCPiI</option><option>import z CEIDG/KRS</option></select>
    <button class="btn block" id="aGo">Dodaj</button></div>
  ${S.onboarded.length ? `<div class="card">${S.onboarded.map(x => `<div class="list-item"><div class="ico">${x.kind === "firma" ? "🏭" : "🌱"}</div><div class="grow"><div class="title">${esc(x.name)}</div><div class="muted">${esc(x.src)}</div></div></div>`).join("")}</div>` : ""}`;
};
AFTER.city_agent = () => {
  document.querySelectorAll("[data-online]").forEach(el => el.onclick = () => {
    const f = farm(el.dataset.online); f.online = true; log(`Opiekun założył konto: ${f.name}`); save(); render(); toast("Gospodarstwo jest już w aplikacji");
  });
  $("#aGo").onclick = () => {
    const name = $("#aName").value.trim(); if (!name) return toast("Podaj nazwę");
    S.onboarded.unshift({ kind: $("#aKind").value, name, src: $("#aSrc").value });
    log(`Nowy w sieci: ${name} (${$("#aSrc").value})`); save(); render(); toast("Dodano do sieci");
  };
};

// ---------- Start ----------
$("#brand").textContent = DATA.appName;
$("#slogan").textContent = DATA.slogan;
$("#roles").onclick = e => { const r = e.target.closest("button"); if (!r) return; S.role = r.dataset.role; tab = null; S.openOrderId = null; save(); render(); };
$("#tabs").onclick = e => { const b = e.target.closest("button"); if (!b) return; tab = b.dataset.tab; S.openOrderId = null; render(); };
$("#reset").onclick = async () => {
  if (!confirm("Zresetować dane demo?")) return;
  S = freshState(); tab = null;
  if (SYNC.on) { try { await fetch("/api/reset", { method: "POST" }); } catch {} }
  save(); render(); toast("Demo zresetowane");
};
const hashRole = location.hash.replace("#", "");
if (TABS[hashRole]) S.role = hashRole;
render();
startSync();
