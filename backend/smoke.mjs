// Test całego scenariusza demo na osobnej bazie w pamięci:  node smoke.mjs
import { spawn } from "node:child_process";
const PORT = 18080, B = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, ["server.js", String(PORT)], { env: { ...process.env, DB_FILE: ":memory:" }, stdio: ["ignore", "pipe", "inherit"] });
await new Promise(r => srv.stdout.once("data", r));
let ok = 0, bad = 0;
const check = (name, cond, extra = "") => { cond ? ok++ : bad++; console.log(`${cond ? "OK  " : "FAIL"} ${name} ${extra}`); };
async function api(method, path, body, headers = {}) {
  const r = await fetch(B + path, { method, headers: { "Content-Type": "application/json", ...headers }, body: body && JSON.stringify(body) });
  return { status: r.status, data: await r.json() };
}
const as = id => ({ "X-Firm-Id": id });
try {
  check("health", (await api("GET", "/api/health")).data.ok);
  check("meta: 21 branż", (await api("GET", "/api/meta")).data.branze.length === 21);
  check("firmy: 8 gospodarstw", (await api("GET", "/api/firms?type=farm")).data.length === 8);
  check("bez X-Firm-Id -> 401", (await api("POST", "/api/orders", { product: "malina_p", qty: 5 })).status === 401);
  const c = await api("POST", "/api/orders", { product: "malina_p", qty: 5, deadline: "2027-07-15", radius: 25 }, as("b1"));
  const o = c.data;
  check("nowe zamówienie 201", c.status === 201, `powiadomiono ${o.notified}`);
  check("zestaw pokrywa 5 t", o.suggestion.missing === 0, JSON.stringify(o.suggestion.set.map(s => `${s.firmId}:${s.qty}t/${s.km}km${s.online ? "" : "(opiekun)"}`)));
  const inv = await api("POST", `/api/orders/${o.id}/invite`, {}, as("b1"));
  check("zaproszenia", inv.data.offers.length === o.suggestion.set.length);
  check("rolnik nie potwierdzi umowy -> 403", (await api("POST", `/api/orders/${o.id}/confirm`, {}, as("g1"))).status === 403);
  const tasks = (await api("GET", "/api/caretaker/tasks")).data;
  check("zadania opiekuna dla gospodarstw bez aplikacji", tasks.length > 0, `${tasks.length}`);
  const g1 = inv.data.offers.find(x => x.online);
  const off = await api("POST", `/api/orders/${o.id}/offers`, { qty: g1.qty }, as(g1.firmId));
  check("rolnik zgłasza się", off.data.status === "negotiation" && off.data.myOffer.status === "offered");
  check("za dużo ton -> 409", (await api("POST", `/api/orders/${o.id}/offers`, { qty: 99 }, as(g1.firmId))).status === 409);
  const offline = tasks.find(t => t.orderId === o.id && inv.data.offers.some(x => x.firmId === t.firmId));
  if (offline) check("opiekun wpisuje zgłoszenie", (await api("POST", `/api/caretaker/tasks/${offline.id}/done`, { qty: inv.data.offers.find(x => x.firmId === offline.firmId).qty }, { "X-Role": "opiekun" })).data.ok);
  let d = (await api("POST", `/api/demo/orders/${o.id}/respond`)).data;
  for (const x of d.offers.filter(x => x.status === "offered")) d = (await api("POST", `/api/offers/${x.id}/accept`, {}, as("b1"))).data;
  check("przyjęte 5 t", d.totals.accepted === 5, `wartość ${d.totals.value} zł, rolnicy +${d.totals.extraForSuppliers} zł`);
  d = (await api("POST", `/api/orders/${o.id}/confirm`, {}, as("b1"))).data;
  check("umowa potwierdzona", d.status === "confirmed");
  d = (await api("POST", `/api/orders/${o.id}/done`, {}, as("b1"))).data;
  check("odbiór zrealizowany, 77 500 zł", d.status === "done" && d.totals.value === 77500);
  check("ocena", (await api("POST", `/api/orders/${o.id}/ratings`, { toId: g1.firmId, stars: 5 }, as("b1"))).status === 201);
  const st = (await api("GET", "/api/stats")).data;
  check("panel miasta liczy zł", st.live.zl === 77500 + 10000, `live ${st.live.zl} zł, przepływy ${st.flows.length}`);
  const n = (await api("GET", `/api/notifications?firmId=${g1.firmId}`)).data;
  check("powiadomienia rolnika", n.items.length >= 3, `${n.items.length}`);
  const svc = await api("POST", "/api/orders", { title: "Obróbka CNC, seria 2000 szt.", branza: "Produkcyjno-przetwórcza", qty: 1, unit: "zlecenie", price: 12000 }, as("b1"));
  check("zlecenie usługowe po branży", svc.status === 201 && svc.data.suggestion.set.length === 1);
  check("feed po branży", (await api("GET", "/api/feed?branze=Produkcyjno-przetwórcza")).data.length >= 1);
  const s = (await api("GET", "/api/ai/search?q=kto przewiezie maliny chłodnią")).data;
  check("AI szukaj", s[0]?.id === "s1", s.slice(0, 3).map(x => x.name).join(" | "));
  check("AI luki", Array.isArray((await api("GET", "/api/ai/gaps")).data.orders));
  check("reset tylko opiekun", (await api("POST", "/api/admin/reset")).status === 403);
  check("reset", (await api("POST", "/api/admin/reset", {}, { "X-Role": "opiekun" })).data.ok);
} finally {
  srv.kill();
  console.log(`\n${ok} OK, ${bad} FAIL`);
  process.exitCode = bad ? 1 : 0;
}
