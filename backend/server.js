// Kraśnik Razem: backend giełdy współpracy (KRAS/HACK 2026, wyzwanie 01)
// Node >= 22.5, bez zależności:  node server.js  [port]
// Kontrakt API dla frontendu: API.md
import http from "node:http";
import os from "node:os";
import { randomUUID } from "node:crypto";
import { db, reset, PRODUCTS, BRANZE, CONFIG } from "./db.js";

const PORT = +(process.argv[2] || process.env.PORT || 8080);
const VERSION = "1.0.0";

// ---------- narzędzia ----------
class HttpError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const fail = (code, msg) => { throw new HttpError(code, msg); };
const newId = p => p + randomUUID().slice(0, 8);
const r1 = n => Math.round(n * 10) / 10;
const r2 = n => Math.round(n * 100) / 100;
const arr = s => { try { return JSON.parse(s || "[]"); } catch { return []; } };
const norm = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l");

function km(a, b) {
  const R = 6371, rad = x => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return r1(2 * R * Math.asin(Math.sqrt(h)));
}

const firmOut = f => f && ({
  ...f, pkd: arr(f.pkd), branze: arr(f.branze), products: arr(f.products),
  online: !!f.online, verified: !!f.verified, demo: !!f.demo,
});
const getFirm = id => firmOut(db.prepare("SELECT * FROM firms WHERE id = ?").get(id));
const mustFirm = id => getFirm(id) || fail(404, `Nie ma firmy ${id}`);
const getOrder = id => db.prepare("SELECT * FROM orders WHERE id = ?").get(id) || fail(404, `Nie ma zamówienia ${id}`);
const offersOf = orderId => db.prepare("SELECT * FROM offers WHERE orderId = ? ORDER BY created").all(orderId);
const log = text => db.prepare("INSERT INTO log (text) VALUES (?)").run(text);

function tx(fn) {
  db.exec("BEGIN");
  try { const r = fn(); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; }
}

// wartość zamówienia w zł dla danej ilości
const valueOf = (o, qty) => qty * (PRODUCTS[o.product]?.factor ?? 1) * o.price;

// Czy firma pasuje do zamówienia (produkt albo branża)
function matches(firm, o) {
  if (firm.id === o.buyerId) return false;
  if (o.product) return firm.products.includes(o.product);
  return !!o.branza && firm.branze.includes(o.branza);
}

// ---------- agregacja: proponowany zestaw dostawców ----------
function suggest(o) {
  const buyer = mustFirm(o.buyerId);
  const offers = offersOf(o.id);
  const taken = new Set(offers.map(x => x.firmId));
  const counted = offers.filter(x => x.status !== "rejected").reduce((s, x) => s + x.qty, 0);
  let left = r2(o.qty - counted);
  const cands = db.prepare("SELECT * FROM firms WHERE type != 'buyer'").all().map(firmOut)
    .filter(f => matches(f, o) && !taken.has(f.id))
    .map(f => ({ f, km: km(buyer, f) }))
    .filter(c => c.km <= o.radius)
    .sort((a, b) => a.km - b.km);
  const set = [];
  for (const c of cands) {
    if (left <= 0) break;
    if (o.product) {
      if (c.f.available <= 0) continue;
      const q = r2(Math.min(c.f.available, left));
      set.push({ firmId: c.f.id, name: c.f.name, gmina: c.f.gmina, km: c.km, qty: q, online: c.f.online });
      left = r2(left - q);
    } else {
      set.push({ firmId: c.f.id, name: c.f.name, gmina: c.f.gmina, km: c.km, qty: o.qty, online: c.f.online });
    }
  }
  if (!o.product) left = set.length ? 0 : o.qty;
  return { set, missing: Math.max(0, left), candidates: cands.length };
}

function orderDetail(o, viewer) {
  const buyer = mustFirm(o.buyerId);
  const offers = offersOf(o.id).map(x => {
    const f = getFirm(x.firmId);
    return { ...x, name: f.name, gmina: f.gmina, online: f.online, km: km(buyer, f), value: r2(valueOf(o, x.qty)) };
  });
  const sum = st => r2(offers.filter(x => st.includes(x.status)).reduce((s, x) => s + x.qty, 0));
  const acceptedQty = sum(["accepted"]);
  const value = valueOf(o, acceptedQty);
  const p = PRODUCTS[o.product];
  const out = {
    ...o, buyer: { id: buyer.id, name: buyer.name, place: buyer.place, lat: buyer.lat, lng: buyer.lng },
    productInfo: p ? { key: o.product, ...p } : null,
    offers,
    totals: {
      invited: sum(["invited"]), offered: sum(["offered"]), accepted: acceptedQty,
      covered: sum(["offered", "accepted"]), value: r2(value),
      fee: r2(value * CONFIG.feeRate),
      // Ile więcej zostaje u rolników niż przy sprzedaży przez skup (marża skupu minus prowizja), tylko produkty rolne
      extraForSuppliers: p ? r2(acceptedQty * p.factor * CONFIG.marginPerKg - value * CONFIG.feeRate) : null,
    },
  };
  if (["open", "negotiation"].includes(o.status)) out.suggestion = suggest(o);
  if (viewer) out.myOffer = offers.find(x => x.firmId === viewer) || null;
  return out;
}

