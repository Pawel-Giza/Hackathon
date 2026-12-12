// Kraśnik Razem – frontend (bez bibliotek). Dane z API serwera (server.js).
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const S = { me: new URLSearchParams(location.search).get("jako") || localStorage.getItem("kr-me") || "firma-x", branze: [], B: {}, formy: [], F: {}, kontakt: null, firmy: [], filtr: "", q: "" };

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
const bName = (id) => S.B[id] ? `${S.B[id].ikona} ${S.B[id].nazwa}` : id;
const date = (d) => d ? new Date(d).toLocaleDateString("pl-PL", { day: "numeric", month: "short", year: "numeric" }) : "";
const me = () => S.firmy.find((f) => f.id === S.me);
const pickBranze = (sel = []) => `<div class="pick">${S.branze.map((b) => `<label><input type="checkbox" name="branze" value="${b.id}" ${sel.includes(b.id) ? "checked" : ""}><span>${b.ikona} ${esc(b.nazwa)}</span></label>`).join("")}</div>`;
const formaName = (id) => S.F[id]?.nazwa || id || "";
const quote = (o) => o ? `<div class="quote"><span class="stars">${"★".repeat(o.gwiazdki)}</span> „${esc(o.komentarz)}” <span class="muted">– ${esc(o.od)}</span></div>` : "";
const srcText = (t) => esc(String(t || "").replace(/https?:\/\/(www\.)?([^/\s;]+)\S*/g, "$2"));

// ---------- start ----------
async function init() {
  const meta = await api("/meta");
  S.branze = meta.branze; S.B = Object.fromEntries(meta.branze.map((b) => [b.id, b]));
  S.formy = meta.formy; S.F = Object.fromEntries(meta.formy.map((f) => [f.id, f])); S.kontakt = meta.kontakt;
  await loadFirmy();
  foot();
  window.addEventListener("hashchange", route);
  route();
}
async function loadFirmy() {
  S.firmy = await api("/firmy");
  if (!S.firmy.some((f) => f.id === S.me)) S.me = S.firmy.some((f) => f.id === "firma-x") ? "firma-x" : S.firmy[0]?.id;
  localStorage.setItem("kr-me", S.me);
  $("#as").innerHTML = S.firmy.map((f) => `<option value="${f.id}" ${f.id === S.me ? "selected" : ""}>${esc(f.nazwa)}</option>`).join("")
    + `<option value="__new">+ Dołącz nową firmę…</option>`;
}
$("#as").addEventListener("change", (e) => {
  if (e.target.value === "__new") { e.target.value = S.me; return formFirma(); }
  S.me = e.target.value; localStorage.setItem("kr-me", S.me); toast(`Konto firmy: ${me().nazwa}`); route();
});

function route() {
  const [, v = "", id] = location.hash.split("/");
  const tab = { "": "gielda", potrzeba: "gielda", firma: "firmy" }[v] || v;
  document.querySelectorAll("#nav a").forEach((a) => a.classList.toggle("on", a.dataset.v === tab));
  S.view = tab; side();
  const views = { "": vGielda, potrzeba: vPotrzeba, firmy: vFirmy, firma: vFirma, panel: vPanel, profil: vProfil, zrealizowane: vZrealizowane };
  (views[v] || vGielda)(id).catch((e) => ($("#app").innerHTML = `<p class="empty">${esc(e.message)}</p>`));
  window.scrollTo(0, 0);
}

