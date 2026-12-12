// Kraśnik Razem – frontend (bez bibliotek). Dane z API serwera (server.js).
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const S = { me: new URLSearchParams(location.search).get("jako") || localStorage.getItem("kr-me") || "firma-x", branze: [], B: {}, formy: [], F: {}, kontakt: null, firmy: [], filtr: "", q: "", f: { sort: "", termin: "", typ: "", km: "", pilne: false, zweryfikowani: false, bez: false } };
// Ułatwienia dostępu: rozmiar tekstu i wysoki kontrast (zapamiętywane w przeglądarce).
function a11y() {
  const fs = localStorage.getItem("kr-fs") || "16", hc = localStorage.getItem("kr-hc") === "1";
  document.documentElement.style.setProperty("--fs", fs + "px");
  document.body.classList.toggle("hc", hc);
  document.querySelectorAll("[data-fs]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.fs === fs)));
  $("#hc")?.setAttribute("aria-pressed", String(hc));
}
document.querySelectorAll("[data-fs]").forEach((b) => (b.onclick = () => { localStorage.setItem("kr-fs", b.dataset.fs); a11y(); }));
// Tryb ciemny: zapamiętany wybór albo ustawienie systemu.
function dark(on) { if (on != null) localStorage.setItem("kr-dark", on ? "1" : "0"); const d = document.documentElement.classList.toggle("dark", on ?? document.documentElement.classList.contains("dark"));
  document.querySelectorAll("#dark, [data-dark]").forEach((b) => b.setAttribute("aria-pressed", String(d))); document.querySelector('meta[name="theme-color"]')?.setAttribute("content", d ? "#0f1620" : "#1f4e79"); }
$("#dark") && ($("#dark").onclick = () => dark(!document.documentElement.classList.contains("dark")));
dark();
// Telefon: „Więcej” otwiera arkusz z pozostałymi zakładkami i ustawieniami.
$("#more") && ($("#more").onclick = () => {
  modal(`<h2 style="margin-top:0">Więcej</h2><div class="morelist">
    <a href="#/lancuchy" data-close>Łańcuchy dostawców</a><a href="#/zrealizowane" data-close>Zrealizowane zlecenia</a><a href="#/panel" data-close>Panel KCPiI</a>
    <a href="/regulamin">Regulamin i prywatność</a><a href="/">Strona główna</a></div>
    <h3 style="margin-top:16px">Wygląd</h3><div class="a11y big">
      <button data-fs2="16">A</button><button data-fs2="19">A+</button><button data-fs2="22">A++</button>
      <button data-hc2>Kontrast</button><button data-dark>Ciemny</button></div>
    <button class="btn callme" style="width:100%;margin-top:16px" id="callme4">Wolę kontakt telefoniczny, SMS lub e-mail</button>`);
  const sync = () => { const fs = localStorage.getItem("kr-fs") || "16"; document.querySelectorAll("[data-fs2]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.fs2 === fs)));
    $("[data-hc2]").setAttribute("aria-pressed", String(localStorage.getItem("kr-hc") === "1")); dark(); };
  document.querySelectorAll("[data-fs2]").forEach((b) => (b.onclick = () => { localStorage.setItem("kr-fs", b.dataset.fs2); a11y(); sync(); }));
  $("[data-hc2]").onclick = () => { localStorage.setItem("kr-hc", localStorage.getItem("kr-hc") === "1" ? "0" : "1"); a11y(); sync(); };
  $("[data-dark]").onclick = () => { dark(!document.documentElement.classList.contains("dark")); sync(); };
  $("#callme4").onclick = formKontakt; sync();
});
$("#hc") && ($("#hc").onclick = () => { localStorage.setItem("kr-hc", localStorage.getItem("kr-hc") === "1" ? "0" : "1"); a11y(); });
a11y();
// Preferowany sposób kontaktu (jak się z firmą kontaktować) – osobno od dostępności (dla kogo firma jest przystosowana).
const KONTAKT = { telefon: "Najlepiej telefonicznie", sms: "Najlepiej SMS-em", tekst: "Tylko na piśmie (SMS, e-mail, wiadomość w aplikacji), bez dzwonienia" };
const DOSTEP = { pjm: "Obsługa w polskim języku migowym (PJM)", wozek: "Siedziba dostępna dla osób na wózku", prosty: "Pomoc w wypełnieniu formularzy, prosty język" };
const DOST = { ...KONTAKT, ...DOSTEP };

async function api(path, body) {
  const r = await fetch("/api" + path, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", "x-firma": S.me },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || "Błąd");
  return data;
}
function toast(t) { const el = $("#toast"); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 2600); }
function modal(html) { $("#modalBody").innerHTML = html; $("#modal").hidden = false; }
function close() { $("#modal").hidden = true; }
$("#modal").addEventListener("click", (e) => { if (e.target.id === "modal" || e.target.dataset.close != null) close(); });

const stars = (o) => o?.n ? `<span class="stars">${"★".repeat(Math.round(o.avg))}${"☆".repeat(5 - Math.round(o.avg))}</span> <span class="small muted">${o.avg} (${o.n})</span>` : `<span class="small muted">brak ocen</span>`;
const badge = (f) => [f.zweryfikowana ? `<span class="tag ok">✓ zweryfikowana</span>` : "", f.realna ? `<span class="tag">dane publiczne</span>` : `<span class="tag ex">przykład</span>`].join(" ");
const tagsK = (n) => (n.kategorie || [n.branza]).map((k) => `<span class="tag">${bName(k)}</span>`).join("") + (n.pilne ? `<span class="tag hot">pilne</span>` : "") + (n.lancuch ? `<span class="tag chain">etap łańcucha</span>` : "");
// Polska odmiana liczebników: pl(1,"zlecenie","zlecenia","zleceń").
const kmf = (x) => `${Number(x).toLocaleString("pl-PL", { maximumFractionDigits: 1 })} km`;
const pl = (n, one, few, many) => { const a = Math.abs(n), d = a % 10, t = a % 100; return `${n} ${a === 1 ? one : d >= 2 && d <= 4 && !(t >= 12 && t <= 14) ? few : many}`; };
const bName = (id) => S.B[id] ? S.B[id].nazwa : id;
const date = (d) => d ? new Date(d).toLocaleDateString("pl-PL", { day: "numeric", month: "short", year: "numeric" }) : "";
const me = () => S.firmy.find((f) => f.id === S.me);
const pickBranze = (sel = []) => `<div class="pick">${S.branze.map((b) => `<label><input type="checkbox" name="branze" value="${b.id}" ${sel.includes(b.id) ? "checked" : ""}><span>${esc(b.nazwa)}</span></label>`).join("")}</div>`;
const formaName = (id) => S.F[id]?.nazwa || id || "";
const quote = (o) => o ? `<div class="quote"><span class="stars">${"★".repeat(o.gwiazdki)}</span> „${esc(o.komentarz)}” <span class="muted">– ${esc(o.od)}</span></div>` : "";
const srcText = (t) => esc(String(t || "").replace(/https?:\/\/(www\.)?([^/\s;]+)\S*/g, "$2"));

// ---------- start ----------
async function init() {
  const meta = await api("/meta");
  S.branze = meta.branze; S.B = Object.fromEntries(meta.branze.map((b) => [b.id, b]));
  S.formy = meta.formy; S.F = Object.fromEntries(meta.formy.map((f) => [f.id, f])); S.kontakt = meta.kontakt;
  await loadFirmy();
  foot(); if (!new URLSearchParams(location.search).has("bezlive")) setTimeout(live, 1500);
  window.addEventListener("hashchange", route);
  route();
  if (new URLSearchParams(location.search).has("dolacz")) formFirma();
}
async function loadFirmy() {
  S.firmy = await api("/firmy");
  if (!S.firmy.some((f) => f.id === S.me)) S.me = S.firmy.some((f) => f.id === "firma-x") ? "firma-x" : S.firmy[0]?.id;
  localStorage.setItem("kr-me", S.me);
  $("#as").innerHTML = S.firmy.map((f) => `<option value="${f.id}" ${f.id === S.me ? "selected" : ""}>${esc(f.nazwa)}</option>`).join("")
    + `<option value="__new">+ Dołącz nową firmę…</option><option value="__login">↪ Zaloguj się jako inna firma…</option>`;
}
$("#as").addEventListener("change", (e) => {
  if (e.target.value === "__new") { e.target.value = S.me; return formFirma(); }
  if (e.target.value === "__login") { e.target.value = S.me; location.href = "/logowanie"; return; }
  S.me = e.target.value; localStorage.setItem("kr-me", S.me); live(); toast(`Konto firmy: ${me().nazwa}`); route();
});

// Powiadomienia na żywo: gdy ktoś doda pasujące ogłoszenie, ofertę albo wiadomość, telefon pokazuje baner i wibruje.
function live() {
  S.es?.close();
  S.es = new EventSource(`/api/zdarzenia?firma=${encodeURIComponent(S.me)}`);
  S.es.onmessage = (m) => {
    const e = JSON.parse(m.data);
    const head = { ogloszenie: "Nowe ogłoszenie dla Ciebie", oferta: "Nowa oferta na Twoje ogłoszenie", wiadomosc: "Nowa wiadomość", pytanie: "Pytanie do Waszych specjalistów", porada: "Nowa odpowiedź w wymianie" }[e.typ] || "Powiadomienie";
    const body = e.typ === "ogloszenie" ? `${e.od}: ${e.tytul}${e.km != null ? ` (${String(e.km).replace(".", ",")} km)` : ""}${e.pilne ? " – pilne" : ""}`
      : e.typ === "oferta" ? `${e.od} odpowiada na „${e.tytul}”${e.cena ? `, ${e.cena}` : ""}` : e.watek ? `${e.od}: ${e.tytul}` : `${e.od}: ${e.tekst}`;
    const el = $("#live"); el.innerHTML = `<b>${esc(head)}</b><span>${esc(body)}</span><a class="btn sm" href="#/${e.watek ? "watek" : "potrzeba"}/${e.id}">Zobacz</a><button class="x" aria-label="Zamknij">×</button>`;
    el.hidden = false; el.querySelector(".x").onclick = () => (el.hidden = true); el.querySelector("a").onclick = () => (el.hidden = true);
    navigator.vibrate?.([200, 100, 200]);
    try { const a = new AudioContext(), o = a.createOscillator(); o.frequency.value = 880; o.connect(a.destination); o.start(); o.stop(a.currentTime + 0.15); } catch {}
    if (window.Notification?.permission === "granted") new Notification(head, { body, icon: "/icon.svg" });
    if (["profil", "gielda", "wymiana"].includes(S.view)) route();
  };
}
function route() {
  const [, v = "", id] = location.hash.split("/");
  const tab = { "": "gielda", potrzeba: "gielda", firma: "firmy", lancuch: "lancuchy", watek: "wymiana" }[v] || v;
  document.querySelectorAll("#nav a, #more").forEach((a) => a.classList.toggle("on", a.dataset.v === tab || (a.id === "more" && ["lancuchy", "zrealizowane", "panel"].includes(tab))));
  S.view = tab; side();
  const views = { "": vGielda, potrzeba: vPotrzeba, firmy: vFirmy, firma: vFirma, panel: vPanel, profil: vProfil, zrealizowane: vZrealizowane, lancuchy: vLancuchy, lancuch: vLancuch, wymiana: vWymiana, watek: vWatek };
  (views[v] || vGielda)(id).catch((e) => ($("#app").innerHTML = `<p class="empty">${esc(e.message)}</p>`));
  window.scrollTo(0, 0);
}

// ---------- Boczny pasek: wszystkie branże ----------
async function side() {
  const filterable = ["gielda", "firmy", "zrealizowane", "wymiana"].includes(S.view);
  if (S.view === "lancuchy") S.view = "gielda";
  const p = await api("/panel");
  const cnt = Object.fromEntries(p.branze.map((b) => [b.id, b]));
  const num = (b) => S.view === "firmy" ? cnt[b.id].firmy : S.view === "zrealizowane" ? cnt[b.id].zrealizowane : S.view === "wymiana" ? cnt[b.id].watki + cnt[b.id].specjalisci : cnt[b.id].otwarte;
  const label = { gielda: "otwarte ogłoszenia", firmy: "firmy w sieci", zrealizowane: "zrealizowane zlecenia", wymiana: "wątki i specjaliści" }[S.view] || "otwarte ogłoszenia";
  $("#side").innerHTML = `
    <div class="sidebox"><div class="sidehead">Branże <span class="small muted">· ${label}</span></div>
      <a class="sb ${!S.filtr ? "on" : ""}" data-b=""><span>Wszystkie branże</span></a>
      ${S.branze.map((b) => `<a class="sb ${S.filtr === b.id ? "on" : ""}" data-b="${b.id}"><span>${esc(b.nazwa)}</span><em>${num(b)}</em></a>`).join("")}
    </div>
    <div class="sidebox"><button class="btn callme" style="width:100%" id="callme2">Wolę kontakt telefoniczny</button><p class="small muted" style="margin:6px 0 0">Oddzwonimy albo napiszemy SMS lub e-mail. Także dla osób niesłyszących.</p></div>
    ${S.kontakt ? `<div class="sidebox help"><b>Infolinia dla interesantów</b><a href="tel:${S.kontakt.telefon.replace(/\s/g, "")}" class="tel">${esc(S.kontakt.telefon)}</a>
      <div class="small muted">${esc(S.kontakt.godziny)} · ${esc(S.kontakt.miejsce)}${S.kontakt.przyklad ? "<br><i>numer przykładowy</i>" : ""}</div></div>` : ""}`;
  $("#callme2").onclick = formKontakt;
  document.querySelectorAll(".sb").forEach((a) => (a.onclick = () => {
    S.filtr = a.dataset.b;
    if (!filterable) location.hash = "#/"; else route();
  }));
}
function formKontakt() {
  const k = S.kontakt;
  modal(`<h2 style="margin-top:0">Wolisz porozmawiać z człowiekiem?</h2>
    <p>Zostaw imię i numer, a konsultant KCPiI oddzwoni i pomoże dodać ogłoszenie albo założyć wizytówkę. Jeśli nie słyszysz albo nie chcesz rozmawiać przez telefon, wybierz SMS lub e-mail.</p>
    ${k ? `<div class="bigcontact"><a class="btn" href="tel:${k.telefon.replace(/\s/g, "")}">Zadzwoń: ${esc(k.telefon)}</a><a class="btn ghost" href="sms:${k.telefon.replace(/\s/g, "")}">Napisz SMS</a></div>
      <p class="small muted">${esc(k.godziny)} · ${esc(k.miejsce)}${k.przyklad ? " · numer przykładowy" : ""}</p>` : ""}
    <form id="kf">
      <label>Imię<input name="imie" required autocomplete="given-name"></label>
      <fieldset class="checks" style="border:0;padding:0;margin:0"><legend style="font-weight:500;margin-bottom:4px">Jak mamy się skontaktować?</legend>
        <label><input type="radio" name="sposob" value="telefon" checked> Oddzwońcie do mnie</label>
        <label><input type="radio" name="sposob" value="sms"> Napiszcie SMS (bez dzwonienia)</label>
        <label><input type="radio" name="sposob" value="email"> Napiszcie e-mail</label>
        <label><input type="radio" name="sposob" value="spotkanie"> Umówmy spotkanie w KCPiI</label></fieldset>
      <div class="row"><label>Telefon<input name="telefon" type="tel" inputmode="tel" autocomplete="tel"></label><label>E-mail<input name="email" type="email" autocomplete="email"></label></div>
      <label>W jakiej sprawie? (nie musisz pisać)<textarea name="sprawa" placeholder="np. chcę sprzedawać jabłka, ale nie mam internetu"></textarea></label>
      <button class="btn">Poproś o kontakt</button>
    </form>`);
  $("#kf").onsubmit = async (e) => {
    e.preventDefault();
    try { await api("/kontakt", Object.fromEntries(new FormData(e.target))); close(); toast("Dziękujemy. Konsultant skontaktuje się w ciągu 1 dnia roboczego."); } catch (err) { toast(err.message); }
  };
}
$("#callme") && ($("#callme").onclick = formKontakt);
function foot() {
  const k = S.kontakt;
  $("#foot").innerHTML = `<button class="btn callme" id="callme3">Wolę kontakt telefoniczny, SMS lub e-mail</button><div>Kraśnik Razem · sieć współpracy firm powiatu kraśnickiego · <a href="/">strona główna</a> · <a href="/regulamin">regulamin i prywatność</a> · <a href="/telefon">podgląd na telefonach</a> · <a href="/prezentacja">prezentacja</a></div>
    ${k ? `<div>Infolinia: <a href="tel:${k.telefon.replace(/\s/g, "")}">${esc(k.telefon)}</a> (${esc(k.godziny)})${k.przyklad ? " · numer przykładowy" : ""}</div>` : ""}`;
  $("#callme3").onclick = formKontakt;
}

// ---------- Giełda potrzeb ----------
async function vGielda() {
  const F = S.f, qs = new URLSearchParams({ status: "otwarta" });
  if (S.filtr) qs.set("branza", S.filtr); if (S.q) qs.set("q", S.q);
  if (F.sort) qs.set("sort", F.sort); if (F.termin) qs.set("termin", F.termin); if (F.typ) qs.set("typ", F.typ);
  if (F.km) { qs.set("km", F.km); qs.set("od", S.me); } if (F.pilne) qs.set("pilne", 1); if (F.zweryfikowani) qs.set("zweryfikowani", 1); if (F.bez) qs.set("bez_odpowiedzi", 1);
  const list = await api("/potrzeby?" + qs);
  $("#app").innerHTML = `
    <div class="head">
      <div><h1>Giełda ogłoszeń</h1><div class="muted">Firmy z powiatu kraśnickiego piszą, czego potrzebują, a lokalni wykonawcy składają oferty.</div></div>
      <button class="btn" id="add">+ Dodaj ogłoszenie</button>
    </div>
    <div class="search"><input id="q" aria-label="Szukaj ogłoszeń" placeholder="Szukaj ogłoszeń, np. transport, druk, CNC…" value="${esc(S.q)}"></div>
    <div class="filters" role="group" aria-label="Filtry ogłoszeń">
      <select id="f-sort" aria-label="Sortowanie"><option value="">Najnowsze</option><option value="termin">Najbliższy termin</option><option value="pilne">Najpierw pilne</option><option value="odpowiedzi">Najmniej ofert</option></select>
      <select id="f-termin" aria-label="Termin"><option value="">Dowolny termin</option><option value="14">Do 14 dni</option><option value="30">Do 30 dni</option><option value="90">Do 3 miesięcy</option></select>
      <select id="f-typ" aria-label="Rodzaj"><option value="">Wszystkie ogłoszenia</option><option value="pojedyncze">Pojedyncze zlecenia</option><option value="lancuch">Etapy łańcuchów</option></select>
      <select id="f-km" aria-label="Odległość"><option value="">Dowolna odległość</option><option value="5">Do 5 km ode mnie</option><option value="15">Do 15 km</option><option value="30">Do 30 km</option></select>
      <label class="check"><input type="checkbox" id="f-pilne"> Tylko pilne</label>
      <label class="check"><input type="checkbox" id="f-zw"> ✓ Od zweryfikowanych firm</label>
      <label class="check"><input type="checkbox" id="f-bez"> Bez ofert</label>
      <span class="cnt">${pl(list.length, "ogłoszenie", "ogłoszenia", "ogłoszeń")}${Object.values(F).some(Boolean) ? ` · <a href="#" id="f-clear">wyczyść filtry</a>` : ""}</span>
    </div>
    ${chips()}
    <div class="grid">${list.map(cardNeed).join("") || `<div class="empty card">Brak ogłoszeń spełniających te warunki. <a href="#" id="add2">Dodaj pierwsze ogłoszenie.</a></div>`}</div>`;
  bindChips(vGielda);
  const bindF = (id, key, chk) => { const el = $(id); if (chk) el.checked = F[key]; else el.value = F[key]; el.onchange = () => { F[key] = chk ? el.checked : el.value; vGielda(); }; };
  bindF("#f-sort", "sort"); bindF("#f-termin", "termin"); bindF("#f-typ", "typ"); bindF("#f-km", "km"); bindF("#f-pilne", "pilne", 1); bindF("#f-zw", "zweryfikowani", 1); bindF("#f-bez", "bez", 1);
  $("#f-clear") && ($("#f-clear").onclick = (e) => { e.preventDefault(); S.f = { sort: "", termin: "", typ: "", km: "", pilne: false, zweryfikowani: false, bez: false }; vGielda(); });
  $("#q").addEventListener("change", (e) => { S.q = e.target.value.trim(); vGielda(); });
  $("#add").onclick = formPotrzeba; $("#add2") && ($("#add2").onclick = (e) => { e.preventDefault(); formPotrzeba(); });
}
function chips() {
  return `<div class="chips mobile-only"><button class="chip ${S.filtr ? "" : "on"}" data-b="">Wszystkie</button>${S.branze.map((b) =>
    `<button class="chip ${S.filtr === b.id ? "on" : ""}" data-b="${b.id}">${esc(b.nazwa)}</button>`).join("")}</div>`;
}
function bindChips(view) { document.querySelectorAll(".chip").forEach((c) => (c.onclick = () => { S.filtr = c.dataset.b; view(); })); }
function cardNeed(n) {
  return `<a class="card" href="#/potrzeba/${n.id}">
    <div class="tags" style="margin:0 0 6px">${tagsK(n)}${n.przyklad ? `<span class="tag ex">przykład</span>` : ""}</div>
    <h3>${esc(n.tytul)}</h3>${n.lancuch ? `<div class="small muted">część: ${esc(n.lancuch.tytul)}</div>` : ""}
    <div class="small muted">${esc(n.firma?.nazwa)}${n.firma?.zweryfikowana ? " ✓" : ""}</div>
    <div class="meta">${n.ilosc ? `<span>${esc(n.ilosc)}</span>` : ""}${n.budzet ? `<span>${esc(n.budzet)}</span>` : ""}${n.termin ? `<span>do ${date(n.termin)}</span>` : ""}<span>${n.odpowiedzi}</span></div>
  </a>`;
}
function formPotrzeba() {
  modal(`<h2 style="margin-top:0">Czego potrzebujesz?</h2>
    <p class="small muted">Ogłoszenie trafi do firm z wybranych kategorii. Konto: <b>${esc(me()?.nazwa)}</b>.</p>
    <p class="small">Potrzebujesz kilku firm do jednego produktu? <a href="#" id="toChain">Zbuduj łańcuch dostawców →</a></p>
    <form id="f">
      <div class="lbl">Kategorie (możesz zaznaczyć kilka)</div>${pickBranze().replace(/name="branze"/g, 'name="kategorie"')}
      <label>Tytuł<input name="tytul" required placeholder="np. Transport palet do Lublina"></label>
      <label>Opis<textarea name="opis" placeholder="Co dokładnie, wymagania, miejsce"></textarea></label>
      <div class="row"><label>Ilość / zakres<input name="ilosc" placeholder="np. 20 palet"></label><label>Budżet<input name="budzet" placeholder="np. do 3 000 zł"></label></div>
      <div class="row"><label>Potrzebne do<input type="date" name="termin"></label><label class="check" style="align-self:end"><input type="checkbox" name="pilne"> Pilne („na wczoraj”)</label></div>
      <button class="btn">Opublikuj</button>
    </form>`);
  $("#f").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target), body = Object.fromEntries(fd); body.kategorie = fd.getAll("kategorie"); body.pilne = fd.has("pilne");
    if (!body.kategorie.length) return toast("Zaznacz co najmniej jedną kategorię");
    try { const n = await api("/potrzeby", body); close(); toast(`Opublikowano. Powiadomiono ${pl(n.powiadomiono, "firmę", "firmy", "firm")} z tych kategorii${n.sms ? `, w tym ${n.sms} SMS-em` : ""}.`); location.hash = `#/potrzeba/${n.id}`; }
    catch (err) { toast(err.message); }
  };
  $("#toChain").onclick = (e) => { e.preventDefault(); formLancuch(); };
}