function notify(firmId, orderId, text) {
  const f = getFirm(firmId);
  const ins = db.prepare("INSERT INTO notifications (id,firmId,orderId,channel,text) VALUES (?,?,?,?,?)");
  if (!f.online) { ins.run(newId("n"), firmId, orderId, "opiekun", text); return; } // zadzwoni opiekun sieci z KCPiI
  ins.run(newId("n"), firmId, orderId, "app", text);
  if (f.phone) ins.run(newId("n"), firmId, orderId, "sms", text); // SMS: tylko zapis (bramka SMS niepodłączona)
}

// ---------- SSE: powiadomienia o zmianach dla wielu urządzeń ----------
const clients = new Set();
function broadcast(entity, id) {
  const msg = `event: change\ndata: ${JSON.stringify({ entity, id, at: Date.now() })}\n\n`;
  for (const res of clients) res.write(msg);
}
setInterval(() => { for (const res of clients) res.write(": ping\n\n"); }, 25000).unref();

// ---------- trasy ----------
const routes = [];
const route = (method, path, fn) => {
  const keys = [];
  const re = new RegExp("^" + path.replace(/:(\w+)/g, (_, k) => (keys.push(k), "([^/]+)")) + "/?$");
  routes.push({ method, re, keys, fn });
};

function actor(req) {
  const id = req.headers["x-firm-id"];
  if (!id) fail(401, "Brak nagłówka X-Firm-Id (kto wykonuje akcję)");
  return mustFirm(id);
}
const isCaretaker = req => ["opiekun", "admin"].includes(req.headers["x-role"]);
function needCaretaker(req) { if (!isCaretaker(req)) fail(403, "Tylko opiekun sieci (nagłówek X-Role: opiekun)"); }

route("GET", "/", () => ({ name: "Kraśnik Razem API", version: VERSION, docs: "API.md", health: "/api/health" }));
route("GET", "/api/health", () => ({ ok: true, version: VERSION, time: new Date().toISOString(), clients: clients.size }));
route("GET", "/api/meta", () => ({
  config: CONFIG, products: PRODUCTS, branze: BRANZE,
  orderStatuses: ["open", "negotiation", "confirmed", "done", "cancelled"],
  offerStatuses: ["invited", "offered", "accepted", "rejected"],
}));

