/* Kiosk dotykowy Eko-stacji (/kiosk.html).
 * Połączony: pokazuje stan station.py (GET /api/station/status) i wysyła polecenia (POST /api/station/cmd).
 * Bez stacji: tryb ręczny, czyli kiosk sam nalicza punkty przez /api/event (plan B: Yoga zamiast Jetsona).
 */
(function () {
  "use strict";
  const KR = window.KR;
  const { fmt, esc } = KR;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];

  const DEMO_CARD = "KR-0042-1187";
  const TYPICAL_KG = { Plastik: 0.03, Papier: 0.10, Szkło: 0.30, Metal: 0.02, Elektroodpad: 0.20, Tekstylia: 0.30 }; // jak w station.py
  const STALE_S = 3;

  let st = null;           // ostatni status stacji
  let connected = false;
  let lastSeen = null;     // last.t już pokazany
  const manual = { card: null, choice: null };

  // ------------------------------------------------------------------ UI pomocnicze
  let toastT;
  function toast(msg, err) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.toggle("err", !!err);
    t.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove("show"), 2600);
  }

  let celT;
  function celebrate(pts, what, balance) {
    $("#cel-pts").textContent = fmt.pts(pts);
    $("#cel-what").textContent = what;
    $("#cel-bal").textContent = balance != null ? "Saldo: " + balance + " pkt" : "";
    const conf = $("#confetti");
    conf.innerHTML = "";
    const colors = ["#FFE08A", "#3CCB86", "#FFFFFF", "#E9B500", "#2F6FDB"];
    for (let i = 0; i < 70; i++) {
      const b = document.createElement("b");
      b.style.left = Math.random() * 100 + "%";
      b.style.background = colors[i % colors.length];
      b.style.setProperty("--dx", (Math.random() * 200 - 100) + "px");
      b.style.setProperty("--rot", (Math.random() * 720 - 360) + "deg");
      b.style.animationDuration = 1.6 + Math.random() * 1.6 + "s";
      b.style.animationDelay = Math.random() * 0.4 + "s";
      conf.appendChild(b);
    }
    $("#celebrate").classList.add("show");
    KR.chime();
    clearTimeout(celT);
    celT = setTimeout(() => $("#celebrate").classList.remove("show"), 3800);
  }
  $("#celebrate").addEventListener("click", () => $("#celebrate").classList.remove("show"));

  // ------------------------------------------------------------------ przyciski materiałów
  $("#mats").innerHTML = KR.materials.map((m, i) => `
    <button class="mat-btn" data-i="${i}" style="--c:${m.color}" aria-pressed="false">
      <i></i>${esc(m.name)}<small>+${m.pts} pkt</small>
    </button>`).join("");

  $("#mats").addEventListener("click", (e) => {
    const b = e.target.closest(".mat-btn");
    if (!b) return;
    const i = +b.dataset.i;
    if (connected) KR.stationCmd({ cmd: "choose", i });
    else { manual.choice = i; render(); }
  });

  $("#confirm").addEventListener("click", async () => {
    $("#confirm").disabled = true;
    if (connected) { KR.stationCmd({ cmd: "confirm" }); return; }
    const m = KR.materials[manual.choice];
    const kg = TYPICAL_KG[m.name] ?? 0.1;
    const res = await KR.event({ card: manual.card, text: `Eko-stacja PSZOK: ${m.name} ${kg.toFixed(2)} kg`, pts: m.pts, kg, material: m.name });
    if (res.error) { toast(res.error, true); render(); return; }
    celebrate(m.pts, `${m.name} · ${fmt.kg(kg)}`, res.points);
    manual.card = null;
    manual.choice = null;
    render();
  });

  $("#demo-card").addEventListener("click", () => {
    if (connected) KR.stationCmd({ cmd: "demo_card" });
    else { manual.card = DEMO_CARD; render(); }
  });
  $("#reset").addEventListener("click", () => {
    if (connected) KR.stationCmd({ cmd: "reset" });
    else { manual.card = null; manual.choice = null; render(); }
  });
  $("#card-sel").addEventListener("change", (e) => { manual.card = e.target.value || null; render(); });

  // ------------------------------------------------------------------ render
  function view() {
    if (connected) {
      return {
        stage: st.stage, card: st.card, choice: st.choice, manualChoice: st.manual,
        conf: st.conf, kg: st.kg, vol: st.vol, pts: st.pts, depth: st.depth, object: st.object, msg: st.msg,
      };
    }
    const c = manual.choice;
    const m = c != null ? KR.materials[c] : null;
    return {
      stage: !manual.card ? "card" : c == null ? "object" : "ready",
      card: manual.card, choice: c, manualChoice: true, conf: null,
      kg: m ? TYPICAL_KG[m.name] : null, vol: null, pts: m ? m.pts : null, depth: false, object: false, msg: "",
    };
  }

  function render() {
    const v = view();
    const order = ["card", "object", "ready"];
    const idx = v.stage === "bg" ? -1 : order.indexOf(v.stage);
    $$(".step").forEach((el, i) => { el.classList.toggle("on", i === idx); el.classList.toggle("done", i < idx); });

    $("#manual-banner").hidden = connected;
    $("#demo-card").hidden = !!v.card;
    const resident = v.card && KR.state?.residents[v.card];
    $("#card-v").textContent = v.card ? v.card : "—";
    $("#card-lbl").textContent = resident ? resident.name : "Karta mieszkańca";
    const sel = $("#card-sel");
    sel.hidden = connected;
    $("#card-v").hidden = !connected;
    if (!connected && KR.state) {
      const opts = `<option value="">Wybierz kartę…</option>` + Object.values(KR.state.residents)
        .map((r) => `<option value="${esc(r.card)}" ${r.card === v.card ? "selected" : ""}>${esc(r.card)}</option>`).join("");
      if (sel.innerHTML !== opts) sel.innerHTML = opts;
      sel.value = v.card || "";
    }

    const res = $("#result");
    if (v.stage === "bg") {
      res.innerHTML = `<div class="prompt">Kalibracja blatu…</div><p>Zostaw pusty blat na chwilę.</p>`;
    } else if (!v.card) {
      res.innerHTML = `<div class="prompt">1. Pokaż kod QR karty</div><p>Przyłóż telefon z kartą Kraśnik Razem do czytnika po lewej.</p>`;
    } else if (v.choice == null) {
      res.innerHTML = `<div class="prompt">2. Połóż odpad na blacie</div><p>${v.depth ? (v.object ? "Widzę obiekt, rozpoznaję…" : "Kamera nad blatem rozpozna materiał i oszacuje masę.") : "Albo wybierz materiał poniżej."}</p>`;
    } else {
      const m = KR.materials[v.choice];
      res.innerHTML = `
        <div class="mat-name" style="--c:${m.color}"><i></i>${esc(m.name)}</div>
        <div class="meta">
          ${v.conf != null && !v.manualChoice ? `<span class="pill">AI ${Math.round(v.conf * 100)}%</span>` : `<span class="pill">wybrano ręcznie</span>`}
          ${v.kg != null ? `<span class="pill">~${fmt.kg(v.kg)}</span>` : ""}
          ${v.vol != null ? `<span class="pill">${fmt.kg(v.vol).replace("kg", "l")}</span>` : ""}
          <span class="pill amber">+${v.pts} pkt</span>
        </div>`;
    }

    $$(".mat-btn").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.i === v.choice)));
    $("#confirm").disabled = !(v.card && v.choice != null);
    $("#chip-depth").hidden = !v.depth;
    $("#chip-msg").hidden = !v.msg;
    $("#chip-msg").textContent = v.msg || "";
    $("#chip-msg").classList.toggle("ok", /pkt/.test(v.msg || ""));

    const img = $("#cam-img");
    if (connected && st.img) {
      img.src = "data:image/jpeg;base64," + st.img;
      img.hidden = false;
      $("#cam-ph").hidden = true;
    } else {
      img.hidden = true;
      $("#cam-ph").hidden = false;
      $("#cam-ph-t").textContent = connected ? "Stacja połączona, czekam na obraz…" : "Brak podglądu: stacja niepołączona (tryb ręczny)";
    }

    const conn = $("#conn");
    conn.classList.toggle("bad", !connected);
    $("#conn-t").textContent = connected ? "stacja połączona" : KR.mode === "server" ? "stacja offline · tryb ręczny" : "offline · tryb ręczny";
  }

  // ------------------------------------------------------------------ pętla
  async function poll() {
    try {
      const r = await KR.stationStatus();
      const ok = !!(r && r.status && r.age != null && r.age < STALE_S);
      connected = ok;
      st = ok ? r.status : null;
      if (ok && st.last && st.last.t !== lastSeen) {
        if (lastSeen !== null) celebrate(st.last.pts, `${st.last.name} · ${fmt.kg(st.last.kg)}`, st.last.balance);
        lastSeen = st.last.t;
      } else if (ok && !st.last && lastSeen === null) {
        lastSeen = 0;
      }
    } catch (e) {
      connected = false;
      st = null;
    }
    render();
  }

  KR.subscribe(() => render());
  KR.start().then(() => {
    poll();
    setInterval(poll, 350);
  });
})();