// ---------- Szczegóły ogłoszenia ----------
async function vPotrzeba(id) {
  const n = await api(`/potrzeby/${id}`);
  const mine = n.firmaId === S.me, canReply = n.status === "otwarta" && !mine;
  const myRating = n.ocena.find((o) => o.odId === S.me);
  $("#app").innerHTML = `
    <p><a href="#/">← Giełda ogłoszeń</a></p>
    <div class="cols">
      <div>
        <div class="card">
          <div class="tags" style="margin:0 0 6px">${tagsK(n)}<span class="status ${n.status}">${n.status}</span>${n.przyklad ? `<span class="tag ex">przykład</span>` : ""}</div>
          <h1>${esc(n.tytul)}</h1>
          ${n.lancuch ? `<p class="small">Etap ${n.etap} łańcucha: <a href="#/lancuch/${n.lancuch.id}">${esc(n.lancuch.tytul)}</a></p>` : ""}
          <div class="muted">Zgłasza: <a href="#/firma/${n.firma.id}">${esc(n.firma.nazwa)}</a> ${n.firma.zweryfikowana ? `<span class="tag ok">✓</span>` : ""}</div>
          ${n.opis ? `<p>${esc(n.opis)}</p>` : ""}
          <div class="meta">${n.ilosc ? `<span>${esc(n.ilosc)}</span>` : ""}${n.budzet ? `<span>${esc(n.budzet)}</span>` : ""}${n.termin ? `<span>do ${date(n.termin)}</span>` : ""}</div>
          ${n.zrodlo ? `<p class="small muted">Źródło: ${n.zrodlo.startsWith("http") ? `<a href="${esc(n.zrodlo)}" target="_blank" rel="noopener">${esc(new URL(n.zrodlo).hostname)}</a>` : esc(n.zrodlo)}</p>` : ""}
          ${n.wykonawca ? `<p>Wykonawca: <a href="#/firma/${n.wykonawca.id}"><b>${esc(n.wykonawca.nazwa)}</b></a>${n.uzgodnionyTermin ? ` · termin ${date(n.uzgodnionyTermin)}` : ""}</p>` : ""}
          ${mine && n.status === "uzgodniona" ? `<button class="btn" id="done">Potwierdź realizację</button>` : ""}
          ${mine && n.status === "otwarta" ? `<button class="btn ghost sm" id="cancel">Anuluj ogłoszenie</button>` : ""}
        </div>

        <h2>Oferty (${n.lista.length})</h2>
        <div class="list">${n.lista.map((o) => `
          <div class="item"><div>
            <a href="#/firma/${o.firma.id}"><b>${esc(o.firma.nazwa)}</b></a> ${o.firma.zweryfikowana ? `<span class="tag ok">✓</span>` : ""} ${stars(o.firma.ocena)}
            <div>${esc(o.wiadomosc)}</div>
            <div class="small muted">${o.cena ? "Cena: " + esc(o.cena) : ""}${o.termin ? " · termin: " + date(o.termin) : ""}${o.status !== "wyslana" ? ` · <b>${o.status}</b>` : ""}</div>
            ${(mine || o.firmaId === S.me) ? `<div class="thread">${o.rozmowa.map((w) => `<div class="msg ${w.firmaId === S.me ? "mine" : ""}"><b>${esc(w.od)}:</b> ${esc(w.tekst)}</div>`).join("")}
              <form data-msg="${o.id}"><input name="tekst" aria-label="Twoja odpowiedź na ofertę" placeholder="${mine ? "Odpowiedz na ofertę, np. zapytaj o cenę lub termin" : "Odpisz zleceniodawcy"}" required><button class="btn sm">Wyślij</button></form></div>` : ""}
          </div>${mine && n.status === "otwarta" ? `<button class="btn sm" data-acc="${o.id}" data-t="${o.termin || ""}">Wybierz</button>` : ""}</div>`).join("") || `<div class="muted">Nikt jeszcze nie złożył oferty.</div>`}
        </div>

        ${canReply ? `<h2>Złóż ofertę</h2>
          <form id="reply" class="card">
            <label>Twoja oferta<textarea name="wiadomosc" required placeholder="Co proponujesz, jakie masz doświadczenie, warunki"></textarea></label>
            <div class="row"><label>Cena<input name="cena" placeholder="np. 2 500 zł"></label><label>Termin realizacji<input type="date" name="termin"></label></div>
            <button class="btn">Wyślij jako ${esc(me()?.nazwa)}</button>
          </form>` : ""}

        ${n.status === "zrealizowana" && (mine || n.wykonawcaId === S.me) ? `<h2>Ocena współpracy</h2>
          <form id="rate" class="card">
            <label>Jak oceniasz ${esc(mine ? n.wykonawca.nazwa : n.firma.nazwa)}?<select name="gwiazdki">${[5, 4, 3, 2, 1].map((g) => `<option value="${g}" ${myRating?.gwiazdki === g ? "selected" : ""}>${"★".repeat(g)}</option>`).join("")}</select></label>
            ${mine ? `<label>Czy zlecenie wykonano w terminie?<select name="wTerminie"><option value="1" ${myRating?.wTerminie === 0 ? "" : "selected"}>Tak, w terminie</option><option value="0" ${myRating?.wTerminie === 0 ? "selected" : ""}>Nie, z opóźnieniem</option></select></label>` : ""}
            <label>Opinia (widoczna na wizytówce firmy)<textarea name="komentarz" placeholder="np. terminowo i rzetelnie, polecam">${esc(myRating?.komentarz || "")}</textarea></label>
            <button class="btn">${myRating ? "Zmień ocenę" : "Wystaw ocenę"}</button>
          </form>` : ""}
      </div>

      <aside>
        ${n.dopasowani.length ? `<div class="card"><h3>Pasujący wykonawcy</h3><p class="small muted">Firmy z branży ${esc(S.B[n.branza]?.nazwa)}: zweryfikowane i dobrze oceniane wyżej, bliższe wyżej.</p>
          <div class="list">${n.dopasowani.map((d) => `<a class="item" href="#/firma/${d.id}"><div><b>${esc(d.nazwa)}</b>${d.realna ? "" : ` <span class="tag ex">przykład</span>`}<div class="small muted">${esc(d.dlaczego)}</div></div></a>`).join("")}</div></div>`
          : n.status === "otwarta" ? `<div class="card"><h3>Brak wykonawcy w sieci</h3><p class="small muted">Nikt w sieci nie działa w tej branży. KCPiI widzi to w panelu jako lukę i może zaprosić firmę.</p></div>` : ""}
      </aside>
    </div>`;
  const R = (fn) => async (e) => { e?.preventDefault?.(); try { await fn(e); route(); } catch (err) { toast(err.message); } };
  $("#reply") && ($("#reply").onsubmit = R(async (e) => { await api(`/potrzeby/${id}/odpowiedzi`, Object.fromEntries(new FormData(e.target))); toast("Wysłano ofertę"); }));
  document.querySelectorAll("[data-acc]").forEach((b) => (b.onclick = R(async () => { await api(`/odpowiedzi/${b.dataset.acc}/przyjmij`, { termin: b.dataset.t || null }); toast("Wybrano wykonawcę. Termin uzgodniony."); })));
  document.querySelectorAll("[data-msg]").forEach((f) => (f.onsubmit = R(async (e) => { await api(`/odpowiedzi/${f.dataset.msg}/wiadomosci`, Object.fromEntries(new FormData(e.target))); toast("Wysłano"); })));
  $("#done") && ($("#done").onclick = R(async () => { await api(`/potrzeby/${id}/zrealizowana`, {}); toast("Zrealizowano. Teraz wystaw opinię wykonawcy."); setTimeout(() => $("#rate")?.scrollIntoView({ behavior: "smooth" }), 300); }));
  $("#cancel") && ($("#cancel").onclick = R(async () => { await api(`/potrzeby/${id}/anuluj`, {}); toast("Anulowano"); }));
  $("#rate") && ($("#rate").onsubmit = R(async (e) => { await api(`/potrzeby/${id}/ocena`, Object.fromEntries(new FormData(e.target))); toast("Dziękujemy za ocenę"); }));
}