// --- firmy ---
route("GET", "/api/firms", ({ query }) => {
  let list = db.prepare("SELECT * FROM firms ORDER BY name").all().map(firmOut);
  if (query.type) list = list.filter(f => f.type === query.type);
  if (query.branza) list = list.filter(f => f.branze.includes(query.branza));
  if (query.product) list = list.filter(f => f.products.includes(query.product));
  if (query.q) { const q = norm(query.q); list = list.filter(f => norm(f.name + " " + (f.offer || "") + " " + f.gmina).includes(q)); }
  let origin = null;
  if (query.near) origin = mustFirm(query.near);
  else if (query.lat && query.lng) origin = { lat: +query.lat, lng: +query.lng };
  if (origin) {
    list = list.map(f => ({ ...f, km: km(origin, f) })).filter(f => f.id !== query.near);
    if (query.radius) list = list.filter(f => f.km <= +query.radius);
    list.sort((a, b) => a.km - b.km);
  }
  return list;
});
route("GET", "/api/firms/:id", ({ params }) => {
  const f = mustFirm(params.id);
  const rt = db.prepare("SELECT AVG(stars) avg, COUNT(*) n FROM ratings WHERE toId = ?").get(f.id);
  const deals = db.prepare(`SELECT COUNT(DISTINCT o.id) n FROM orders o LEFT JOIN offers x ON x.orderId = o.id
    WHERE o.status = 'done' AND (o.buyerId = ? OR (x.firmId = ? AND x.status = 'accepted'))`).get(f.id, f.id).n;
  return { ...f, rating: rt.n ? { avg: r1(rt.avg), count: rt.n } : null, deals };
});
const FIRM_FIELDS = ["name", "place", "gmina", "lat", "lng", "nip", "regon", "krs", "offer", "ha", "available", "phone", "email"];
const JSON_FIELDS = ["pkd", "branze", "products"];
route("POST", "/api/firms", ({ body, req }) => {
  if (!["farm", "buyer", "service"].includes(body.type)) fail(400, "type: farm | buyer | service");
  if (!body.name || typeof body.lat !== "number" || typeof body.lng !== "number") fail(400, "Wymagane: name, lat, lng");
  const id = newId(body.type === "farm" ? "g" : body.type === "buyer" ? "b" : "s");
  db.prepare(`INSERT INTO firms (id,type,name,place,gmina,lat,lng,nip,regon,krs,pkd,branze,products,offer,ha,available,online,phone,email,verified)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    id, body.type, body.name, body.place ?? null, body.gmina ?? null, body.lat, body.lng, body.nip ?? null, body.regon ?? null,
    body.krs ?? null, JSON.stringify(body.pkd ?? []), JSON.stringify(body.branze ?? []), JSON.stringify(body.products ?? []),
    body.offer ?? null, body.ha ?? null, body.available ?? 0, body.online === false ? 0 : 1, body.phone ?? null, body.email ?? null,
    isCaretaker(req) && body.verified ? 1 : 0);
  log(`Nowy profil w sieci (${body.type === "farm" ? "gospodarstwo" : "firma"}, ${body.gmina || "powiat"})`);
  broadcast("firm", id);
  return [201, getFirm(id)];
});
route("PATCH", "/api/firms/:id", ({ params, body, req }) => {
  const f = mustFirm(params.id);
  if (!isCaretaker(req) && req.headers["x-firm-id"] !== f.id) fail(403, "Profil edytuje sama firma albo opiekun sieci");
  const sets = [], vals = [];
  for (const k of FIRM_FIELDS) if (k in body) { sets.push(`${k} = ?`); vals.push(body[k]); }
  for (const k of JSON_FIELDS) if (k in body) { sets.push(`${k} = ?`); vals.push(JSON.stringify(body[k])); }
  if ("online" in body) { sets.push("online = ?"); vals.push(body.online ? 1 : 0); }
  if ("verified" in body) { if (!isCaretaker(req)) fail(403, "Weryfikuje tylko opiekun sieci"); sets.push("verified = ?"); vals.push(body.verified ? 1 : 0); }
  if (!sets.length) fail(400, "Brak pól do zmiany");
  db.prepare(`UPDATE firms SET ${sets.join(", ")} WHERE id = ?`).run(...vals, f.id);
  broadcast("firm", f.id);
  return getFirm(f.id);
});

// --- zamówienia ---
route("GET", "/api/orders", ({ query }) => {
  let list = db.prepare("SELECT * FROM orders ORDER BY created DESC").all();
  if (query.status) { const s = query.status.split(","); list = list.filter(o => s.includes(o.status)); }
  if (query.buyerId) list = list.filter(o => o.buyerId === query.buyerId);
  if (query.forFirm) { // zamówienia, na które ta firma/rolnik może odpowiedzieć
    const me = mustFirm(query.forFirm);
    const mine = new Set(db.prepare("SELECT orderId FROM offers WHERE firmId = ?").all(me.id).map(x => x.orderId));
    list = list.filter(o => mine.has(o.id) ||
      (["open", "negotiation"].includes(o.status) && matches(me, o) && km(mustFirm(o.buyerId), me) <= o.radius));
    return list.map(o => orderDetail(o, me.id));
  }
  return list.map(o => orderDetail(o));
});
route("POST", "/api/orders", ({ body, req }) => {
  const buyer = actor(req);
  const p = body.product ? PRODUCTS[body.product] || fail(400, `Nieznany produkt ${body.product}`) : null;
  if (!p && (!body.title || !body.branza)) fail(400, "Podaj product albo title + branza");
  if (!(body.qty > 0)) fail(400, "qty musi być > 0");
  const id = newId("o");
  const o = {
    id, buyerId: buyer.id, product: body.product ?? null, title: body.title ?? p.name, branza: body.branza ?? p?.branza ?? null,
    qty: +body.qty, unit: p ? p.unit : body.unit ?? "usługa", price: +(body.price ?? p?.price ?? 0),
    deadline: body.deadline ?? null, radius: +(body.radius ?? 25),
    requirements: body.requirements ?? null, pickup: body.pickup ?? null, transport: body.transport ?? null,
  };
  db.prepare(`INSERT INTO orders (id,buyerId,product,title,branza,qty,unit,price,deadline,radius,requirements,pickup,transport)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(o.id, o.buyerId, o.product, o.title, o.branza, o.qty, o.unit, o.price,
    o.deadline, o.radius, o.requirements, o.pickup, o.transport);
  // automatyczne dopasowanie: powiadom pasujące firmy w promieniu
  const near = db.prepare("SELECT * FROM firms WHERE type != 'buyer'").all().map(firmOut)
    .filter(f => matches(f, o) && km(buyer, f) <= o.radius);
  for (const f of near) notify(f.id, id, `Nowe zamówienie w okolicy: ${o.qty} ${o.unit} · ${o.title}${o.deadline ? " do " + o.deadline : ""}`);
  log(`Nowe zamówienie: ${o.qty} ${o.unit} · ${o.title} (powiadomiono ${near.length})`);
  broadcast("order", id);
  return [201, { ...orderDetail(getOrder(id)), notified: near.length }];
});
route("GET", "/api/orders/:id", ({ params, query }) => orderDetail(getOrder(params.id), query.as));
route("GET", "/api/orders/:id/suggest", ({ params }) => suggest(getOrder(params.id)));

route("POST", "/api/orders/:id/invite", ({ params, body, req }) => {
  const o = getOrder(params.id);
  if (actor(req).id !== o.buyerId) fail(403, "Zaprasza tylko zamawiający");
  if (!["open", "negotiation"].includes(o.status)) fail(409, "Zamówienie nie jest otwarte");
  const sug = suggest(o).set;
  const pick = body.firmIds ? sug.filter(s => body.firmIds.includes(s.firmId)) : sug;
  tx(() => {
    for (const s of pick) {
      db.prepare("INSERT OR IGNORE INTO offers (id,orderId,firmId,qty,status) VALUES (?,?,?,?, 'invited')").run(newId("x"), o.id, s.firmId, s.qty);
      notify(s.firmId, o.id, `Zaproszenie: ${o.title}, proponowana ilość ${s.qty} ${o.unit}`);
    }
  });
  log(`Zaproszenia do zamówienia: ${pick.length}`);
  broadcast("order", o.id);
  return orderDetail(getOrder(o.id));
});

route("POST", "/api/orders/:id/offers", ({ params, body, req }) => {
  const o = getOrder(params.id), me = actor(req);
  if (!["open", "negotiation"].includes(o.status)) fail(409, "Zamówienie nie przyjmuje zgłoszeń");
  if (!matches(me, o)) fail(403, "Ta firma nie oferuje tego produktu ani branży");
  const qty = +body.qty;
  if (!(qty > 0)) fail(400, "qty musi być > 0");
  if (o.product && qty > me.available + 1e-9) fail(409, `Dostępne tylko ${me.available} ${o.unit}`);
  tx(() => {
    const ex = db.prepare("SELECT * FROM offers WHERE orderId = ? AND firmId = ?").get(o.id, me.id);
    if (ex?.status === "accepted") fail(409, "Zgłoszenie już przyjęte");
    if (ex) db.prepare("UPDATE offers SET qty = ?, status = 'offered' WHERE id = ?").run(qty, ex.id);
    else db.prepare("INSERT INTO offers (id,orderId,firmId,qty,status) VALUES (?,?,?,?, 'offered')").run(newId("x"), o.id, me.id, qty);
    if (o.status === "open") db.prepare("UPDATE orders SET status = 'negotiation' WHERE id = ?").run(o.id);
    notify(o.buyerId, o.id, `${me.name} zgłasza ${qty} ${o.unit} do zamówienia: ${o.title}`);
  });
  broadcast("order", o.id);
  return orderDetail(getOrder(o.id), me.id);
});

function offerAction(status) {
  return ({ params, req }) => {
    const x = db.prepare("SELECT * FROM offers WHERE id = ?").get(params.id) || fail(404, "Nie ma zgłoszenia");
    const o = getOrder(x.orderId);
    if (actor(req).id !== o.buyerId) fail(403, "Decyduje zamawiający");
    if (!["open", "negotiation"].includes(o.status)) fail(409, "Zamówienie jest już zamknięte");
    if (x.status !== "offered" && !(status === "rejected" && x.status === "invited")) fail(409, `Nie można zmienić zgłoszenia o statusie ${x.status}`);
    db.prepare("UPDATE offers SET status = ? WHERE id = ?").run(status, x.id);
    notify(x.firmId, o.id, status === "accepted" ? `Twoje zgłoszenie (${x.qty} ${o.unit}) zostało przyjęte: ${o.title}` : `Zgłoszenie odrzucone: ${o.title}`);
    broadcast("order", o.id);
    return orderDetail(getOrder(o.id));
  };
}
route("POST", "/api/offers/:id/accept", offerAction("accepted"));
route("POST", "/api/offers/:id/reject", offerAction("rejected"));

route("POST", "/api/orders/:id/confirm", ({ params, req }) => {
  const o = getOrder(params.id);
  if (actor(req).id !== o.buyerId) fail(403, "Umowę potwierdza zamawiający");
  if (!["open", "negotiation"].includes(o.status)) fail(409, "Zamówienie nie jest otwarte");
  const acc = offersOf(o.id).filter(x => x.status === "accepted");
  if (!acc.length) fail(409, "Najpierw przyjmij co najmniej jedno zgłoszenie");
  tx(() => {
    db.prepare("UPDATE offers SET status = 'rejected' WHERE orderId = ? AND status != 'accepted'").run(o.id);
    if (o.product) for (const x of acc) db.prepare("UPDATE firms SET available = MAX(0, available - ?) WHERE id = ?").run(x.qty, x.firmId);
    db.prepare("UPDATE orders SET status = 'confirmed', confirmedAt = datetime('now') WHERE id = ?").run(o.id);
    for (const x of acc) notify(x.firmId, o.id, `Umowa potwierdzona: ${x.qty} ${o.unit} · ${o.title}`);
  });
  const q = acc.reduce((s, x) => s + x.qty, 0);
  log(`Umowa: ${acc.length} ${acc.length === 1 ? "dostawca" : "dostawców"}, ${r2(q)} ${o.unit} · ${o.title}`);
  broadcast("order", o.id);
  return orderDetail(getOrder(o.id));
});
route("POST", "/api/orders/:id/done", ({ params, req }) => {
  const o = getOrder(params.id);
  if (actor(req).id !== o.buyerId) fail(403, "Odbiór potwierdza zamawiający");
  if (o.status !== "confirmed") fail(409, "Najpierw potwierdź umowę");
  db.prepare("UPDATE orders SET status = 'done', doneAt = datetime('now') WHERE id = ?").run(o.id);
  const d = orderDetail(getOrder(o.id));
  for (const x of d.offers) notify(x.firmId, o.id, `Odbiór zrealizowany: ${o.title}. Oceń współpracę.`);
  log(`Zrealizowano: ${Math.round(d.totals.value).toLocaleString("pl-PL")} zł zostało w powiecie`);
  broadcast("order", o.id);
  return d;
});
route("POST", "/api/orders/:id/cancel", ({ params, req }) => {
  const o = getOrder(params.id);
  if (actor(req).id !== o.buyerId && !isCaretaker(req)) fail(403, "Anuluje zamawiający");
  if (["done", "cancelled"].includes(o.status)) fail(409, "Zamówienie jest już zamknięte");
  tx(() => {
    if (o.status === "confirmed" && o.product) // zwróć dostępność gospodarstwom
      for (const x of offersOf(o.id).filter(x => x.status === "accepted"))
        db.prepare("UPDATE firms SET available = available + ? WHERE id = ?").run(x.qty, x.firmId);
    db.prepare("UPDATE orders SET status = 'cancelled' WHERE id = ?").run(o.id);
    for (const x of offersOf(o.id)) notify(x.firmId, o.id, `Zamówienie anulowane: ${o.title}`);
  });
  broadcast("order", o.id);
  return orderDetail(getOrder(o.id));
});
route("POST", "/api/orders/:id/ratings", ({ params, body, req }) => {
  const o = getOrder(params.id), me = actor(req);
  if (o.status !== "done") fail(409, "Ocenić można po realizacji");
  const parties = [o.buyerId, ...offersOf(o.id).filter(x => x.status === "accepted").map(x => x.firmId)];
  if (!parties.includes(me.id) || !parties.includes(body.toId) || me.id === body.toId) fail(403, "Oceniają tylko strony umowy");
  const stars = Math.round(+body.stars);
  if (!(stars >= 1 && stars <= 5)) fail(400, "stars: 1–5");
  db.prepare(`INSERT INTO ratings (id,orderId,fromId,toId,stars,comment) VALUES (?,?,?,?,?,?)
    ON CONFLICT (orderId,fromId,toId) DO UPDATE SET stars = excluded.stars, comment = excluded.comment`)
    .run(newId("r"), o.id, me.id, body.toId, stars, body.comment ?? null);
  broadcast("firm", body.toId);
  return [201, { ok: true }];
});
// Przycisk demo: wszyscy zaproszeni odpowiadają zaproponowaną ilością
route("POST", "/api/demo/orders/:id/respond", ({ params }) => {
  const o = getOrder(params.id);
  const inv = offersOf(o.id).filter(x => x.status === "invited");
  tx(() => {
    for (const x of inv) {
      db.prepare("UPDATE offers SET status = 'offered' WHERE id = ?").run(x.id);
      notify(o.buyerId, o.id, `${getFirm(x.firmId).name} zgłasza ${x.qty} ${o.unit}`);
    }
    if (inv.length && o.status === "open") db.prepare("UPDATE orders SET status = 'negotiation' WHERE id = ?").run(o.id);
  });
  broadcast("order", o.id);
  return orderDetail(getOrder(o.id));
});

// --- powiadomienia i opiekun sieci ---
route("GET", "/api/notifications", ({ query, req }) => {
  const id = query.firmId || req.headers["x-firm-id"] || fail(400, "Podaj firmId");
  const rows = db.prepare("SELECT * FROM notifications WHERE firmId = ? ORDER BY created DESC, rowid DESC LIMIT 100").all(id);
  return { unread: rows.filter(n => !n.read).length, items: rows.map(n => ({ ...n, read: !!n.read })) };
});
route("POST", "/api/notifications/:id/read", ({ params }) => {
  db.prepare("UPDATE notifications SET read = 1 WHERE id = ?").run(params.id);
  return { ok: true };
});
route("GET", "/api/caretaker/tasks", () =>
  db.prepare(`SELECT n.*, f.name, f.gmina, f.phone FROM notifications n JOIN firms f ON f.id = n.firmId
    WHERE n.channel = 'opiekun' AND n.read = 0 ORDER BY n.created`).all());
route("POST", "/api/caretaker/tasks/:id/done", ({ params, body, req }) => {
  needCaretaker(req);
  const n = db.prepare("SELECT * FROM notifications WHERE id = ? AND channel = 'opiekun'").get(params.id) || fail(404, "Nie ma zadania");
  tx(() => {
    db.prepare("UPDATE notifications SET read = 1 WHERE id = ?").run(n.id);
    if (body.qty > 0 && n.orderId) { // opiekun wpisuje zgłoszenie w imieniu gospodarstwa bez aplikacji
      const o = getOrder(n.orderId), f = mustFirm(n.firmId);
      if (o.product && body.qty > f.available + 1e-9) fail(409, `Dostępne tylko ${f.available} ${o.unit}`);
      const ex = db.prepare("SELECT * FROM offers WHERE orderId = ? AND firmId = ?").get(o.id, f.id);
      if (ex) db.prepare("UPDATE offers SET qty = ?, status = 'offered' WHERE id = ?").run(+body.qty, ex.id);
      else db.prepare("INSERT INTO offers (id,orderId,firmId,qty,status) VALUES (?,?,?,?, 'offered')").run(newId("x"), o.id, f.id, +body.qty);
      if (o.status === "open") db.prepare("UPDATE orders SET status = 'negotiation' WHERE id = ?").run(o.id);
      notify(o.buyerId, o.id, `${f.name} (przez opiekuna KCPiI) zgłasza ${body.qty} ${o.unit}`);
    }
  });
  broadcast("order", n.orderId);
  return { ok: true };
});

// --- feed branżowy i wydarzenia ---
route("GET", "/api/feed", ({ query }) => {
  const want = query.branze ? query.branze.split(",") : null;
  const ok = b => !want || want.includes(b);
  const orders = db.prepare("SELECT * FROM orders WHERE status IN ('open','negotiation') ORDER BY created DESC").all()
    .filter(o => ok(o.branza)).map(o => ({ kind: "order", id: o.id, branza: o.branza, created: o.created,
      text: `${mustFirm(o.buyerId).name} szuka: ${o.qty} ${o.unit} · ${o.title}${o.deadline ? " do " + o.deadline : ""}` }));
  const posts = db.prepare("SELECT p.*, f.name author FROM posts p LEFT JOIN firms f ON f.id = p.firmId ORDER BY p.created DESC").all()
    .filter(p => ok(p.branza)).map(p => ({ ...p, author: p.author || "KCPiI" }));
  return [...orders, ...posts].sort((a, b) => (b.created > a.created ? 1 : -1));
});
route("POST", "/api/posts", ({ body, req }) => {
  const caretaker = isCaretaker(req);
  const me = caretaker && !req.headers["x-firm-id"] ? null : actor(req);
  if (!["info", "question", "event"].includes(body.kind)) fail(400, "kind: info | question | event");
  if (!body.text || !BRANZE.some(b => b.name === body.branza)) fail(400, "Wymagane: text i branza z /api/meta");
  if (body.kind === "event" && !caretaker) fail(403, "Wydarzenia dodaje KCPiI");
  const id = newId("p");
  db.prepare("INSERT INTO posts (id,firmId,branza,kind,text,date) VALUES (?,?,?,?,?,?)").run(id, me?.id ?? null, body.branza, body.kind, body.text, body.date ?? null);
  broadcast("post", id);
  return [201, { id }];
});
route("GET", "/api/events", () => db.prepare("SELECT * FROM posts WHERE kind = 'event' ORDER BY date").all());

// --- panel miasta: tylko dane zbiorcze ---
route("GET", "/api/stats", () => {
  const orders = db.prepare("SELECT * FROM orders").all();
  const done = orders.filter(o => o.status === "done");
  const offers = db.prepare("SELECT * FROM offers").all();
  const firmsById = Object.fromEntries(db.prepare("SELECT * FROM firms").all().map(f => [f.id, f]));
  let zl = 0, tons = 0, extra = 0, kmSum = 0, kmN = 0;
  const flows = {}, byProduct = {};
  for (const o of done) {
    const b = firmsById[o.buyerId];
    for (const x of offers.filter(x => x.orderId === o.id && x.status === "accepted")) {
      const f = firmsById[x.firmId], v = valueOf(o, x.qty), d = km(b, f);
      zl += v; kmSum += d; kmN++;
      if (o.unit === "t") tons += x.qty;
      if (PRODUCTS[o.product]) extra += x.qty * PRODUCTS[o.product].factor * CONFIG.marginPerKg - v * CONFIG.feeRate;
      const k = `${f.gmina}→${b.gmina}`;
      flows[k] ??= { from: f.gmina, to: b.gmina, fromLat: f.lat, fromLng: f.lng, toLat: b.lat, toLng: b.lng, qty: 0, value: 0 };
      flows[k].qty += x.qty; flows[k].value += v;
      byProduct[o.title] = (byProduct[o.title] || 0) + v;
    }
  }
  const contacts = new Set(offers.filter(x => x.status !== "invited").map(x => x.orderId + x.firmId)).size;
  const deals = done.length + orders.filter(o => o.status === "confirmed").length;
  const firms = Object.values(firmsById);
  const real = {
    zl: Math.round(zl), tons: r2(tons), deals, contacts,
    firms: firms.filter(f => f.type !== "farm").length, farms: firms.filter(f => f.type === "farm").length,
    extraForSuppliers: Math.round(extra), avgKm: kmN ? r1(kmSum / kmN) : null,
    openOrders: orders.filter(o => ["open", "negotiation"].includes(o.status)).length,
  };
  const B = CONFIG.baseline; // dane demonstracyjne startu panelu (nie są prawdziwe)
  const total = { zl: real.zl + B.zl, tons: r2(real.tons + B.tons), deals: real.deals + B.deals, contacts: real.contacts + B.contacts,
    firms: real.firms + B.firms, farms: real.farms + B.farms };
  total.conversion = total.contacts ? r2(total.deals / total.contacts) : 0;
  return {
    total, live: real, baseline: B, baselineNote: "baseline = dane demonstracyjne startu panelu, nie są prawdziwe",
    targets: CONFIG.targets,
    progress: { firms: r2((total.firms + total.farms) / CONFIG.targets.firms), contacts: r2(total.contacts / CONFIG.targets.contacts),
      conversion: r2(total.conversion / CONFIG.targets.conversion) },
    byProduct: Object.entries(byProduct).map(([name, value]) => ({ name, value: Math.round(value) })),
    flows: Object.values(flows).map(f => ({ ...f, qty: r2(f.qty), value: Math.round(f.value) })),
    log: db.prepare("SELECT text, created FROM log ORDER BY id DESC LIMIT 20").all(),
  };
});

// --- agent AI (reguły, bez modelu językowego) ---
route("GET", "/api/ai/gaps", () => {
  const out = [];
  for (const o of db.prepare("SELECT * FROM orders WHERE status IN ('open','negotiation')").all()) {
    const s = suggest(o);
    const covered = offersOf(o.id).filter(x => x.status !== "rejected").reduce((t, x) => t + x.qty, 0);
    if (s.missing > 0) out.push({ orderId: o.id, title: o.title, branza: o.branza, qty: o.qty, covered: r2(covered),
      missing: s.missing, radius: o.radius,
      advice: s.candidates ? `Zwiększ promień powyżej ${o.radius} km albo dopisz gospodarstwa przez opiekuna` : `W powiecie nikt nie oferuje: ${o.title}. Luka w łańcuchu dostaw` });
  }
  const counts = Object.fromEntries(BRANZE.map(b => [b.name, 0]));
  for (const f of db.prepare("SELECT branze FROM firms").all()) for (const b of arr(f.branze)) if (b in counts) counts[b]++;
  return { orders: out, emptyBranze: Object.entries(counts).filter(([, n]) => n === 0).map(([b]) => b), branzeCounts: counts };
});
const SYN = { malin: ["malina", "maliny", "malin"], transport: ["przewoz", "chlodnia", "tsl", "spedycja"], opakow: ["lubianki", "skrzynki", "palety", "opakowania"],
  ksiegow: ["rachunkowe", "faktury", "ksiegowosc"], serwis: ["naprawa", "maszyn", "mechanik"], druk: ["etykiety", "drukarnia", "poligrafia"], cnc: ["toczenie", "frezowanie", "obrobka", "metal"] };
route("GET", "/api/ai/search", ({ query }) => {
  const words = norm(query.q).split(/[^a-z0-9.]+/).filter(w => w.length > 2);
  if (!words.length) fail(400, "Podaj q, np. ?q=kto dostarczy maliny");
  const terms = new Set(words);
  for (const w of words) for (const [k, list] of Object.entries(SYN)) if (w.includes(k) || list.some(s => w.includes(s))) { terms.add(k); list.forEach(s => terms.add(s)); }
  const origin = query.near ? mustFirm(query.near) : query.lat ? { lat: +query.lat, lng: +query.lng } : { lat: CONFIG.center[0], lng: CONFIG.center[1] };
  return db.prepare("SELECT * FROM firms").all().map(firmOut).map(f => {
    const text = norm([f.name, f.offer, f.gmina, ...f.branze, ...f.pkd, ...f.products.map(p => PRODUCTS[p]?.name)].join(" "));
    const score = [...terms].filter(t => text.includes(t)).length;
    return { id: f.id, name: f.name, type: f.type, offer: f.offer, gmina: f.gmina, branze: f.branze, score, km: km(origin, f) };
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score || a.km - b.km).slice(0, 20);
});

// --- rejestry publiczne ---
route("GET", "/api/registry/krs/:krs", async ({ params }) => {
  const krs = params.krs.replace(/\D/g, "").padStart(10, "0");
  for (const rejestr of ["P", "S"]) {
    const r = await fetch(`https://api-krs.ms.gov.pl/api/krs/OdpisAktualny/${krs}?rejestr=${rejestr}&format=json`, { signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (!r) fail(502, "Brak połączenia z API KRS");
    if (r.status === 404) continue;
    if (!r.ok) fail(502, `API KRS: ${r.status}`);
    const d = (await r.json()).odpis?.dane;
    const a = d?.dzial1?.siedzibaIAdres?.adres || {};
    const pkd = d?.dzial3?.przedmiotDzialalnosci;
    const code = x => [x.kodDzial, x.kodKlasa, x.kodPodklasa].filter(Boolean).join(".");
    return {
      krs, rejestr, name: d?.dzial1?.danePodmiotu?.nazwa,
      nip: d?.dzial1?.danePodmiotu?.identyfikatory?.nip, regon: d?.dzial1?.danePodmiotu?.identyfikatory?.regon,
      address: [a.ulica, a.nrDomu, a.kodPocztowy, a.miejscowosc].filter(Boolean).join(" "),
      pkdMain: (pkd?.przedmiotPrzewazajacejDzialalnosci || []).map(x => ({ code: code(x), name: x.opis })),
      pkdOther: (pkd?.przedmiotPozostalejDzialalnosci || []).map(x => ({ code: code(x), name: x.opis })),
    };
  }
  fail(404, `Nie znaleziono KRS ${krs}`);
});
route("GET", "/api/registry/ceidg", async ({ query }) => {
  if (!process.env.CEIDG_TOKEN) fail(503, "CEIDG wymaga tokenu (zmienna CEIDG_TOKEN, wniosek na biznes.gov.pl). Na demo: rejestracja ręczna.");
  if (!query.nip) fail(400, "Podaj nip");
  const r = await fetch(`https://dane.biznes.gov.pl/api/ceidg/v2/firmy?nip=${encodeURIComponent(query.nip)}`,
    { headers: { Authorization: `Bearer ${process.env.CEIDG_TOKEN}` }, signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!r) fail(502, "Brak połączenia z CEIDG");
  if (r.status === 204 || r.status === 404) fail(404, "Nie znaleziono w CEIDG");
  if (!r.ok) fail(502, `CEIDG: ${r.status}`);
  return r.json();
});

// --- administracja ---
route("POST", "/api/admin/reset", ({ req }) => {
  needCaretaker(req);
  tx(reset);
  broadcast("all", null);
  return { ok: true };
});

// ---------- serwer ----------
function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Firm-Id, X-Role");
  res.setHeader("Access-Control-Max-Age", "600");
}
function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(body);
}
async function readBody(req) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > 200_000) fail(413, "Za duże dane"); chunks.push(c); }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { fail(400, "Zły JSON"); }
}

