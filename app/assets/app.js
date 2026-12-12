/* Kraśnik Razem: widoki telefonu (/), panelu miasta (/#city) i kasy partnera (/#firm). */
(function () {
  "use strict";
  const KR = window.KR;
  const { fmt, esc } = KR;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  const DEMO_CARD = "KR-0042-1187";
  // polska odmiana: plural(n, "zakup", "zakupy", "zakupów")
  const plural = (n, one, few, many) => {
    const t = n % 100, u = n % 10;
    return n + " " + (n === 1 ? one : u >= 2 && u <= 4 && (t < 12 || t > 14) ? few : many);
  };
  const ICON = { recycle: "♻️", purchase: "🛍️", redeem: "🎁", other: "⭐" };

  // ---------------------------------------------------------------- wspólne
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
  function celebrate({ icon, pts, what, balance }) {
    const el = $("#celebrate");
    $("#cel-icon").textContent = icon;
    $("#cel-pts").textContent = fmt.pts(pts);
    $("#cel-what").textContent = what || "";
    $("#cel-bal").textContent = balance != null ? "Saldo: " + balance + " pkt" : "";
    const conf = $("#confetti");
    conf.innerHTML = "";
    const colors = ["#FFE08A", "#3CCB86", "#FFFFFF", "#E9B500", "#2F6FDB"];
    for (let i = 0; i < 60; i++) {
      const b = document.createElement("b");
      b.style.left = Math.random() * 100 + "%";
      b.style.background = colors[i % colors.length];
      b.style.setProperty("--dx", (Math.random() * 160 - 80) + "px");
      b.style.setProperty("--rot", (Math.random() * 720 - 360) + "deg");
      b.style.animationDuration = 1.6 + Math.random() * 1.6 + "s";
      b.style.animationDelay = Math.random() * 0.4 + "s";
      conf.appendChild(b);
    }
    el.classList.add("show");
    KR.chime();
    clearTimeout(celT);
    celT = setTimeout(() => el.classList.remove("show"), 4200);
  }
  $("#celebrate").addEventListener("click", () => $("#celebrate").classList.remove("show"));

  const partnerOf = (s, id) => s.partners.find((p) => p.id === id);
  const evIcon = (s, ev) => (ev.kind === "purchase" && partnerOf(s, ev.partner)?.icon) || ICON[ev.kind] || ICON.other;
  function evTitle(s, ev) {
    if (ev.kind === "recycle") return ev.material ? `Eko-stacja: ${ev.material}` : "Eko-stacja PSZOK";
    if (ev.kind === "purchase") return partnerOf(s, ev.partner)?.name || "Zakup lokalny";
    if (ev.kind === "redeem") return "Nagroda: " + ev.text;
    return ev.text || "Zdarzenie";
  }
  function evSub(s, ev) {
    const bits = [fmt.ago(ev.t)];
    if (ev.kind === "recycle" && ev.kg != null) bits.push(fmt.kg(ev.kg));
    if (ev.kind === "purchase" && ev.amount != null) bits.push(fmt.zl(ev.amount));
    if (ev.kind === "redeem" && ev.partner) bits.push(partnerOf(s, ev.partner)?.name || "");
    return bits.filter(Boolean).join(" · ");
  }

  // ---------------------------------------------------------------- routing
  const views = { "": "phone", "#city": "city", "#firm": "firm" };
  let current = null;
  function route() {
    const v = views[location.hash] || "phone";
    if (v === current) return;
    current = v;
    $$("[data-view]").forEach((el) => (el.hidden = el.dataset.view !== v));
    document.title = { phone: "Kraśnik Razem", city: "Panel miasta · Kraśnik Razem", firm: "Kasa partnera · Kraśnik Razem" }[v];
    $('meta[name="theme-color"]').content = v === "city" ? "#0B1510" : "#17734A";
    if (KR.state) render(KR.state, null);
  }
  window.addEventListener("hashchange", route);

  function render(s, prev) {
    if (current === "phone") Phone.render(s, prev);
    else if (current === "city") City.render(s, prev);
    else if (current === "firm") Firm.render(s, prev);
  }

  // ================================================================ TELEFON
  const Phone = {
    card: new URLSearchParams(location.search).get("card") || localStorage.getItem("kr-card") || DEMO_CARD,
    qrFor: null,
    tab: "card",

    init() {
      $$(".tabbar [data-go]").forEach((b) => b.addEventListener("click", () => this.show(b.dataset.go)));
      $("#p-switch").addEventListener("change", (e) => {
        this.card = e.target.value;
        localStorage.setItem("kr-card", this.card);
        this.qrFor = null;
        render(KR.state, null);
      });
    },

    show(tab) {
      this.tab = tab;
      $$(".view-phone [data-tab]").forEach((el) => (el.hidden = el.dataset.tab !== tab));
      $$(".tabbar [data-go]").forEach((b) => b.setAttribute("aria-selected", b.dataset.go === tab));
      window.scrollTo({ top: 0, behavior: "smooth" });
    },

    render(s, prev) {
      let r = s.residents[this.card];
      if (!r) { this.card = DEMO_CARD; r = s.residents[this.card]; }
      const mine = s.events.filter((e) => e.card === r.card);

      $("#p-name").textContent = r.name;
      $("#p-points").textContent = r.points;
      $("#p-pill-v").textContent = r.points;
      $("#p-cardno").textContent = r.card;
      if (this.qrFor !== r.card) { $("#p-qr").innerHTML = KR.qrSvg(r.card); this.qrFor = r.card; }

      const kg = mine.filter((e) => e.kind === "recycle").reduce((a, e) => a + (e.kg || 0), 0);
      $("#p-kg").textContent = fmt.kg(kg);
      $("#p-deposits").textContent = mine.filter((e) => e.kind === "recycle").length;
      $("#p-local").textContent = fmt.zl(mine.filter((e) => e.kind === "purchase").reduce((a, e) => a + (e.amount || 0), 0)).replace(",00", "");

      const prevIds = new Set((prev?.events || []).map((e) => e.id));
      $("#p-history").innerHTML = mine.length
        ? mine.slice(0, 30).map((e) => `
          <div class="li ${prev && !prevIds.has(e.id) ? "fresh" : ""}">
            <span class="ic ${e.kind}">${evIcon(s, e)}</span>
            <div class="main"><div class="t1">${esc(evTitle(s, e))}</div><div class="t2">${esc(evSub(s, e))}</div></div>
            <span class="amt ${e.pts >= 0 ? "plus" : "minus"}">${fmt.pts(e.pts)}</span>
          </div>`).join("")
        : `<div class="li"><div class="empty" style="flex:1">Na razie pusto. Oddaj odpad w Eko-stacji albo zrób zakup u partnera, a punkty pojawią się tutaj od razu.</div></div>`;

      $("#p-rew-bal").textContent = r.points + " pkt";
      $("#p-rewards").innerHTML = s.rewards.map((rw) => {
        const p = partnerOf(s, rw.partner);
        const pct = Math.min(100, (r.points / rw.cost) * 100);
        const ok = r.points >= rw.cost;
        return `<div class="li reward">
          <span class="ic">${p?.icon || "🎁"}</span>
          <div class="main"><div class="t1">${esc(rw.name)}</div><div class="t2">${esc(p?.name || "")}</div>
            <div class="progress" aria-hidden="true"><i style="width:${pct}%"></i></div></div>
          <span class="pill ${ok ? "green" : ""}">${ok ? "Dostępna" : rw.cost - r.points + " pkt do"} · ${rw.cost}</span>
        </div>`;
      }).join("");

      $("#p-partners").innerHTML = s.partners.map((p) => `
        <div class="li"><span class="ic">${p.icon}</span>
          <div class="main"><div class="t1">${esc(p.name)}</div><div class="t2">${esc(p.category)} · 1 pkt za każde 2 zł</div></div>
          ${p.multiplier > 1 ? `<span class="pill amber">×${p.multiplier} lokalnie</span>` : ""}
        </div>`).join("");
      $("#p-materials").innerHTML = s.materials.map((m) => `
        <div class="li"><span class="ic" style="background:${m.color}22"><span class="mat" style="--c:${m.color}"><i></i></span></span>
          <div class="main"><div class="t1">${esc(m.name)}</div><div class="t2">pojemnik: ${esc(m.bin)}</div></div>
          <span class="amt plus">+${m.pts} pkt</span></div>`).join("");

      const sw = $("#p-switch");
      const opts = Object.values(s.residents).map((x) => `<option value="${esc(x.card)}" ${x.card === r.card ? "selected" : ""}>${esc(x.name)} (${esc(x.card)})</option>`).join("");
      if (sw.innerHTML !== opts) sw.innerHTML = opts;

      // „telefon sam pokazuje +pkt”: nowe dodatnie zdarzenie dla tej karty
      if (prev) {
        const before = prev.residents[r.card]?.points;
        const fresh = mine.find((e) => !prevIds.has(e.id));
        if (fresh && before != null && r.points !== before) {
          const pill = $("#p-pill");
          pill.classList.add("bump");
          setTimeout(() => pill.classList.remove("bump"), 400);
          if (fresh.pts > 0) {
            celebrate({
              icon: evIcon(s, fresh),
              pts: fresh.pts,
              what: fresh.kind === "recycle" ? `${fresh.material || "Odpad"}${fresh.kg != null ? " · " + fmt.kg(fresh.kg) : ""}` : evTitle(s, fresh),
              balance: r.points,
            });
          } else {
            toast(`${evTitle(s, fresh)}: ${fmt.pts(fresh.pts)}`);
          }
        }
      }
    },
  };

  // ================================================================ PANEL MIASTA
  const City = {
    init() {
      const tick = () => { $("#c-clock").textContent = new Date().toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" }); };
      tick();
      setInterval(tick, 5000);
      setInterval(() => KR.state && current === "city" && this.renderFeed(KR.state, null), 15000); // odśwież „x min temu”
    },

    render(s, prev) {
      const c = s.city;
      const totalKg = Object.values(c.kg).reduce((a, b) => a + b, 0);
      const co2 = Object.entries(c.kg).reduce((a, [m, kg]) => a + kg * (c.co2_per_kg[m] || 0), 0);
      const people = new Set(s.events.filter((e) => e.kind === "recycle").map((e) => e.card)).size;
      const purchases = s.events.filter((e) => e.kind === "purchase").length;

      const set = (id, v, sub) => { $(`#${id} [data-v]`).textContent = v; if (sub != null) $(`#${id} [data-sub]`).textContent = sub; };
      set("k-kg", fmt.kg(totalKg).replace(" kg", ""), `${fmt.int(c.pts_issued)} pkt przyznanych mieszkańcom`);
      set("k-dep", fmt.int(c.deposits), `${plural(people, "mieszkaniec", "mieszkańców", "mieszkańców")} z kartą`);
      set("k-co2", fmt.kg(co2).replace(" kg", ""));
      set("k-zl", fmt.zl(c.local_spend).replace(" zł", ""), `${plural(purchases, "zakup", "zakupy", "zakupów")} · ${plural(c.redemptions, "nagroda odebrana", "nagrody odebrane", "nagród odebranych")}`);

      const max = Math.max(0.5, ...Object.values(c.kg));
      const bars = $("#c-bars");
      if (!bars.children.length) {
        bars.innerHTML = s.materials.map((m) => `
          <div class="bar-row" data-m="${esc(m.name)}" style="--c:${m.color}">
            <span class="mat"><i></i>${esc(m.name)}</span>
            <div class="bar-track"><div class="bar-fill"></div></div>
            <span class="v">0 kg</span>
          </div>`).join("");
      }
      s.materials.forEach((m) => {
        const row = $(`.bar-row[data-m="${CSS.escape(m.name)}"]`, bars);
        const kg = c.kg[m.name] || 0;
        $(".bar-fill", row).style.width = (kg / max) * 100 + "%";
        $(".v", row).textContent = fmt.kg(kg);
        if (prev && kg !== (prev.city.kg[m.name] || 0)) { row.classList.remove("hit"); void row.offsetWidth; row.classList.add("hit"); }
      });

      $("#c-rate").textContent = fmt.pct(c.recycling_rate);
      $("#c-rate-fill").style.width = c.recycling_rate + "%";
      $("#c-goal-mark").style.left = c.recycling_goal + "%";

      if (prev && totalKg > Object.values(prev.city.kg).reduce((a, b) => a + b, 0)) this.flash("k-kg"), this.flash("k-dep"), this.flash("k-co2");
      else if (prev && c.deposits > prev.city.deposits) this.flash("k-dep");
      if (prev && c.local_spend > prev.city.local_spend) this.flash("k-zl");

      this.renderFeed(s, prev);
    },

    flash(id) { const el = $("#" + id); el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); },

    renderFeed(s, prev) {
      const prevIds = prev ? new Set(prev.events.map((e) => e.id)) : null;
      $("#c-feed").innerHTML = s.events.length
        ? s.events.slice(0, 12).map((e) => `
          <div class="feed-item ${prevIds && !prevIds.has(e.id) ? "new" : ""}">
            <span class="ic">${evIcon(s, e)}</span>
            <div><div><b>${esc(e.name.split(" ")[0])}</b> · ${esc(evTitle(s, e))}</div><div class="t2">${esc(evSub(s, e))}</div></div>
            <span class="p ${e.pts < 0 ? "neg" : ""}">${fmt.pts(e.pts)}</span>
          </div>`).join("")
        : `<div class="empty">Czekamy na pierwsze oddanie odpadu w Eko-stacji…</div>`;
    },
  };

  // ================================================================ KASA PARTNERA
  const Firm = {
    partner: localStorage.getItem("kr-partner") || "piekarnia",
    amount: "",
    filter: "all",
    kind: "need",

    init() {
      $("#f-partner").addEventListener("change", (e) => {
        this.partner = e.target.value;
        localStorage.setItem("kr-partner", this.partner);
        render(KR.state, null);
      });
      $("#f-card").addEventListener("input", () => this.renderCustomer(KR.state));
      $("#f-demo").addEventListener("click", () => { $("#f-card").value = DEMO_CARD; this.renderCustomer(KR.state); });
      $("#f-keypad").addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        const k = b.dataset.k || b.textContent.trim();
        if (k === "del") this.amount = this.amount.slice(0, -1);
        else if (k === ",") { if (!this.amount.includes(",")) this.amount = (this.amount || "0") + ","; }
        else if (/^\d$/.test(k)) {
          const [, dec] = this.amount.split(",");
          if ((dec || "").length >= 2 || this.amount.replace(",", "").length >= 6) return;
          this.amount = this.amount === "0" ? k : this.amount + k;
        }
        this.renderAmount(KR.state);
      });
      document.addEventListener("keydown", (e) => {
        if (current !== "firm" || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
        const k = { Backspace: "del", ",": ",", ".": "," }[e.key] || (/^\d$/.test(e.key) ? e.key : null);
        const btn = k && $$("#f-keypad button").find((b) => (b.dataset.k || b.textContent.trim()) === k);
        if (btn) { e.preventDefault(); btn.click(); }
        if (e.key === "Enter" && !$("#f-submit").disabled) $("#f-submit").click();
      });
      $("#f-submit").addEventListener("click", () => this.submit());
      $("#f-reset").addEventListener("click", async () => {
        if (!confirm("Przywrócić stan początkowy demo? Wszystkie punkty i zdarzenia wrócą do startu.")) return;
        await KR.reset();
        toast("Demo zresetowane");
      });
      $$("#f-filter button").forEach((b) => b.addEventListener("click", () => {
        this.filter = b.dataset.f;
        $$("#f-filter button").forEach((x) => x.setAttribute("aria-selected", x === b));
        this.renderBoard(KR.state);
      }));
      $$("#f-kind button").forEach((b) => b.addEventListener("click", () => {
        this.kind = b.dataset.k;
        $$("#f-kind button").forEach((x) => x.setAttribute("aria-selected", x === b));
      }));
      $("#f-board-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const text = $("#f-text").value.trim();
        if (!text) return;
        const res = await KR.board({ firm: partnerOf(KR.state, this.partner).name, kind: this.kind, text });
        if (res.error) return toast(res.error, true);
        $("#f-text").value = "";
        toast("Ogłoszenie dodane");
      });
    },

    amountNum() { return Number((this.amount || "0").replace(",", ".")) || 0; },
    earn(s) { const p = partnerOf(s, this.partner); return Math.floor(this.amountNum() / 2) * (p?.multiplier || 1); },
    cardVal() { return $("#f-card").value.trim().toUpperCase(); },

    render(s) {
      const sel = $("#f-partner");
      const opts = s.partners.map((p) => `<option value="${p.id}" ${p.id === this.partner ? "selected" : ""}>${p.icon} ${esc(p.name)}</option>`).join("");
      if (sel.innerHTML !== opts) sel.innerHTML = opts;
      const p = partnerOf(s, this.partner) || s.partners[0];
      this.partner = p.id;
      $("#f-rule").textContent = `1 pkt za każde 2 zł${p.multiplier > 1 ? `, ×${p.multiplier} za zakup lokalny` : ""}. Punkty pojawiają się w telefonie klienta od razu.`;
      $("#f-cards").innerHTML = Object.values(s.residents).map((r) => `<option value="${esc(r.card)}">${esc(r.name)}</option>`).join("");
      this.renderCustomer(s);
      this.renderBoard(s);
    },

    renderCustomer(s) {
      const card = this.cardVal();
      const r = s.residents[card];
      const box = $("#f-cust");
      box.classList.toggle("err", !!card && !r && card.length >= 12);
      if (r) {
        const initials = r.name.split(" ").map((x) => x[0]).join("").slice(0, 2);
        box.innerHTML = `<span class="av">${esc(initials)}</span><div class="main"><b>${esc(r.name)}</b><div class="muted" style="font-size:13px">${esc(r.card)}</div></div><span class="pill amber">${r.points} pkt</span>`;
      } else if (card && card.length >= 12) {
        box.innerHTML = `<span>Nie znaleziono karty <b>${esc(card)}</b></span>`;
      } else {
        box.innerHTML = `<span class="muted">Wpisz lub zeskanuj numer karty</span>`;
      }
      this.renderAmount(s);
      this.renderRewards(s, r);
    },

    renderAmount(s) {
      $("#f-amount").textContent = this.amount || "0";
      const pts = this.earn(s);
      $("#f-earn").textContent = "+" + pts + " pkt";
      const r = s.residents[this.cardVal()];
      $("#f-earn-lbl").textContent = r ? `${r.name.split(" ")[0]} otrzyma` : "Mieszkaniec otrzyma";
      $("#f-submit").disabled = !r || pts <= 0;
    },

    renderRewards(s, r) {
      const list = s.rewards.filter((rw) => rw.partner === this.partner);
      $("#f-rewards").innerHTML = list.length
        ? list.map((rw) => {
          const ok = r && r.points >= rw.cost;
          return `<div class="li"><span class="ic">🎁</span>
            <div class="main"><div class="t1">${esc(rw.name)}</div><div class="t2">${rw.cost} pkt</div></div>
            <button class="btn ${ok ? "amber" : "ghost"}" data-redeem="${esc(rw.id)}" ${ok ? "" : "disabled"}>${r ? (ok ? "Wymień" : "Za mało pkt") : "Wybierz kartę"}</button></div>`;
        }).join("")
        : `<div class="li"><div class="empty" style="flex:1">Ten partner nie ma jeszcze nagród.</div></div>`;
      $$("#f-rewards [data-redeem]").forEach((b) => b.addEventListener("click", async () => {
        b.disabled = true;
        const res = await KR.redeem(this.cardVal(), b.dataset.redeem);
        if (res.error) toast(res.error, true);
        else toast(`Wymieniono. Saldo: ${res.points} pkt`);
      }));
    },

    renderBoard(s) {
      const items = s.board.filter((b) => this.filter === "all" || b.kind === this.filter);
      $("#f-board").innerHTML = items.length
        ? items.map((b) => {
          return `<div class="board-item">
            <div class="hd"><span class="firm">${esc(b.firm)}</span><span class="pill ${b.kind === "need" ? "amber" : "green"}">${b.kind === "need" ? "Szuka" : "Oferuje"}</span></div>
            <p>${esc(b.text)}</p>
            ${b.t ? `<span class="muted" style="font-size:12px">${fmt.ago(b.t)}</span>` : ""}
          </div>`;
        }).join("")
        : `<div class="empty">Brak ogłoszeń w tej kategorii.</div>`;
    },

    async submit() {
      const s = KR.state;
      const p = partnerOf(s, this.partner);
      const pts = this.earn(s);
      const amount = this.amountNum();
      const btn = $("#f-submit");
      btn.disabled = true;
      const res = await KR.event({ card: this.cardVal(), text: `Zakup: ${p.name} ${amount.toFixed(2)} zł`, pts, amount, partner: p.id });
      if (res.error) { toast(res.error, true); btn.disabled = false; return; }
      toast(`+${pts} pkt naliczone. Saldo: ${res.points} pkt`);
      this.amount = "";
      this.renderAmount(KR.state);
    },
  };

  // ---------------------------------------------------------------- start
  Phone.init();
  City.init();
  Firm.init();
  route();
  KR.subscribe((s, prev) => render(s, prev));
  KR.start().then((mode) => {
    $("#mode-badge").textContent = mode === "server" ? "serwer: " + location.host : "tryb offline (ta przeglądarka)";
    if (mode !== "server") $(".card-switch").insertAdjacentHTML("beforeend", `<div style="margin-top:6px">Tryb offline: dane tylko w tej przeglądarce</div>`);
  });
})();