// ---------- Firmy ----------
async function vFirmy() {
  const list = await api(`/firmy${S.filtr ? "?branza=" + S.filtr : ""}`);
  $("#app").innerHTML = `
    <div class="head">
      <div><h1>Firmy w sieci</h1><div class="muted">${pl(list.length, "podmiot", "podmioty", "podmiotów")} · wizytówki, oferta, oceny po wykonanych zleceniach</div></div>
      <button class="btn ghost" id="join">+ Dołącz firmę</button>
    </div>
    <form id="ask" class="search" style="display:flex"><input name="q" placeholder="Zapytaj: kto w okolicy zrobi druk etykiet? kto przewiezie towar chłodnią?"><button class="btn">Szukaj</button></form>
    <div id="hits"></div>
    ${chips()}
    <div class="grid">${list.map(cardFirma).join("") || `<div class="empty card">Brak firm w tej branży.</div>`}</div>`;
  bindChips(vFirmy);
  $("#join").onclick = formFirma;
  $("#ask").onsubmit = async (e) => {
    e.preventDefault();
    const q = new FormData(e.target).get("q"); if (!q.trim()) return;
    const hits = await api("/szukaj?q=" + encodeURIComponent(q));
    $("#hits").innerHTML = `<div class="card" style="margin-bottom:12px"><h3>Najlepiej pasują</h3>
      ${hits.length ? `<div class="list" style="margin-top:8px">${hits.map((h) => `<a class="item" href="#/firma/${h.id}"><div><b>${esc(h.nazwa)}</b> ${h.realna ? "" : `<span class="tag ex">przykład</span>`}<div class="small muted">${esc(h.oferta.join(", "))}</div></div><span class="small muted">${h.trafienia}/${h.z} słów</span></a>`).join("")}</div>`
        : `<p class="muted">Nikt w sieci nie pasuje. Dodaj ogłoszenie w giełdzie, a KCPiI zobaczy lukę.</p>`}</div>`;
  };
}
function cardFirma(f) {
  return `<a class="card" href="#/firma/${f.id}">
    <h3>${esc(f.nazwa)}</h3>
    <div class="small muted">${esc(f.miejscowosc || "")}${f.forma ? " · " + esc(formaName(f.forma)) : ""}</div>
    <div class="tags">${f.branze.map((b) => `<span class="tag">${bName(b)}</span>`).join("")} ${badge(f)}</div>
    <div class="meta"><span>${stars(f.ocena)}</span>${f.realizacje ? `<span>✔ ${pl(f.realizacje, "zlecenie", "zlecenia", "zleceń")}</span>` : ""}</div>
    ${quote(f.opinia)}
  </a>`;
}
async function vFirma(id) {
  const f = await api(`/firmy/${id}`);
  const isOp = me()?.typ === "instytucja";
  $("#app").innerHTML = `
    <p><a href="#/firmy">← Firmy</a>${id === S.me ? ` · <a href="#/profil">Edytuj mój profil</a>` : ""}</p>
    <div class="cols">
      <div>
        <div class="card">
          <h1>${esc(f.nazwa)}</h1>
          <div class="muted">${esc(f.adres || f.miejscowosc || "adres nieuzupełniony")}</div>
          <div class="small muted">${[f.forma && esc(formaName(f.forma)), f.nip && "NIP " + esc(f.nip), f.regon && "REGON " + esc(f.regon), f.krs && "KRS " + esc(f.krs)].filter(Boolean).join(" · ")}</div>
          <div class="tags">${f.branze.map((b) => `<span class="tag">${bName(b)}</span>`).join("")} ${badge(f)}</div>
          ${f.opis ? `<p>${esc(f.opis)}</p>` : ""}
          ${f.oferta.length ? `<h3 style="margin-top:12px">Oferta</h3><ul>${f.oferta.map((o) => `<li>${esc(o)}</li>`).join("")}</ul>` : ""}
          ${f.szukamy.length ? `<h3 style="margin-top:12px">Czego regularnie szukamy</h3><div class="tags">${f.szukamy.map((x) => `<span class="tag warn">${esc(x)}</span>`).join("")}</div>` : ""}
          ${f.dostepnosc.some((d) => KONTAKT[d]) ? `<div class="infoblock"><h3>Preferowany kontakt</h3><div class="access">${f.dostepnosc.filter((d) => KONTAKT[d]).map((d) => `<span>${KONTAKT[d]}</span>`).join("")}</div></div>` : ""}
          ${f.dostepnosc.some((d) => DOSTEP[d]) ? `<div class="infoblock"><h3>Dostępność</h3><div class="access">${f.dostepnosc.filter((d) => DOSTEP[d]).map((d) => `<span>${DOSTEP[d]}</span>`).join("")}</div></div>` : ""}
          <div class="contact">${f.telefon ? `<a class="btn" href="tel:${esc(f.telefon.replace(/\s/g, ""))}">${esc(f.telefon)}</a><a class="btn ghost" href="sms:${esc(f.telefon.replace(/\s/g, ""))}">SMS</a>` : ""}${f.email ? `<a class="btn ghost" href="mailto:${esc(f.email)}">E-mail</a>` : ""}${f.www ? `<a class="btn ghost" href="${esc(f.www)}" target="_blank" rel="noopener">Strona</a>` : ""}</div>
          ${f.zrodlo ? `<p class="small muted">Źródło danych: ${srcText(f.zrodlo)}</p>` : ""}
          ${isOp && !f.zweryfikowana ? `<button class="btn sm" id="ver">✓ Zweryfikuj firmę (KCPiI)</button>` : ""}
        </div>
        ${f.specjalisci.length ? `<h2>Specjaliści w firmie (${f.specjalisci.length})</h2><div class="grid">${f.specjalisci.map((x) => cardSpec(x, { firma: false })).join("")}</div>` : ""}
        <h2>Oceny i komentarze (${f.opinie.length})</h2>
        ${f.opinie.length ? `<div class="card dist"><div class="big">${f.ocena.avg}<span class="stars">★</span></div><div>${[5, 4, 3, 2, 1].map((g) => { const c = f.opinie.filter((o) => o.gwiazdki === g).length; return `<div class="drow"><span>${g}★</span><div class="bar"><i style="width:${(c / f.opinie.length) * 100}%"></i></div><span>${c}</span></div>`; }).join("")}</div></div>` : ""}
        <div class="list">${f.opinie.map((o) => `<div class="item review"><div><div><span class="stars">${"★".repeat(o.gwiazdki)}${"☆".repeat(5 - o.gwiazdki)}</span> <b>${esc(o.od)}</b> <span class="small muted">· ${date(o.utworzono)}</span></div><div class="rtext">${esc(o.komentarz || "(bez komentarza)")}</div><div class="small muted">Zlecenie: ${esc(o.tytul)}</div></div></div>`).join("") || `<div class="muted">Brak opinii. Opinię można wystawić tylko po zleceniu zrealizowanym w systemie, więc nie da się jej dopisać „od znajomego”.</div>`}</div>
      </div>
      <aside>
        <div class="card"><h3>Wiarygodność</h3>
          <p>${stars(f.ocena)}</p>
          <p class="small">${f.zweryfikowana ? "✓ Zweryfikowana przez operatora sieci" : "Jeszcze niezweryfikowana"}<br>${f.zatwierdzony ? "✓ Profil zatwierdzony przez firmę" : "Profil z danych publicznych, czeka na przejęcie przez firmę"}<br>✔ ${pl(f.realizacje, "zrealizowane zlecenie", "zrealizowane zlecenia", "zrealizowanych zleceń")} w sieci${f.terminowosc ? `<br>${f.terminowosc.proc}% zleceń w terminie (${f.terminowosc.n})` : ""}</p>
        </div>
        ${f.ogloszenia.length ? `<div class="card" style="margin-top:12px"><h3>Ogłoszenia firmy</h3><div class="list" style="margin-top:8px">${f.ogloszenia.map(miniNeed).join("")}</div></div>` : ""}
        ${f.wykonane.length ? `<div class="card" style="margin-top:12px"><h3>Wykonane zlecenia</h3><div class="list" style="margin-top:8px">${f.wykonane.map(miniNeed).join("")}</div></div>` : ""}
      </aside>
    </div>`;
  bindAsk();
  $("#ver") && ($("#ver").onclick = async () => { try { await api(`/firmy/${id}/weryfikuj`, {}); toast("Zweryfikowano"); await loadFirmy(); route(); } catch (e) { toast(e.message); } });
}
const miniNeed = (n) => `<a class="item" href="#/potrzeba/${n.id}"><div><b>${esc(n.tytul)}</b><div class="small muted">${bName(n.branza)}</div></div><span class="status ${n.status}">${n.status}</span></a>`;