// ---------- Boczny pasek: wszystkie branże ----------
async function side() {
  const filterable = ["gielda", "firmy", "zrealizowane"].includes(S.view);
  const p = await api("/panel");
  const cnt = Object.fromEntries(p.branze.map((b) => [b.id, b]));
  const num = (b) => S.view === "firmy" ? cnt[b.id].firmy : S.view === "zrealizowane" ? cnt[b.id].zrealizowane : cnt[b.id].otwarte;
  const label = { gielda: "otwarte ogłoszenia", firmy: "firmy w sieci", zrealizowane: "zrealizowane zlecenia" }[S.view] || "otwarte ogłoszenia";
  $("#side").innerHTML = `
    <div class="sidebox"><div class="sidehead">Branże <span class="small muted">· ${label}</span></div>
      <a class="sb ${!S.filtr ? "on" : ""}" data-b=""><span>Wszystkie branże</span></a>
      ${S.branze.map((b) => `<a class="sb ${S.filtr === b.id ? "on" : ""}" data-b="${b.id}"><span>${b.ikona} ${esc(b.nazwa)}</span><em>${num(b)}</em></a>`).join("")}
    </div>
    ${S.kontakt ? `<div class="sidebox help"><b>☎️ Infolinia dla interesantów</b><a href="tel:${S.kontakt.telefon.replace(/\s/g, "")}" class="tel">${esc(S.kontakt.telefon)}</a>
      <div class="small muted">${esc(S.kontakt.godziny)} · ${esc(S.kontakt.miejsce)}${S.kontakt.przyklad ? "<br><i>numer przykładowy</i>" : ""}</div></div>` : ""}`;
  document.querySelectorAll(".sb").forEach((a) => (a.onclick = () => {
    S.filtr = a.dataset.b;
    if (!filterable) location.hash = "#/"; else route();
  }));
}
function foot() {
  const k = S.kontakt;
  $("#foot").innerHTML = `<div>Kraśnik Razem · sieć współpracy firm powiatu kraśnickiego · <a href="/">strona główna</a></div>
    ${k ? `<div>☎️ Infolinia: <a href="tel:${k.telefon.replace(/\s/g, "")}">${esc(k.telefon)}</a> (${esc(k.godziny)})${k.przyklad ? " · numer przykładowy" : ""}</div>` : ""}`;
}

// ---------- Giełda potrzeb ----------
async function vGielda() {
  const list = await api(`/potrzeby?status=otwarta${S.filtr ? "&branza=" + S.filtr : ""}${S.q ? "&q=" + encodeURIComponent(S.q) : ""}`);
  $("#app").innerHTML = `
    <div class="head">
      <div><h1>Giełda potrzeb</h1><div class="muted">Firmy z powiatu kraśnickiego piszą, czego potrzebują. Lokalni wykonawcy odpowiadają.</div></div>
      <button class="btn" id="add">+ Dodaj potrzebę</button>
    </div>
    <div class="search"><input id="q" placeholder="Szukaj ogłoszeń, np. transport, druk, CNC…" value="${esc(S.q)}"></div>
    ${chips()}
    <div class="grid">${list.map(cardNeed).join("") || `<div class="empty card">Brak otwartych ogłoszeń w tej branży. <a href="#" id="add2">Dodaj pierwsze.</a></div>`}</div>`;
  bindChips(vGielda);
  $("#q").addEventListener("change", (e) => { S.q = e.target.value.trim(); vGielda(); });
  $("#add").onclick = formPotrzeba; $("#add2") && ($("#add2").onclick = (e) => { e.preventDefault(); formPotrzeba(); });
}
function chips() {
  return `<div class="chips mobile-only"><button class="chip ${S.filtr ? "" : "on"}" data-b="">Wszystkie</button>${S.branze.map((b) =>
    `<button class="chip ${S.filtr === b.id ? "on" : ""}" data-b="${b.id}">${b.ikona} ${esc(b.nazwa)}</button>`).join("")}</div>`;
}
function bindChips(view) { document.querySelectorAll(".chip").forEach((c) => (c.onclick = () => { S.filtr = c.dataset.b; view(); })); }
function cardNeed(n) {
  return `<a class="card" href="#/potrzeba/${n.id}">
    <div class="tags" style="margin:0 0 6px"><span class="tag">${bName(n.branza)}</span>${n.przyklad ? `<span class="tag ex">przykład</span>` : ""}</div>
    <h3>${esc(n.tytul)}</h3>
    <div class="small muted">${esc(n.firma?.nazwa)}${n.firma?.zweryfikowana ? " ✓" : ""}</div>
    <div class="meta">${n.ilosc ? `<span>📦 ${esc(n.ilosc)}</span>` : ""}${n.budzet ? `<span>💰 ${esc(n.budzet)}</span>` : ""}${n.termin ? `<span>📅 do ${date(n.termin)}</span>` : ""}<span>💬 ${n.odpowiedzi}</span></div>
  </a>`;
}
function formPotrzeba() {
  modal(`<h2 style="margin-top:0">Czego potrzebujesz?</h2>
    <p class="small muted">Ogłoszenie trafi do firm z wybranej branży. Konto: <b>${esc(me()?.nazwa)}</b>.</p>
    <form id="f">
      <label>Branża wykonawcy<select name="branza" required><option value="">wybierz…</option>${S.branze.map((b) => `<option value="${b.id}">${b.ikona} ${esc(b.nazwa)}</option>`).join("")}</select></label>
      <label>Tytuł<input name="tytul" required placeholder="np. Transport palet do Lublina"></label>
      <label>Opis<textarea name="opis" placeholder="Co dokładnie, wymagania, miejsce"></textarea></label>
      <div class="row"><label>Ilość / zakres<input name="ilosc" placeholder="np. 20 palet"></label><label>Budżet<input name="budzet" placeholder="np. do 3 000 zł"></label></div>
      <label>Potrzebne do<input type="date" name="termin"></label>
      <button class="btn">Opublikuj</button>
    </form>`);
  $("#f").onsubmit = async (e) => {
    e.preventDefault();
    try { const n = await api("/potrzeby", Object.fromEntries(new FormData(e.target))); close(); toast(`Opublikowano. Powiadomiono ${n.powiadomiono} firm z branży${n.sms ? `, w tym ${n.sms} SMS-em` : ""}.`); location.hash = `#/potrzeba/${n.id}`; }
    catch (err) { toast(err.message); }
  };
}