const server = http.createServer(async (req, res) => {
  cors(res);
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  const url = new URL(req.url, "http://x");
  if (req.method === "GET" && url.pathname === "/api/stream") {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
    res.write(`event: hello\ndata: ${JSON.stringify({ version: VERSION })}\n\n`);
    clients.add(res); req.on("close", () => clients.delete(res));
    return;
  }
  try {
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = url.pathname.match(r.re);
      if (!m) continue;
      const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      const body = ["POST", "PATCH"].includes(req.method) ? await readBody(req) : {};
      const out = await r.fn({ req, params, query: Object.fromEntries(url.searchParams), body });
      return Array.isArray(out) && typeof out[0] === "number" && out.length === 2 ? send(res, out[0], out[1]) : send(res, 200, out);
    }
    fail(404, "Nie ma takiego adresu");
  } catch (e) {
    if (e instanceof HttpError) return send(res, e.code, { error: e.message });
    if (/CHECK constraint|FOREIGN KEY/.test(e.message)) return send(res, 400, { error: e.message });
    console.error(e);
    send(res, 500, { error: "Błąd serwera", detail: e.message });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === "IPv4" && !i.internal).map(i => i.address);
  console.log(`Kraśnik Razem API ${VERSION} działa na porcie ${PORT}`);
  console.log(`  ten komputer:  http://localhost:${PORT}/api/health`);
  for (const ip of ips) console.log(`  dla frontendu: http://${ip}:${PORT}`);
});