function formFirma() {
  modal(`<h2 style="margin-top:0">Dołącz do sieci</h2>
    <p class="small muted">Wizytówka firmy jest widoczna dla innych firm z powiatu. KCPiI potwierdza dane (NIP/REGON) i nadaje znaczek „zweryfikowana”.</p>
    <form id="ff">
      <label>Nazwa firmy<input name="nazwa" required></label>
      <label>Forma działalności<select name="forma" required>${formaOpts()}</select></label>
      <div class="row"><label>NIP<input name="nip" inputmode="numeric" placeholder="10 cyfr"></label><label>REGON<input name="regon" inputmode="numeric" placeholder="9 lub 14 cyfr"></label></div>
      <label>Dokładny adres<input name="adres" placeholder="ul. Przykładowa 1, 23-200 Kraśnik"></label>
      <div class="lbl">Branże (możesz kilka)</div>${pickBranze()}
      <label>Co oferujesz (po przecinku)<input name="oferta" placeholder="np. Transport do 24 t, Magazynowanie"></label>
      <label>Opis<textarea name="opis"></textarea></label>
      <label>Miejscowość<input name="miejscowosc" value="Kraśnik"></label>
      <button class="btn">Utwórz wizytówkę</button>
    </form>`);
  $("#ff").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target), body = Object.fromEntries(fd); body.branze = fd.getAll("branze");
    try { const f = await api("/firmy", body); close(); S.me = f.id; localStorage.setItem("kr-me", S.me); await loadFirmy(); toast("Witamy w sieci! Uzupełnij profil."); location.hash = "#/profil"; }
    catch (err) { toast(err.message); }
  };
}

function formaOpts(sel) {
  const groups = [...new Set(S.formy.filter((f) => f.id !== "instytucja").map((f) => f.grupa))];
  return `<option value="">wybierz…</option>` + groups.map((g) => `<optgroup label="${esc(g)}">${S.formy.filter((f) => f.grupa === g && f.id !== "instytucja").map((f) => `<option value="${esc(f.id)}" ${sel === f.id ? "selected" : ""}>${esc(f.nazwa)}</option>`).join("")}</optgroup>`).join("");
}

// ---------- Zrealizowane zlecenia ----------
async function vZrealizowane() {
  const list = await api(`/zrealizowane${S.filtr ? "?branza=" + S.filtr : ""}`);
  const avg = list.filter((n) => n.gwiazdki).reduce((a, n, _, arr) => a + n.gwiazdki / arr.length, 0);
  $("#app").innerHTML = `
    <div class="head"><div><h1>Zrealizowane zlecenia</h1><div class="muted">${pl(list.length, "zlecenie", "zlecenia", "zleceń")} wykonanych przez lokalne firmy${avg ? ` · średnia ocena ${avg.toFixed(1)} ★` : ""}. Każda ocena pochodzi z prawdziwej realizacji w systemie.</div></div></div>
    ${chips()}
    <div class="list">${list.map((n) => `<a class="item done" href="#/potrzeba/${n.id}"><div>
      <div class="tags" style="margin:0 0 4px"><span class="tag">${bName(n.branza)}</span>${n.przyklad ? `<span class="tag ex">przykład</span>` : ""}</div>
      <b>${esc(n.tytul)}</b>
      <div class="small">✔ <b>${esc(n.wykonawca?.nazwa)}</b> dla ${esc(n.firma?.nazwa)}${n.ilosc ? " · " + esc(n.ilosc) : ""}${n.budzet ? " · " + esc(n.budzet) : ""}${n.zrealizowano ? " · " + date(n.zrealizowano) : ""}</div>
      ${n.komentarz ? `<div class="quote"><span class="stars">${"★".repeat(n.gwiazdki)}</span> „${esc(n.komentarz)}”</div>` : ""}
    </div></a>`).join("") || `<div class="empty card">Brak zrealizowanych zleceń w tej branży.</div>`}</div>`;
  bindChips(vZrealizowane);
}