// ---------- Szczegóły ogłoszenia ----------
async function vPotrzeba(id) {
  const n = await api(`/potrzeby/${id}`);
  const mine = n.firmaId === S.me, canReply = n.status === "otwarta" && !mine;
  const myRating = n.ocena.find((o) => o.odId === S.me);
  $("#app").innerHTML = `
    <p><a href="#/">← Giełda potrzeb</a></p>
    <div class="cols">
      <div>
        <div class="card">
          <div class="tags" style="margin:0 0 6px"><span class="tag">${bName(n.branza)}</span><span class="status ${n.status}">${n.status}</span>${n.przyklad ? `<span class="tag ex">przykład</span>` : ""}</div>
          <h1>${esc(n.tytul)}</h1>
          <div class="muted">Zgłasza: <a href="#/firma/${n.firma.id}">${esc(n.firma.nazwa)}</a> ${n.firma.zweryfikowana ? `<span class="tag ok">✓</span>` : ""}</div>
          ${n.opis ? `<p>${esc(n.opis)}</p>` : ""}
          <div class="meta">${n.ilosc ? `<span>📦 ${esc(n.ilosc)}</span>` : ""}${n.budzet ? `<span>💰 ${esc(n.budzet)}</span>` : ""}${n.termin ? `<span>📅 do ${date(n.termin)}</span>` : ""}</div>
          ${n.zrodlo ? `<p class="small muted">Źródło: ${n.zrodlo.startsWith("http") ? `<a href="${esc(n.zrodlo)}" target="_blank" rel="noopener">${esc(new URL(n.zrodlo).hostname)}</a>` : esc(n.zrodlo)}</p>` : ""}
          ${n.wykonawca ? `<p>Wykonawca: <a href="#/firma/${n.wykonawca.id}"><b>${esc(n.wykonawca.nazwa)}</b></a>${n.uzgodnionyTermin ? ` · termin ${date(n.uzgodnionyTermin)}` : ""}</p>` : ""}
          ${mine && n.status === "uzgodniona" ? `<button class="btn" id="done">Potwierdź realizację</button>` : ""}
          ${mine && n.status === "otwarta" ? `<button class="btn ghost sm" id="cancel">Anuluj ogłoszenie</button>` : ""}
        </div>

        <h2>Odpowiedzi (${n.lista.length})</h2>
        <div class="list">${n.lista.map((o) => `
          <div class="item"><div>
            <a href="#/firma/${o.firma.id}"><b>${esc(o.firma.nazwa)}</b></a> ${o.firma.zweryfikowana ? `<span class="tag ok">✓</span>` : ""} ${stars(o.firma.ocena)}
            <div>${esc(o.wiadomosc)}</div>
            <div class="small muted">${o.cena ? "Cena: " + esc(o.cena) : ""}${o.termin ? " · termin: " + date(o.termin) : ""}${o.status !== "wyslana" ? ` · <b>${o.status}</b>` : ""}</div>
          </div>${mine && n.status === "otwarta" ? `<button class="btn sm" data-acc="${o.id}" data-t="${o.termin || ""}">Wybierz</button>` : ""}</div>`).join("") || `<div class="muted">Jeszcze nikt nie odpowiedział.</div>`}
        </div>

        ${canReply ? `<h2>Zaproponuj współpracę</h2>
          <form id="reply" class="card">
            <label>Wiadomość<textarea name="wiadomosc" required placeholder="Co proponujesz, doświadczenie, warunki"></textarea></label>
            <div class="row"><label>Cena<input name="cena" placeholder="np. 2 500 zł"></label><label>Termin realizacji<input type="date" name="termin"></label></div>
            <button class="btn">Wyślij jako ${esc(me()?.nazwa)}</button>
          </form>` : ""}

        ${n.status === "zrealizowana" && (mine || n.wykonawcaId === S.me) ? `<h2>Ocena współpracy</h2>
          <form id="rate" class="card">
            <label>Jak oceniasz ${esc(mine ? n.wykonawca.nazwa : n.firma.nazwa)}?<select name="gwiazdki">${[5, 4, 3, 2, 1].map((g) => `<option value="${g}" ${myRating?.gwiazdki === g ? "selected" : ""}>${"★".repeat(g)}</option>`).join("")}</select></label>
            <label>Opinia<input name="komentarz" value="${esc(myRating?.komentarz || "")}" placeholder="np. terminowo i rzetelnie"></label>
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
  $("#reply") && ($("#reply").onsubmit = R(async (e) => { await api(`/potrzeby/${id}/odpowiedzi`, Object.fromEntries(new FormData(e.target))); toast("Wysłano odpowiedź"); }));
  document.querySelectorAll("[data-acc]").forEach((b) => (b.onclick = R(async () => { await api(`/odpowiedzi/${b.dataset.acc}/przyjmij`, { termin: b.dataset.t || null }); toast("Wybrano wykonawcę. Termin uzgodniony."); })));
  $("#done") && ($("#done").onclick = R(async () => { await api(`/potrzeby/${id}/zrealizowana`, {}); toast("Zrealizowano. Wystaw ocenę wykonawcy."); }));
  $("#cancel") && ($("#cancel").onclick = R(async () => { await api(`/potrzeby/${id}/anuluj`, {}); toast("Anulowano"); }));
  $("#rate") && ($("#rate").onsubmit = R(async (e) => { await api(`/potrzeby/${id}/ocena`, Object.fromEntries(new FormData(e.target))); toast("Dziękujemy za ocenę"); }));
}