// ---------- Moja firma (konto) ----------
async function vProfil() {
  S.dzial = S.dzial || "sprzedaz";
  // Maks. 3 zapytania naraz: przeglądarka ma limit połączeń, a jedno zajmują powiadomienia na żywo.
  const [f, okazje, akt] = await Promise.all([api(`/firmy/${S.me}`), api(`/firmy/${S.me}/okazje`), api(`/firmy/${S.me}/aktywnosc`)]);
  const spec = f.specjalisci;
  const [doOceny, dzialy, rek] = await Promise.all([api(`/firmy/${S.me}/do-oceny`), api("/dzialy"), api(`/firmy/${S.me}/rekomendacje?dzial=${S.dzial}`)]);
  $("#app").innerHTML = `
    <div class="card account">
      <div class="avatar">${esc(f.nazwa.replace(/[^\p{L}]/gu, "").slice(0, 2).toUpperCase())}</div>
      <div class="acc-main"><div class="small muted">Konto firmy</div><h1>${esc(f.nazwa)}</h1>
        <div class="small">${[f.forma && esc(formaName(f.forma)), f.nip && "NIP " + esc(f.nip), f.regon && "REGON " + esc(f.regon), f.krs && "KRS " + esc(f.krs)].filter(Boolean).join(" · ") || "uzupełnij formę działalności i NIP/REGON"}</div>
        <div class="small muted">${esc(f.adres || "uzupełnij dokładny adres")}</div></div>
      <div class="acc-stats"><div><b>${f.ocena.avg ?? "–"}</b>ocena</div><div><b>${f.realizacje}</b>zleceń</div><div><b>${f.kompletnosc}%</b>profil</div></div>
      <a class="btn ghost sm" href="#/firma/${f.id}">Podgląd wizytówki</a>
    </div>
    <section class="card rek" aria-labelledby="rek-h">
      <div class="rek-head"><div><h2 id="rek-h" style="margin:0">Dopasowane dla Twojej firmy</h2><p class="small muted" style="margin:2px 0 0">Wybierz dział. Wynik (0–100) to suma punktów, a obok widać, skąd się wzięły.</p></div></div>
      <div class="tabs" role="tablist">${dzialy.map((d) => `<button role="tab" aria-selected="${d.id === S.dzial}" class="tab ${d.id === S.dzial ? "on" : ""}" data-dz="${d.id}">${esc(d.nazwa)}</button>`).join("")}</div>
      <p class="small">${esc(rek.opis)}</p>
      ${rek.brak ? `<p class="notice small">${esc(rek.brak)}</p>` : ""}
      <ol class="reklist">${rek.wyniki.map((r) => `<li><a href="${r.typ === "firma" ? "#/firma/" : "#/potrzeba/"}${r.id}">
        <span class="score" aria-label="wynik ${r.wynik} na 100">${r.wynik}</span>
        <span class="rt"><b>${esc(r.nazwa)}</b>${r.przyklad ? ` <span class="tag ex">przykład</span>` : ""}<span class="small muted">${esc(r.kto || "")}</span>
        <span class="why">${r.powody.map((p) => `<span>${esc(p)}</span>`).join("")}</span></span></a></li>`).join("") || `<li class="small muted">Brak dopasowań w tym dziale. Uzupełnij ofertę i pole „Czego regularnie szukacie”.</li>`}</ol>
    </section>
    <section class="card" aria-labelledby="sp-h"><div class="rek-head"><div><h2 id="sp-h" style="margin:0">Specjaliści w Twojej firmie (${spec.length})</h2>
      <p class="small muted" style="margin:2px 0 0">Kto zna się na czym. Inne firmy mogą poprosić o radę w wymianie doświadczeń.</p></div><button class="btn sm" id="addspec">+ Dodaj specjalistę</button></div>
      <div class="grid" style="margin-top:12px">${spec.map((x) => cardSpec(x, { firma: false }).replace(/<\/div>\s*$/, `<div class="btnrow"><button class="btn ghost sm" data-es="${x.id}">Edytuj</button><button class="btn ghost sm" data-ds="${x.id}">Usuń</button></div></div>`)).join("") || `<p class="small muted">Nie dodano jeszcze specjalistów.</p>`}</div></section>
    ${!f.zatwierdzony ? `<div class="card notice"><b>Ten profil założyliśmy z danych publicznych.</b>
      <p class="small">Źródło: ${srcText(f.rejestr || f.zrodlo || "rejestry publiczne")}. Sprawdź dane, popraw je i zatwierdź. Dopiero wtedy profil jest Twój. Nie pobieramy danych z Facebooka.</p>
      <button class="btn" id="approve">Przejmuję i zatwierdzam profil</button></div>` : ""}
    <div class="cols">
      <div>
        <form id="pf" class="card">
          <h3>Dane firmy</h3>
          <label>Nazwa<input name="nazwa" value="${esc(f.nazwa)}" required></label>
          <label>Forma działalności<select name="forma">${formaOpts(f.forma)}</select></label>
          <div class="row"><label>NIP${f.nip ? " (z rejestru)" : ""}<input name="nip" inputmode="numeric" value="${esc(f.nip || "")}" ${f.nip ? "readonly" : ""}></label><label>REGON<input name="regon" inputmode="numeric" value="${esc(f.regon || "")}"></label></div>
          <label>Dokładny adres (ulica, numer, kod, miejscowość)<input name="adres" value="${esc(f.adres || "")}" placeholder="ul. Przykładowa 1, 23-200 Kraśnik"></label>
          <label>Miejscowość<input name="miejscowosc" value="${esc(f.miejscowosc || "")}"></label>
          <label>Opis<textarea name="opis" placeholder="Czym się zajmujecie, od kiedy, dla kogo">${esc(f.opis || "")}</textarea></label>
          <div class="lbl">Branże (możesz kilka)</div>${pickBranze(f.branze)}
          <h3 style="margin-top:8px">Oferta i potrzeby</h3>
          <label>Co oferujecie (każda pozycja w nowej linii)<textarea name="oferta">${esc(f.oferta.join("\n"))}</textarea></label>
          <label>Czego regularnie szukacie (każda pozycja w nowej linii)<textarea name="szukamy" placeholder="np. Transport chłodniczy\nSerwis maszyn">${esc(f.szukamy.join("\n"))}</textarea></label>
          <h3 style="margin-top:8px">Kontakt i powiadomienia</h3>
          <div class="row"><label>Telefon<input name="telefon" type="tel" inputmode="tel" value="${esc(f.telefon || "")}"></label><label>E-mail<input name="email" type="email" value="${esc(f.email || "")}"></label></div>
          <label>Strona www<input name="www" type="url" value="${esc(f.www || "")}" placeholder="https://"></label>
          <label class="check"><input type="checkbox" name="sms" ${f.sms ? "checked" : ""}> Powiadomienia SMS o ogłoszeniach z moich branż (dla osób bez e-maila)</label>
          <fieldset class="checks"><legend>Jak się z Wami kontaktować</legend>
            ${Object.entries(KONTAKT).map(([k, v]) => `<label><input type="checkbox" name="dostepnosc" value="${k}" ${f.dostepnosc.includes(k) ? "checked" : ""}> ${v}</label>`).join("")}</fieldset>
          <h3 style="margin-top:8px">Dostępność dla klientów</h3>
          <fieldset class="checks"><legend class="small muted">Zaznacz, jeśli Wasza firma jest na to przygotowana</legend>
            ${Object.entries(DOSTEP).map(([k, v]) => `<label><input type="checkbox" name="dostepnosc" value="${k}" ${f.dostepnosc.includes(k) ? "checked" : ""}> ${v}</label>`).join("")}</fieldset>
          <label>Zasięg okazji: <b id="zv">${f.zasieg}</b> km<input type="range" name="zasieg" min="5" max="100" step="5" value="${f.zasieg}"></label>
          <button class="btn">Zapisz profil</button>
        </form>
      </div>
      <aside>
        <div class="card"><h3>Kompletność profilu</h3>
          <div class="bar" style="margin:8px 0"><i style="width:${f.kompletnosc}%"></i></div>
          <div class="small">${f.kompletnosc}%${f.braki.length ? ` · brakuje: ${f.braki.join(", ")}` : " · profil kompletny"}</div>
          <p class="small muted">Pełny i zweryfikowany profil jest wyżej na listach pasujących wykonawców.</p>
          <p>${stars(f.ocena)} · ${pl(f.realizacje, "zlecenie", "zlecenia", "zleceń")}</p>
          ${!f.zweryfikowana ? `<p class="small muted">Weryfikacja: przyjdź do KCPiI z NIP/REGON albo zadzwoń. Operator nada znaczek ✓.</p>` : ""}
        </div>
        ${doOceny.length ? `<div class="card notice" style="margin-top:12px"><h3>Do ocenienia (${doOceny.length})</h3><p class="small">Zlecenie wykonane. Napisz krótką opinię, żeby pomóc innym firmom.</p>
          <div class="list">${doOceny.map((n) => `<a class="item" href="#/potrzeba/${n.id}"><div><b>${esc(n.tytul)}</b><div class="small muted">${esc(n.firmaId === S.me ? n.wykonawca?.nazwa : n.firma?.nazwa)}</div></div><span class="btn sm">Oceń</span></a>`).join("")}</div></div>` : ""}
        <div class="card" style="margin-top:12px"><h3>Okazje dla Ciebie (${okazje.length})</h3><p class="small muted">Otwarte ogłoszenia z Twoich branż do ${f.zasieg} km.</p>
          <div class="list">${okazje.map((n) => `<a class="item" href="#/potrzeba/${n.id}"><div><b>${esc(n.tytul)}</b><div class="small muted">${esc(n.firma.nazwa)}${n.km != null ? ` · ${kmf(n.km)}` : ""}${n.termin ? ` · do ${date(n.termin)}` : ""}</div></div></a>`).join("") || `<div class="small muted">Brak okazji. Dodaj branże albo zwiększ zasięg.</div>`}</div></div>
        <div class="card" style="margin-top:12px"><h3>Moje ogłoszenia</h3><div class="list" style="margin-top:8px">${f.ogloszenia.map(miniNeed).join("") || `<div class="small muted">Brak. <a href="#/">Dodaj ogłoszenie w giełdzie.</a></div>`}</div></div>
        <div class="card" style="margin-top:12px"><h3>Moje odpowiedzi</h3><div class="list" style="margin-top:8px">${akt.odpowiedzi.map((o) => `<a class="item" href="#/potrzeba/${o.potrzebaId}"><div><b>${esc(o.tytul)}</b><div class="small muted">${esc(o.cena || "")}</div></div><span class="status ${o.status === "przyjeta" ? "zrealizowana" : o.status === "odrzucona" ? "anulowana" : "otwarta"}">${o.status}</span></a>`).join("") || `<div class="small muted">Brak.</div>`}</div></div>
      </aside>
    </div>`;
  document.querySelectorAll("[data-dz]").forEach((b) => (b.onclick = () => { S.dzial = b.dataset.dz; vProfil(); }));
  $("#addspec").onclick = () => formSpec();
  document.querySelectorAll("[data-es]").forEach((b) => (b.onclick = () => formSpec(spec.find((x) => x.id === b.dataset.es))));
  document.querySelectorAll("[data-ds]").forEach((b) => (b.onclick = async () => { if (!confirm("Usunąć specjalistę z sieci?")) return; await api(`/specjalisci/${b.dataset.ds}/usun`, {}); toast("Usunięto"); vProfil(); }));
  const z = $("[name=zasieg]"); z.oninput = () => ($("#zv").textContent = z.value);
  $("#pf").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target), body = Object.fromEntries(fd);
    body.branze = fd.getAll("branze"); body.sms = fd.has("sms"); body.dostepnosc = fd.getAll("dostepnosc");
    body.oferta = body.oferta.split("\n"); body.szukamy = body.szukamy.split("\n");
    try { await api(`/firmy/${S.me}`, body); await loadFirmy(); toast("Zapisano profil"); vProfil(); } catch (err) { toast(err.message); }
  };
  $("#approve") && ($("#approve").onclick = async () => { await api(`/firmy/${S.me}/zatwierdz`, {}); toast("Profil jest teraz Twój"); vProfil(); });
}

// ---------- Łańcuchy dostaw ----------
async function vLancuchy() {
  const list = await api("/lancuchy");
  $("#app").innerHTML = `
    <div class="head"><div><h1>Łańcuchy dostawców</h1><div class="muted">Gdy do Twojego produktu potrzeba kilku firm, np. produkcja, nadruk i transport, ułóż etapy. Każdy etap trafia do firm z innej branży, a system liczy kilometry dostaw.</div></div>
      <button class="btn" id="newChain">+ Zbuduj łańcuch</button></div>
    <div class="list">${list.map((l) => `<a class="card" href="#/lancuch/${l.id}" style="display:block;margin-bottom:10px">
      <div class="tags" style="margin:0 0 6px"><span class="tag chain">${pl(l.etapy.length, "etap", "etapy", "etapów")}</span>${l.przyklad ? `<span class="tag ex">przykład</span>` : ""}<span class="tag ${l.gotowe === l.etapy.length ? "ok" : ""}">${l.gotowe}/${l.etapy.length} etapów ma wykonawcę</span></div>
      <h3>${esc(l.tytul)}</h3><div class="small muted">${esc(l.firma?.nazwa)}</div>
      <div class="small" style="margin-top:6px">${l.etapy.map((e) => `${esc(e.tytul)}`).join(" → ")}</div></a>`).join("") || `<div class="empty card">Brak łańcuchów.</div>`}</div>`;
  $("#newChain").onclick = formLancuch;
}
async function vLancuch(id) {
  const l = await api(`/lancuchy/${id}`), t = l.transport, mine = l.firmaId === S.me;
  $("#app").innerHTML = `
    <p><a href="#/lancuchy">← Łańcuchy</a></p>
    <div class="card">
      <div class="tags" style="margin:0 0 6px"><span class="tag chain">łańcuch dostawców</span>${l.przyklad ? `<span class="tag ex">przykład</span>` : ""}</div>
      <h1>${esc(l.tytul)}</h1>
      <div class="muted">Zamawia: <a href="#/firma/${l.firma.id}">${esc(l.firma.nazwa)}</a> · ${l.gotowe} z ${l.etapy.length} etapów ma już wykonawcę</div>
      ${l.opis ? `<p>${esc(l.opis)}</p>` : ""}
    </div>
    <h2>Etapy</h2>
    <div class="chainflow">${l.etapy.map((e, i) => `${i ? `<div class="arrow" aria-hidden="true">→</div>` : ""}<a class="step ${e.wykonawca ? "done" : ""}" href="#/potrzeba/${e.id}">
      <div class="num">${e.etap}</div><div class="small muted">${bName(e.branza)}</div><b>${esc(e.tytul)}</b>
      <div class="small">${e.ilosc ? "" + esc(e.ilosc) : ""}${e.termin ? " · " + date(e.termin) : ""}</div>
      <div class="small">${e.wykonawca ? `✔ <b>${esc(e.wykonawca.nazwa)}</b>${e.km != null ? ` · ${kmf(e.km)}` : ""}` : `szuka wykonawcy · ${pl(e.odpowiedzi, "oferta", "oferty", "ofert")}`}</div></a>`).join("")}</div>
    <h2>Dostawy na miejscu zamiast z daleka</h2>
    <div class="eco">
      <div><b>${kmf(t.kmLokalnie)}</b>łączna odległość do wybranych wykonawców z powiatu (${pl(t.etapow, "etap", "etapy", "etapów")})</div>
      <div><b>${kmf(t.kmGdybyZewnetrzni)}</b>gdyby te etapy robiły firmy spoza powiatu</div>
      <div><b>${kmf(Math.max(0, t.zaoszczedzone))}</b>mniej w jedną stronę przy każdej dostawie</div>
    </div>
    <p class="small muted">${esc(t.zalozenie)} Odległości lokalne liczymy w linii prostej między adresami firm.</p>
    <h2>Trasa towaru i czas jazdy</h2>
    <div class="card route" id="trasa" aria-live="polite"><p class="muted">Liczę trasę po drogach…</p></div>
    <form class="card routeform" id="trasaForm">
      <h3>Czas dojazdu między dowolnymi adresami</h3>
      <div class="row"><label>Skąd<input name="z" required autocomplete="street-address" placeholder="np. ul. Przemysłowa 21, Kraśnik"></label>
        <label>Dokąd<input name="do" required autocomplete="street-address" placeholder="np. ul. Lubelska 10, Janów Lubelski"></label></div>
      <div class="btnrow"><button class="btn">Policz czas jazdy</button></div>
      <div id="trasaWynik" aria-live="polite"></div>
    </form>
    ${mine ? "" : `<p>Twoja firma może wykonać któryś etap? Otwórz go i złóż ofertę.</p>`}`;
  trasaLancucha(id);
  $("#trasaForm").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target), out = $("#trasaWynik");
    out.innerHTML = `<p class="muted">Szukam adresów na mapie…</p>`;
    try {
      const r = await api(`/trasa?z=${encodeURIComponent(fd.get("z"))}&do=${encodeURIComponent(fd.get("do"))}`);
      out.innerHTML = `<div class="routeres"><div><b>${czas(r.min)}</b>jazdy</div><div><b>${kmf(r.km)}</b>po drogach</div></div>
        <p class="small muted">Z: ${esc(r.z.nazwa)}${dokl(r.z)}<br>Do: ${esc(r.do.nazwa)}${dokl(r.do)}</p><p class="small muted">${esc(r.opis)}</p>`;
    } catch (err) { out.innerHTML = `<p class="notice">${esc(err.message)}</p>`; }
  };
}
const dokl = (p) => p.dokladnosc && p.dokladnosc !== "adres" ? ` <b>(nie ma numeru na mapie, liczę do: ${p.dokladnosc === "ulica" ? "ulicy" : "środka miejscowości"})</b>` : "";
const czas = (min) => min == null ? "–" : min < 60 ? `${min} min` : `${Math.floor(min / 60)} godz.${min % 60 ? ` ${min % 60} min` : ""}`;
async function trasaLancucha(id) {
  let r;
  try { r = await api(`/lancuchy/${id}/trasa`); } catch (e) { const el = $("#trasa"); if (el) el.innerHTML = `<p class="muted">Nie udało się policzyć trasy: ${esc(e.message)}</p>`; return; }
  const el = $("#trasa");
  if (!el) return; // użytkownik przeszedł już do innego widoku
  if (r.punkty.length < 2) { el.innerHTML = `<p class="muted">Trasa pojawi się, gdy etapy dostaną wykonawców.</p>`; return; }
  const form = $("#trasaForm");
  if (form && !form.z.value) { form.z.value = r.punkty[0].adres || ""; form.do.value = r.punkty[r.punkty.length - 1].adres || ""; }
  el.innerHTML = `
    <div class="routeres"><div><b>${czas(r.razem.min)}</b>łącznie jazdy</div><div><b>${kmf(r.razem.km)}</b>po drogach</div><div><b>${r.punkty.length}</b>punkty na trasie</div></div>
    <ol class="routeline">${r.punkty.map((p, i) => `
      ${i ? `<li class="leg" style="--d:${i * 160}"><span>${r.odcinki[i - 1].km == null ? "brak adresu, nie da się policzyć" : `${czas(r.odcinki[i - 1].min)} · ${kmf(r.odcinki[i - 1].km)}${r.odcinki[i - 1].zrodlo === "szacunek" ? " (szacunek)" : ""}`}</span>${r.przewoznik ? `<em>wiezie: ${esc(r.przewoznik)}</em>` : ""}</li>` : ""}
      <li class="stop" style="--d:${i * 160}"><b><a href="#/firma/${p.id}">${esc(p.nazwa)}</a></b><span class="small muted">${esc(p.rola)}${p.adres ? ` · ${esc(p.adres)}` : ""}</span></li>`).join("")}
    </ol>
    <p class="small muted">${esc(r.opis)}</p>`;
}
function formLancuch() {
  const row = (i) => `<div class="stepform" data-step>
    <label>Etap ${i}: branża<select name="branza" required><option value="">wybierz…</option>${S.branze.map((b) => `<option value="${b.id}">${esc(b.nazwa)}</option>`).join("")}</select></label>
    <label>Co ma zrobić ta firma?<input name="tytul" required placeholder="np. nadruk logo"></label>
    <label>Ilość<input name="ilosc" placeholder="np. 500 szt."></label>
    <button type="button" class="btn ghost sm" data-del aria-label="Usuń etap">Usuń</button></div>`;
  modal(`<h2 style="margin-top:0">Zbuduj łańcuch dostawców</h2>
    <p class="small muted">Wypisz po kolei, kto jest potrzebny, żeby powstał Twój produkt. Każdy etap trafi do firm z innej branży, a Ty wybierzesz wykonawcę każdego etapu.</p>
    <form id="lf">
      <label>Twój produkt lub cel<input name="tytul" required placeholder="np. uchwyty stalowe z nadrukiem dostarczone do klienta"></label>
      <label>Opis (opcjonalnie)<textarea name="opis"></textarea></label>
      <div id="steps" style="display:grid;gap:8px">${row(1)}${row(2)}</div>
      <button type="button" class="btn ghost" id="addStep">+ Dodaj etap</button>
      <div class="row"><label>Termin całości<input type="date" name="termin"></label><label class="check" style="align-self:end"><input type="checkbox" name="pilne"> Pilne</label></div>
      <button class="btn">Opublikuj łańcuch</button>
    </form>`);
  const renum = () => document.querySelectorAll("[data-step]").forEach((r, i) => (r.querySelector("label").firstChild.textContent = `Etap ${i + 1}: branża`));
  const bindDel = () => document.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => { if (document.querySelectorAll("[data-step]").length > 2) { b.closest("[data-step]").remove(); renum(); } else toast("Łańcuch ma co najmniej 2 etapy"); }));
  bindDel();
  $("#addStep").onclick = () => { $("#steps").insertAdjacentHTML("beforeend", row(document.querySelectorAll("[data-step]").length + 1)); bindDel(); };
  $("#lf").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const etapy = [...document.querySelectorAll("[data-step]")].map((r) => ({ branza: r.querySelector("[name=branza]").value, tytul: r.querySelector("[name=tytul]").value, ilosc: r.querySelector("[name=ilosc]").value }));
    try { const l = await api("/lancuchy", { tytul: fd.get("tytul"), opis: fd.get("opis"), termin: fd.get("termin"), pilne: fd.has("pilne"), etapy }); close(); toast(`Opublikowano łańcuch: ${pl(l.etapy.length, "etap", "etapy", "etapów")}. Powiadomiono ${pl(l.powiadomiono, "firmę", "firmy", "firm")}.`); location.hash = `#/lancuch/${l.id}`; }
    catch (err) { toast(err.message); }
  };
}