// ---------- Firmy ----------
async function vFirmy() {
  const list = await api(`/firmy${S.filtr ? "?branza=" + S.filtr : ""}`);
  $("#app").innerHTML = `
    <div class="head">
      <div><h1>Firmy w sieci</h1><div class="muted">${list.length} podmiotów · wizytówki, oferta, oceny po wykonanych zleceniach</div></div>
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
    <div class="meta"><span>${stars(f.ocena)}</span>${f.realizacje ? `<span>✔ ${f.realizacje} zleceń</span>` : ""}</div>
    ${quote(f.opinia)}
  </a>`;
}
async function vFirma(id) {
  const f = await api(`/firmy/${id}`);
  const isOp = me()?.typ === "instytucja";
  $("#app").innerHTML = `
    <p><a href="#/firmy">← Firmy</a>${id === S.me ? ` · <a href="#/profil">✏️ Edytuj mój profil</a>` : ""}</p>
    <div class="cols">
      <div>
        <div class="card">
          <h1>${esc(f.nazwa)}</h1>
          <div class="muted">📍 ${esc(f.adres || f.miejscowosc || "adres nieuzupełniony")}</div>
          <div class="small muted">${[f.forma && esc(formaName(f.forma)), f.nip && "NIP " + esc(f.nip), f.regon && "REGON " + esc(f.regon), f.krs && "KRS " + esc(f.krs)].filter(Boolean).join(" · ")}</div>
          <div class="tags">${f.branze.map((b) => `<span class="tag">${bName(b)}</span>`).join("")} ${badge(f)}</div>
          ${f.opis ? `<p>${esc(f.opis)}</p>` : ""}
          ${f.oferta.length ? `<h3 style="margin-top:12px">Oferta</h3><ul>${f.oferta.map((o) => `<li>${esc(o)}</li>`).join("")}</ul>` : ""}
          ${f.szukamy.length ? `<h3 style="margin-top:12px">Czego regularnie szukamy</h3><div class="tags">${f.szukamy.map((x) => `<span class="tag warn">${esc(x)}</span>`).join("")}</div>` : ""}
          <div class="contact">${f.telefon ? `<a class="btn" href="tel:${esc(f.telefon.replace(/\s/g, ""))}">📞 Zadzwoń</a>` : ""}${f.email ? `<a class="btn ghost" href="mailto:${esc(f.email)}">✉️ E-mail</a>` : ""}${f.www ? `<a class="btn ghost" href="${esc(f.www)}" target="_blank" rel="noopener">🌐 Strona</a>` : ""}</div>
          ${f.zrodlo ? `<p class="small muted">Źródło danych: ${srcText(f.zrodlo)}</p>` : ""}
          ${isOp && !f.zweryfikowana ? `<button class="btn sm" id="ver">✓ Zweryfikuj firmę (KCPiI)</button>` : ""}
        </div>
        <h2>Oceny i komentarze (${f.opinie.length})</h2>
        ${f.opinie.length ? `<div class="card dist"><div class="big">${f.ocena.avg}<span class="stars">★</span></div><div>${[5, 4, 3, 2, 1].map((g) => { const c = f.opinie.filter((o) => o.gwiazdki === g).length; return `<div class="drow"><span>${g}★</span><div class="bar"><i style="width:${(c / f.opinie.length) * 100}%"></i></div><span>${c}</span></div>`; }).join("")}</div></div>` : ""}
        <div class="list">${f.opinie.map((o) => `<div class="item review"><div><div><span class="stars">${"★".repeat(o.gwiazdki)}${"☆".repeat(5 - o.gwiazdki)}</span> <b>${esc(o.od)}</b> <span class="small muted">· ${date(o.utworzono)}</span></div><div class="rtext">${esc(o.komentarz || "(bez komentarza)")}</div><div class="small muted">Zlecenie: ${esc(o.tytul)}</div></div></div>`).join("") || `<div class="muted">Brak opinii. Opinię można wystawić tylko po zleceniu zrealizowanym w systemie, więc nie da się jej dopisać „od znajomego”.</div>`}</div>
      </div>
      <aside>
        <div class="card"><h3>Wiarygodność</h3>
          <p>${stars(f.ocena)}</p>
          <p class="small">${f.zweryfikowana ? "✓ Zweryfikowana przez operatora sieci" : "Jeszcze niezweryfikowana"}<br>${f.zatwierdzony ? "✓ Profil zatwierdzony przez firmę" : "Profil z danych publicznych, czeka na przejęcie przez firmę"}<br>✔ ${f.realizacje} zrealizowanych zleceń w sieci</p>
        </div>
        ${f.ogloszenia.length ? `<div class="card" style="margin-top:12px"><h3>Ogłoszenia firmy</h3><div class="list" style="margin-top:8px">${f.ogloszenia.map(miniNeed).join("")}</div></div>` : ""}
        ${f.wykonane.length ? `<div class="card" style="margin-top:12px"><h3>Wykonane zlecenia</h3><div class="list" style="margin-top:8px">${f.wykonane.map(miniNeed).join("")}</div></div>` : ""}
      </aside>
    </div>`;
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
    <div class="head"><div><h1>Zrealizowane zlecenia</h1><div class="muted">${list.length} zleceń wykonanych przez lokalne firmy${avg ? ` · średnia ocena ${avg.toFixed(1)} ★` : ""}. Każda ocena pochodzi z prawdziwej realizacji w systemie.</div></div></div>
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
  const [f, okazje, akt] = await Promise.all([api(`/firmy/${S.me}`), api(`/firmy/${S.me}/okazje`), api(`/firmy/${S.me}/aktywnosc`)]);
  $("#app").innerHTML = `
    <div class="card account">
      <div class="avatar">${esc(f.nazwa.replace(/[^\p{L}]/gu, "").slice(0, 2).toUpperCase())}</div>
      <div class="acc-main"><div class="small muted">Konto firmy</div><h1>${esc(f.nazwa)}</h1>
        <div class="small">${[f.forma && esc(formaName(f.forma)), f.nip && "NIP " + esc(f.nip), f.regon && "REGON " + esc(f.regon), f.krs && "KRS " + esc(f.krs)].filter(Boolean).join(" · ") || "uzupełnij formę działalności i NIP/REGON"}</div>
        <div class="small muted">📍 ${esc(f.adres || "uzupełnij dokładny adres")}</div></div>
      <div class="acc-stats"><div><b>${f.ocena.avg ?? "–"}</b>ocena</div><div><b>${f.realizacje}</b>zleceń</div><div><b>${f.kompletnosc}%</b>profil</div></div>
      <a class="btn ghost sm" href="#/firma/${f.id}">Podgląd wizytówki</a>
    </div>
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
          <label>Zasięg okazji: <b id="zv">${f.zasieg}</b> km<input type="range" name="zasieg" min="5" max="100" step="5" value="${f.zasieg}"></label>
          <button class="btn">Zapisz profil</button>
        </form>
      </div>
      <aside>
        <div class="card"><h3>Kompletność profilu</h3>
          <div class="bar" style="margin:8px 0"><i style="width:${f.kompletnosc}%"></i></div>
          <div class="small">${f.kompletnosc}%${f.braki.length ? ` · brakuje: ${f.braki.join(", ")}` : " · profil kompletny"}</div>
          <p class="small muted">Pełny i zweryfikowany profil jest wyżej na listach pasujących wykonawców.</p>
          <p>${stars(f.ocena)} · ✔ ${f.realizacje} zleceń</p>
          ${!f.zweryfikowana ? `<p class="small muted">Weryfikacja: przyjdź do KCPiI z NIP/REGON albo zadzwoń. Operator nada znaczek ✓.</p>` : ""}
        </div>
        <div class="card" style="margin-top:12px"><h3>Okazje dla Ciebie (${okazje.length})</h3><p class="small muted">Otwarte ogłoszenia z Twoich branż do ${f.zasieg} km.</p>
          <div class="list">${okazje.map((n) => `<a class="item" href="#/potrzeba/${n.id}"><div><b>${esc(n.tytul)}</b><div class="small muted">${esc(n.firma.nazwa)}${n.km != null ? ` · ${n.km} km` : ""}${n.termin ? ` · do ${date(n.termin)}` : ""}</div></div></a>`).join("") || `<div class="small muted">Brak okazji. Dodaj branże albo zwiększ zasięg.</div>`}</div></div>
        <div class="card" style="margin-top:12px"><h3>Moje ogłoszenia</h3><div class="list" style="margin-top:8px">${f.ogloszenia.map(miniNeed).join("") || `<div class="small muted">Brak. <a href="#/">Dodaj potrzebę w giełdzie.</a></div>`}</div></div>
        <div class="card" style="margin-top:12px"><h3>Moje odpowiedzi</h3><div class="list" style="margin-top:8px">${akt.odpowiedzi.map((o) => `<a class="item" href="#/potrzeba/${o.potrzebaId}"><div><b>${esc(o.tytul)}</b><div class="small muted">${esc(o.cena || "")}</div></div><span class="status ${o.status === "przyjeta" ? "zrealizowana" : o.status === "odrzucona" ? "anulowana" : "otwarta"}">${o.status}</span></a>`).join("") || `<div class="small muted">Brak.</div>`}</div></div>
      </aside>
    </div>`;
  const z = $("[name=zasieg]"); z.oninput = () => ($("#zv").textContent = z.value);
  $("#pf").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target), body = Object.fromEntries(fd);
    body.branze = fd.getAll("branze"); body.sms = fd.has("sms");
    body.oferta = body.oferta.split("\n"); body.szukamy = body.szukamy.split("\n");
    try { await api(`/firmy/${S.me}`, body); await loadFirmy(); toast("Zapisano profil"); vProfil(); } catch (err) { toast(err.message); }
  };
  $("#approve") && ($("#approve").onclick = async () => { await api(`/firmy/${S.me}/zatwierdz`, {}); toast("Profil jest teraz Twój"); vProfil(); });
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
        ${p.branze.filter((b) => b.firmy || b.otwarte || b.zrealizowane).map((b) => `<tr><td>${b.ikona} ${esc(b.nazwa)}</td><td>${b.firmy}</td><td>${b.otwarte}</td><td>${b.zrealizowane}</td>
          <td><div class="bar"><i style="width:${((b.firmy + b.otwarte) / max) * 100}%"></i></div></td></tr>`).join("")}</table>
      </div>
      <aside>
        <div class="card"><h3>Luki w łańcuchu dostaw</h3><p class="small muted">Firmy czegoś szukają, a w sieci prawie nikt tego nie oferuje. Tu warto zaprosić firmy albo wesprzeć nową działalność.</p>
          <div class="list">${p.luki.map((l) => `<div class="item"><div><b>${l.ikona} ${esc(l.nazwa)}</b><div class="small muted">otwarte potrzeby: ${l.otwarte} · ${l.wniosek}</div></div><span class="tag warn">luka</span></div>`).join("") || `<div class="muted small">Brak luk.</div>`}</div></div>
        <div class="card" style="margin-top:12px"><h3>Ostatnio zrealizowane</h3><div class="list" style="margin-top:8px">${p.ostatnieRealizacje.map((n) => `<a class="item" href="#/potrzeba/${n.id}"><div><b>${esc(n.tytul)}</b><div class="small muted">${esc(n.wykonawca?.nazwa)} · ${"★".repeat(n.gwiazdki || 0)}</div></div></a>`).join("")}</div><p class="small"><a href="#/zrealizowane">Wszystkie zrealizowane →</a></p></div>
        <div class="card" style="margin-top:12px"><h3>Ostatnie zdarzenia</h3><div class="small">${p.dziennik.map((d) => `<div style="padding:4px 0;border-bottom:1px solid var(--line)">${esc(d.tekst)}</div>`).join("")}</div></div>
      </aside>
    </div>`;
  $("#reset").onclick = async () => { if (!confirm("Przywrócić dane demonstracyjne? Twoje zmiany znikną.")) return; await api("/reset", {}); await loadFirmy(); toast("Przywrócono dane demo"); route(); };
}

init().catch((e) => ($("#app").innerHTML = `<p class="empty">Nie można połączyć z serwerem: ${esc(e.message)}</p>`));