// ---------- Panel KCPiI ----------
async function vPanel() {
  const p = await api("/panel");
  const max = Math.max(1, ...p.branze.map((b) => b.firmy + b.otwarte));
  $("#app").innerHTML = `
    <div class="head"><div><h1>Panel operatora sieci</h1><div class="muted">Obraz lokalnego rynku dla KCPiI i urzędu: tylko dane zbiorcze, bez szczegółów umów.</div></div>
      <button class="btn ghost sm" id="reset">Przywróć dane demo</button></div>
    <div class="kpis">
      <div class="card kpi"><b>${p.firmy}</b>firm w sieci<div class="small muted">${p.realne} realnych · ${p.zweryfikowane} zweryfikowanych</div></div>
      <div class="card kpi"><b>${p.otwarte}</b>otwartych potrzeb</div>
      <div class="card kpi"><b>${p.uzgodnione + p.zrealizowane}</b>współprac<div class="small muted">${p.zrealizowane} zrealizowanych</div></div>
      <div class="card kpi"><b>${p.sredniaOcena ?? "–"}</b>średnia ocena</div>
    </div>
    <div class="cols">
      <div class="card"><h3>Branże: podaż i popyt</h3>
        <p class="small muted chartdesc"><b>Jak czytać:</b> każdy wiersz to jedna branża. <b>Firmy</b> to liczba firm w sieci, które w niej działają (podaż). <b>Otwarte potrzeby</b> to ogłoszenia, na które czeka się na wykonawcę (popyt). <b>Zrealizowane</b> to zlecenia już wykonane. Długość paska to suma firm i otwartych potrzeb, czyli jak „żywa” jest branża w porównaniu z najaktywniejszą. Gdy potrzeby są, a firm brak, branża trafia do luk po prawej.</p>
        <table><tr><th>Branża</th><th>Firmy</th><th>Otwarte potrzeby</th><th>Zrealizowane</th><th style="width:30%"></th></tr>
        ${p.branze.filter((b) => b.firmy || b.otwarte || b.zrealizowane).map((b) => `<tr><td>${esc(b.nazwa)}</td><td>${b.firmy}</td><td>${b.otwarte}</td><td>${b.zrealizowane}</td>
          <td><div class="bar"><i style="width:${((b.firmy + b.otwarte) / max) * 100}%"></i></div></td></tr>`).join("")}</table>
      </div>
      <aside>
        <div class="card"><h3>Luki w łańcuchu dostaw</h3><p class="small muted">Firmy czegoś szukają, a w sieci nikt tego nie oferuje. Tu warto zaprosić firmy albo wesprzeć nową działalność.</p>
          <div class="list">${p.luki.map((l) => `<div class="item"><div><b>${esc(l.nazwa)}</b><div class="small muted">otwarte potrzeby: ${l.otwarte} · ${l.wniosek}</div></div><span class="tag warn">luka</span></div>`).join("") || `<div class="muted small">Brak luk.</div>`}</div></div>
        <div class="card" style="margin-top:12px"><h3>Prośby o kontakt (${p.kontakty.length})</h3><p class="small muted">Osoby, które wolą telefon, SMS, e-mail albo spotkanie zamiast aplikacji (np. starsze lub niesłyszące).</p>
          <div class="list">${p.kontakty.map((k) => `<div class="item"><div><b>${esc(k.imie)}</b> · ${{ telefon: "oddzwonić", sms: "SMS", email: "e-mail", spotkanie: "spotkanie" }[k.sposob]}<div class="small">${esc(k.telefon || k.email || "")}</div><div class="small muted">${esc(k.sprawa || "")}</div></div><button class="btn sm ghost" data-kz="${k.id}">Załatwione</button></div>`).join("") || `<div class="small muted">Brak nowych próśb.</div>`}</div></div>
        <div class="card" style="margin-top:12px"><h3>Baza kompetencji</h3><p class="small muted">${pl(p.specjalisci, "specjalista", "specjalistów", "specjalistów")} w firmach, ${pl(p.watki, "wątek", "wątki", "wątków")} wymiany doświadczeń. Najczęstsze umiejętności:</p>
          <table><tr><th>Umiejętność</th><th>Osoby</th><th>Firmy</th><th>Eksperci</th></tr>${p.kompetencje.map((u) => `<tr><td>${esc(u.nazwa)}</td><td>${u.osoby}</td><td>${u.firmy}</td><td>${u.eksperci}</td></tr>`).join("")}</table>
          <a class="small" href="#/wymiana/specjalisci">Wszyscy specjaliści →</a></div>
        <div class="card" style="margin-top:12px"><h3>Ostatnio zrealizowane</h3><div class="list" style="margin-top:8px">${p.ostatnieRealizacje.map((n) => `<a class="item" href="#/potrzeba/${n.id}"><div><b>${esc(n.tytul)}</b><div class="small muted">${esc(n.wykonawca?.nazwa)} · ${"★".repeat(n.gwiazdki || 0)}</div></div></a>`).join("")}</div><p class="small"><a href="#/zrealizowane">Wszystkie zrealizowane →</a></p></div>
        <div class="card" style="margin-top:12px"><h3>Ostatnie zdarzenia</h3><div class="small">${p.dziennik.map((d) => `<div style="padding:4px 0;border-bottom:1px solid var(--line)">${esc(d.tekst)}</div>`).join("")}</div></div>
      </aside>
    </div>`;
  document.querySelectorAll("[data-kz]").forEach((b) => (b.onclick = async () => { await api(`/kontakt/${b.dataset.kz}/zalatwione`, {}); toast("Oznaczono jako załatwione"); vPanel(); }));
  $("#reset").onclick = async () => { if (!confirm("Przywrócić dane demonstracyjne? Twoje zmiany znikną.")) return; await api("/reset", {}); await loadFirmy(); toast("Przywrócono dane demo"); route(); };
}

// ---------- Wymiana doświadczeń i specjaliści (v2.5) ----------
const POZ = { 1: "podstawowy", 2: "zaawansowany", 3: "ekspert" };
const dots = (n) => `<span class="lvl" aria-label="poziom: ${POZ[n]}" title="${POZ[n]}">${[1, 2, 3].map((i) => `<i class="${i <= n ? "on" : ""}"></i>`).join("")}</span>`;
const RODZ = { pytanie: "Pytanie", doswiadczenie: "Doświadczenie" };
function cardSpec(x, { firma = true } = {}) {
  return `<div class="card spec">
    <div class="spec-h"><div class="avatar sm" aria-hidden="true">${esc(x.imie.replace(/[^\p{L}]/gu, "").slice(0, 2).toUpperCase())}</div>
      <div><b>${esc(x.imie)}</b>${x.przyklad ? ` <span class="tag ex">przykład</span>` : ""}<div class="small muted">${esc(x.stanowisko || "")}${x.lata ? ` · ${pl(x.lata, "rok", "lata", "lat")} doświadczenia` : ""}</div>
      ${firma ? `<a class="small" href="#/firma/${x.firmaId}">${esc(x.firma?.nazwa || "")}</a>` : ""}</div></div>
    <div class="tags"><span class="tag">${bName(x.dziedzina)}</span>${x.konsultacje ? `<span class="tag ok">chętnie doradzi</span>` : `<span class="tag">nie konsultuje</span>`}${x.porady ? `<span class="tag">${pl(x.porady, "porada", "porady", "porad")}</span>` : ""}</div>
    <ul class="skills">${x.umiejetnosci.map((u) => `<li><span>${esc(u.nazwa)}</span>${dots(u.poziom)}</li>`).join("")}</ul>
    ${x.konsultacje && x.firmaId !== S.me ? `<button class="btn ghost sm" data-ask="${x.dziedzina}" data-who="${esc(x.imie)}">Zapytaj w wymianie</button>` : ""}
  </div>`;
}
function bindAsk() { document.querySelectorAll("[data-ask]").forEach((b) => (b.onclick = () => formWatek("pytanie", b.dataset.ask, b.dataset.who))); }
const branzaOpts = (sel) => S.branze.map((b) => `<option value="${b.id}" ${b.id === sel ? "selected" : ""}>${esc(b.nazwa)}</option>`).join("");
function formWatek(rodzaj = "pytanie", dz = "", who = "") {
  modal(`<h2 style="margin-top:0">${rodzaj === "pytanie" ? "Zadaj pytanie innym firmom" : "Podziel się doświadczeniem"}</h2>
    <p class="small muted">${rodzaj === "pytanie" ? "Specjaliści z tej dziedziny w innych firmach dostaną powiadomienie." : "Opisz, co Wam się sprawdziło albo czego unikać. Inne firmy mogą dopytać."}</p>
    <form id="wf"><input type="hidden" name="rodzaj" value="${rodzaj}">
      <label>Dziedzina<select name="dziedzina" required>${branzaOpts(dz || me()?.branze?.[0])}</select></label>
      <label>Tytuł<input name="tytul" required placeholder="${rodzaj === "pytanie" ? "np. Jak przygotować firmę do KSeF?" : "np. Wspólny transport z sąsiednią firmą"}"></label>
      <label>Treść<textarea name="tresc" required>${who ? `Pytanie do: ${esc(who)}. ` : ""}</textarea></label>
      <button class="btn">${rodzaj === "pytanie" ? "Zadaj pytanie" : "Opublikuj"}</button></form>`);
  $("#wf").onsubmit = async (e) => {
    e.preventDefault();
    try { const t = await api("/wymiana", Object.fromEntries(new FormData(e.target))); close();
      toast(t.powiadomiono ? `Powiadomiono ${pl(t.powiadomiono, "firmę", "firmy", "firm")} ze specjalistami` : "Opublikowano"); location.hash = `#/watek/${t.id}`; } catch (err) { toast(err.message); }
  };
}
async function vWymiana(tab) {
  S.wtab = tab === "specjalisci" ? "specjalisci" : "watki";
  const head = `<div class="head"><div><h1>Wymiana doświadczeń</h1><div class="muted">Firmy z powiatu pytają, radzą sobie nawzajem i pokazują swoich specjalistów.</div></div>
      <div class="btnrow"><button class="btn" id="askq">Zadaj pytanie</button><button class="btn ghost" id="share">Podziel się doświadczeniem</button></div></div>
    <div class="tabs" role="tablist"><a role="tab" class="tab ${S.wtab === "watki" ? "on" : ""}" aria-selected="${S.wtab === "watki"}" href="#/wymiana">Pytania i doświadczenia</a><a role="tab" class="tab ${S.wtab === "specjalisci" ? "on" : ""}" aria-selected="${S.wtab === "specjalisci"}" href="#/wymiana/specjalisci">Specjaliści w firmach</a></div>`;
  S.w = S.w || { rodzaj: "", bez: false, q: "", sq: "", u: "", kons: false };
  if (S.wtab === "watki") {
    const qs = new URLSearchParams(Object.entries({ dziedzina: S.filtr, rodzaj: S.w.rodzaj, bez_porad: S.w.bez ? 1 : "", q: S.w.q }).filter(([, v]) => v));
    const list = await api("/wymiana?" + qs);
    $("#app").innerHTML = head + `
      <form class="filters" id="wfil"><input name="q" value="${esc(S.w.q)}" placeholder="Szukaj w pytaniach" style="flex:1;min-width:180px">
        <select name="rodzaj"><option value="">Wszystko</option><option value="pytanie" ${S.w.rodzaj === "pytanie" ? "selected" : ""}>Tylko pytania</option><option value="doswiadczenie" ${S.w.rodzaj === "doswiadczenie" ? "selected" : ""}>Tylko doświadczenia</option></select>
        <label class="check"><input type="checkbox" name="bez" ${S.w.bez ? "checked" : ""}> Bez odpowiedzi</label><span class="small muted">${pl(list.length, "wątek", "wątki", "wątków")}</span></form>
      ${chips()}
      <div class="list">${list.map((t) => `<a class="item watek" href="#/watek/${t.id}"><div><div class="tags"><span class="tag ${t.rodzaj === "pytanie" ? "warn" : "ok"}">${RODZ[t.rodzaj]}</span><span class="tag">${bName(t.dziedzina)}</span>${t.przyklad ? `<span class="tag ex">przykład</span>` : ""}</div>
        <b>${esc(t.tytul)}</b><div class="small muted">${esc(t.firma?.nazwa)} · ${date(t.utworzono)}</div></div><span class="count">${t.porady}<small>${t.porady === 1 ? "porada" : "porad"}</small></span></a>`).join("") || `<div class="empty card">Nie ma jeszcze wątków. Zadaj pierwsze pytanie.</div>`}</div>`;
    const f = $("#wfil"), upd = () => { const d = new FormData(f); S.w.q = d.get("q"); S.w.rodzaj = d.get("rodzaj"); S.w.bez = !!d.get("bez"); vWymiana("watki"); };
    f.onchange = upd; f.onsubmit = (e) => { e.preventDefault(); upd(); };
  } else {
    const qs = new URLSearchParams(Object.entries({ dziedzina: S.filtr, q: S.w.sq, umiejetnosc: S.w.u, konsultacje: S.w.kons ? 1 : "" }).filter(([, v]) => v));
    const [list, umi] = await Promise.all([api("/specjalisci?" + qs), api("/umiejetnosci")]);
    $("#app").innerHTML = head + `
      <form class="filters" id="sfil"><input name="sq" value="${esc(S.w.sq)}" placeholder="Jakiej umiejętności szukasz? np. spawanie, KSeF, HACCP" style="flex:1;min-width:220px">
        <label class="check"><input type="checkbox" name="kons" ${S.w.kons ? "checked" : ""}> Tylko chętni do konsultacji</label><button class="btn sm">Szukaj</button><span class="small muted">${pl(list.length, "specjalista", "specjalistów", "specjalistów")}</span></form>
      <div class="chips" aria-label="Najczęstsze umiejętności"><button class="chip ${!S.w.u ? "on" : ""}" data-u="">Wszystkie umiejętności</button>${umi.slice(0, 14).map((u) => `<button class="chip ${S.w.u === u.nazwa ? "on" : ""}" data-u="${esc(u.nazwa)}">${esc(u.nazwa)} <small>${u.osoby}</small></button>`).join("")}</div>
      <p class="small muted">Pokazujemy tylko imię i inicjał, za zgodą pracownika. Kontakt zawsze przez firmę.</p>
      <div class="grid">${list.map((x) => cardSpec(x)).join("") || `<div class="empty card">Nikt nie pasuje. Zmień filtr albo zadaj pytanie w wymianie.</div>`}</div>`;
    const f = $("#sfil"); f.onsubmit = (e) => { e.preventDefault(); const d = new FormData(f); S.w.sq = d.get("sq"); S.w.kons = !!d.get("kons"); vWymiana("specjalisci"); };
    f.kons.onchange = () => f.requestSubmit();
    document.querySelectorAll("[data-u]").forEach((b) => (b.onclick = () => { S.w.u = b.dataset.u; vWymiana("specjalisci"); }));
    bindAsk();
  }
  bindChips(() => vWymiana(S.wtab));
  $("#askq").onclick = () => formWatek("pytanie", S.filtr);
  $("#share").onclick = () => formWatek("doswiadczenie", S.filtr);
}
async function vWatek(id) {
  const t = await api(`/wymiana/${id}`);
  const moi = (await api(`/firmy/${S.me}`)).specjalisci;
  $("#app").innerHTML = `
    <p><a href="#/wymiana">← Wymiana doświadczeń</a></p>
    <div class="cols">
      <div>
        <div class="card"><div class="tags"><span class="tag ${t.rodzaj === "pytanie" ? "warn" : "ok"}">${RODZ[t.rodzaj]}</span><span class="tag">${bName(t.dziedzina)}</span>${t.przyklad ? `<span class="tag ex">przykład</span>` : ""}</div>
          <h1>${esc(t.tytul)}</h1><div class="small muted"><a href="#/firma/${t.firmaId}">${esc(t.firma?.nazwa)}</a> · ${date(t.utworzono)}</div>
          <p class="pre">${esc(t.tresc)}</p></div>
        <h2>${t.rodzaj === "pytanie" ? "Odpowiedzi" : "Komentarze"} (${t.porady.length})</h2>
        <div class="list">${t.porady.map((a) => `<div class="item porada"><div style="flex:1">
            <div><b><a href="#/firma/${a.firmaId}">${esc(a.firma?.nazwa)}</a></b>${a.specjalista ? ` · ${esc(a.specjalista.imie)}, ${esc(a.specjalista.stanowisko || "")}` : ""} <span class="small muted">· ${date(a.utworzono)}</span></div>
            ${a.specjalista ? `<div class="tags">${a.specjalista.umiejetnosci.slice(0, 3).map((u) => `<span class="tag">${esc(u.nazwa)} · ${u.opis}</span>`).join("")}</div>` : ""}
            <p class="pre">${esc(a.tresc)}</p>
            <button class="btn ghost sm" data-pom="${a.id}" aria-pressed="${a.pomocneOd.includes(S.me)}" ${a.firmaId === S.me ? "disabled" : ""}>Pomocne (${a.pomocne})</button></div></div>`).join("") || `<div class="empty card">Jeszcze nikt nie odpowiedział. Firmy ze specjalistami z tej dziedziny dostały powiadomienie.</div>`}</div>
        <form id="pf2" class="card" style="margin-top:12px"><h3>${t.firmaId === S.me ? "Dopisz coś" : "Podziel się wiedzą"}</h3>
          ${moi.length ? `<label>Odpowiada<select name="specjalistaId"><option value="">Firma (bez wskazania osoby)</option>${moi.map((x) => `<option value="${x.id}">${esc(x.imie)}, ${esc(x.stanowisko || "")}</option>`).join("")}</select></label>` : ""}
          <label>Treść<textarea name="tresc" required placeholder="Co wiecie z praktyki? Co się sprawdziło, czego unikać?"></textarea></label>
          <button class="btn">Wyślij</button></form>
      </div>
      <aside>
        <div class="card"><h3>Kto może pomóc</h3><p class="small muted">Specjaliści z innych firm. Wynik to suma punktów: dziedzina, pasujące umiejętności, doświadczenie.</p>
          <ol class="reklist">${t.polecani.map((x) => `<li><a href="#/firma/${x.firmaId}"><span class="score">${x.wynik}</span><span class="rt"><b>${esc(x.imie)}</b><span class="small muted">${esc(x.stanowisko || "")} · ${esc(x.firma?.nazwa)}</span><span class="why">${x.powody.map((p) => `<span>${esc(p)}</span>`).join("")}</span></span></a></li>`).join("") || `<li class="small muted">Brak specjalistów z tej dziedziny w sieci. KCPiI widzi to w panelu.</li>`}</ol></div>
      </aside>
    </div>`;
  document.querySelectorAll("[data-pom]").forEach((b) => (b.onclick = async () => { try { await api(`/porady/${b.dataset.pom}/pomocna`, {}); vWatek(id); } catch (e) { toast(e.message); } }));
  $("#pf2").onsubmit = async (e) => { e.preventDefault(); try { await api(`/wymiana/${id}/porady`, Object.fromEntries(new FormData(e.target))); toast("Dziękujemy za podzielenie się wiedzą"); vWatek(id); } catch (err) { toast(err.message); } };
}
function formSpec(x = null) {
  modal(`<h2 style="margin-top:0">${x ? "Edytuj specjalistę" : "Dodaj specjalistę"}</h2>
    <p class="small muted">Pokaż, kto w Twojej firmie zna się na czym. Inne firmy mogą poprosić o radę, a KCPiI widzi, jakie kompetencje są w powiecie. Podaj tylko imię i inicjał nazwiska.</p>
    <form id="sf">
      <div class="row"><label>Imię i inicjał<input name="imie" required value="${esc(x?.imie || "")}" placeholder="np. Marek K."></label><label>Stanowisko<input name="stanowisko" value="${esc(x?.stanowisko || "")}" placeholder="np. Operator CNC"></label></div>
      <div class="row"><label>Dziedzina<select name="dziedzina">${branzaOpts(x?.dziedzina || me()?.branze?.[0])}</select></label><label>Lata doświadczenia<input name="lata" type="number" min="0" max="60" value="${x?.lata ?? ""}"></label></div>
      <label>Umiejętności: każda w nowej linii, po dwukropku poziom (1 podstawowy, 2 zaawansowany, 3 ekspert)
        <textarea name="umiejetnosci" required placeholder="Spawanie TIG: 3&#10;Czytanie rysunku technicznego: 2">${x ? esc(x.umiejetnosci.map((u) => `${u.nazwa}: ${u.poziom}`).join("\n")) : ""}</textarea></label>
      <label class="check"><input type="checkbox" name="konsultacje" ${!x || x.konsultacje ? "checked" : ""}> Chętnie doradzi innym firmom w wymianie doświadczeń</label>
      ${x ? "" : `<label class="check"><input type="checkbox" name="zgoda" required> Pracownik zgodził się na pokazanie imienia, inicjału i umiejętności w sieci</label>`}
      <button class="btn">Zapisz</button></form>`);
  $("#sf").onsubmit = async (e) => {
    e.preventDefault();
    const b = Object.fromEntries(new FormData(e.target)); b.konsultacje = !!b.konsultacje; b.zgoda = !!b.zgoda;
    try { await api(x ? `/specjalisci/${x.id}` : "/specjalisci", b); close(); toast("Zapisano"); route(); } catch (err) { toast(err.message); }
  };
}

init().catch((e) => ($("#app").innerHTML = `<p class="empty">Nie można połączyć z serwerem: ${esc(e.message)}</p>`));
