// Kraśnik Razem: ruch i interakcje (motion.js). Ładowany w <head>, bez zależności.
// Przy prefers-reduced-motion nic się nie animuje, a strona wygląda jak bez tego pliku.
(function () {
  "use strict";
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var root = document.documentElement;
  if (!reduce) root.classList.add("mo");

  var ready = function (fn) { document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", fn) : fn(); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var easeOut = function (t) { return 1 - Math.pow(1 - t, 4); };

  // Liczenie w górę: zachowuje przecinek dziesiętny, % i „+”.
  function countUp(el, text, ms) {
    var m = String(text).match(/^([^\d]*)([\d\s]+(?:[.,]\d+)?)(.*)$/);
    if (!m || reduce) { el.textContent = text; return; }
    var raw = m[2].replace(/\s/g, ""), comma = raw.indexOf(",") > -1, dec = (raw.split(/[.,]/)[1] || "").length;
    var to = parseFloat(raw.replace(",", ".")), t0 = performance.now();
    el.dataset.counting = "1";
    (function step(now) {
      var p = Math.min(1, (now - t0) / (ms || 1400)), v = (to * easeOut(p)).toFixed(dec);
      el.textContent = m[1] + (comma ? v.replace(".", ",") : v) + m[3];
      if (p < 1) requestAnimationFrame(step); else { el.textContent = text; delete el.dataset.counting; }
    })(t0);
  }

  // Światło pod kursorem na kartach (strona i aplikacja).
  var SPOT = ".card, .step, .item, .reklist a, .morelist a";
  document.addEventListener("pointermove", function (e) {
    var el = e.target.closest && e.target.closest(SPOT);
    if (!el) return;
    if (!el.classList.contains("spot")) el.classList.add("spot");
    var r = el.getBoundingClientRect();
    el.style.setProperty("--mx", (e.clientX - r.left) + "px");
    el.style.setProperty("--my", (e.clientY - r.top) + "px");
  }, { passive: true });

  ready(function () {
    if (document.body.classList.contains("landing")) landing();
    // dowolny panel z atrybutem data-net dostaje żywą sieć firm w tle (np. strona logowania)
    $$("[data-net]").forEach(function (el) {
      el.insertAdjacentHTML("afterbegin", '<canvas class="net" aria-hidden="true"></canvas><div class="grain" aria-hidden="true"></div>');
      if (!reduce) net(el, el.querySelector("canvas.net"));
    });
    var app = document.getElementById("app");
    if (app && !reduce) appEnter(app);
  });

  // ------------------------------------------------------------------ strona główna
  function landing() {
    var hero = document.querySelector(".hero"), top = document.querySelector(".top");

    // pasek postępu i szklany nagłówek
    var bar = document.createElement("div"); bar.className = "scrollbar"; document.body.appendChild(bar);
    var onScroll = function () {
      var h = document.documentElement.scrollHeight - innerHeight;
      bar.style.setProperty("--p", h > 0 ? (scrollY / h).toFixed(4) : 0);
      if (!reduce && hero) {
        var past = scrollY > hero.offsetHeight - 80;
        top.classList.toggle("over", !past);
        top.classList.toggle("glass", past);
      }
    };
    addEventListener("scroll", onScroll, { passive: true }); onScroll();

    if (hero) {
      var wrap = hero.querySelector(".wrap"), h1 = hero.querySelector("h1");
      // etykieta nad nagłówkiem
      var k = document.createElement("span"); k.className = "kicker";
      k.innerHTML = '<i class="dot-live" aria-hidden="true"></i>Powiat kraśnicki · sieć lokalnych firm';
      wrap.insertBefore(k, h1);
      // nagłówek słowo po słowie, ostatnie dwa słowa podświetlone
      var words = h1.textContent.trim().split(/\s+/);
      h1.setAttribute("aria-label", words.join(" "));
      h1.innerHTML = words.map(function (w, i) {
        return '<span class="w' + (i >= words.length - 2 ? " hl" : "") + '" style="--i:' + i + '" aria-hidden="true">' + w + (i < words.length - 1 ? " " : "") + "</span>";
      }).join("");
      // strzałka w głównym przycisku
      var cta = hero.querySelector(".cta .btn:not(.ghost)");
      if (cta) cta.insertAdjacentHTML("beforeend", '<span class="arr" aria-hidden="true">→</span>');
      // tło: sieć, ziarno, wskazówka przewijania
      hero.insertAdjacentHTML("afterbegin", '<canvas id="net" aria-hidden="true"></canvas><div class="grain" aria-hidden="true"></div>');
      hero.insertAdjacentHTML("beforeend", '<span class="scrollcue" aria-hidden="true"></span>');
      if (!reduce) net(hero, hero.querySelector("#net"));
      requestAnimationFrame(function () { requestAnimationFrame(function () { hero.classList.add("in"); h1.classList.add("in"); }); });

      // liczniki na żywo: index.html wpisuje liczby, a my je „odliczamy”
      $$("#live b").forEach(function (b) {
        new MutationObserver(function () {
          if (b.dataset.counting || b.dataset.done || !/\d/.test(b.textContent)) return;
          b.dataset.done = "1"; countUp(b, b.textContent.trim(), 1600);
        }).observe(b, { childList: true, characterData: true, subtree: true });
      });
    }

    // wejścia przy przewijaniu
    var mark = function (sel, kind, stagger) {
      $$(sel).forEach(function (el, i) { el.setAttribute("data-r", kind || ""); if (stagger) el.style.setProperty("--d", (i % 6) * stagger); });
    };
    mark(".landing section:not(.hero) h2");
    mark(".landing section:not(.hero) .wrap > p");
    mark("#problem .stats > div", "", 110);
    mark("ul.plain li", "l", 90);
    mark(".grid.three .card", "", 110);
    mark(".preview .phone", "s");
    mark(".preview > div:last-child > p, .preview .btnrow");
    mark(".formy-det");
    $$(".steps li").forEach(function (li, i) { li.setAttribute("data-r", ""); li.style.setProperty("--d", i * 160); });
    $$(".chainflow > *").forEach(function (el, i) { el.style.setProperty("--d", i * 140); });
    $$(".ticks li").forEach(function (li, i) { li.style.setProperty("--d", i * 90); });

    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target; el.classList.add("in"); io.unobserve(el);
        if (el.matches("#problem .stats > div")) { var b = el.querySelector("b"); if (b) countUp(b, b.textContent.trim(), 1500); }
      });
    }, { threshold: .18, rootMargin: "0px 0px -6% 0px" });
    $$("[data-r], .steps, .chainflow, .ticks").forEach(function (el) { io.observe(el); });
    // karty dodawane później (ostatnio wykonane zlecenia)
    var done = document.getElementById("done");
    if (done) new MutationObserver(function () {
      $$(".card:not([data-r])", done).forEach(function (c, i) { c.setAttribute("data-r", ""); c.style.setProperty("--d", i * 120); io.observe(c); });
    }).observe(done, { childList: true });

    // aktywna sekcja w menu
    var links = $$(".lnav a");
    var sio = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        links.forEach(function (a) { a.classList.toggle("on", a.getAttribute("href") === "#" + e.target.id); });
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    links.forEach(function (a) { var s = document.querySelector(a.getAttribute("href")); if (s) sio.observe(s); });

    if (reduce) return;
    // magnetyczne duże przyciski
    $$(".btn.big").forEach(function (b) {
      b.addEventListener("pointermove", function (e) {
        var r = b.getBoundingClientRect();
        b.style.transform = "translate(" + ((e.clientX - r.left - r.width / 2) * .18).toFixed(1) + "px," + ((e.clientY - r.top - r.height / 2) * .3).toFixed(1) + "px)";
      });
      b.addEventListener("pointerleave", function () { b.style.transform = ""; });
    });
    // telefon przechyla się za kursorem
    var pv = document.querySelector(".preview"), ph = pv && pv.querySelector(".phone");
    if (pv && ph && matchMedia("(hover: hover)").matches) {
      pv.addEventListener("pointermove", function (e) {
        var r = ph.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        ph.style.setProperty("--ry", (x * 16).toFixed(2) + "deg"); ph.style.setProperty("--rx", (-y * 10).toFixed(2) + "deg");
      });
      pv.addEventListener("pointerleave", function () { ph.style.removeProperty("--ry"); ph.style.removeProperty("--rx"); });
    }
  }

  // ------------------------------------------------------------------ sieć firm w tle
  // Kropki to firmy, linie to znajomości w okolicy, świecące punkty to zlecenia,
  // które biegną od zamawiającego do wykonawcy. Kursor przyciąga firmy i łączy je ze sobą.
  function net(hero, cv) {
    var ctx = cv.getContext("2d"), dpr = Math.min(devicePixelRatio || 1, 2);
    var W, H, nodes = [], pulses = [], rings = [], mouse = { x: -1e4, y: -1e4 }, R, running = true, last = 0;
    function size() {
      var r = hero.getBoundingClientRect(); W = cv.width = Math.round(r.width * dpr); H = cv.height = Math.round(r.height * dpr);
      R = 150 * dpr;
      var n = Math.max(28, Math.min(95, Math.round(r.width * r.height / 13000)));
      nodes = [];
      for (var i = 0; i < n; i++) nodes.push({
        x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .18 * dpr, vy: (Math.random() - .5) * .18 * dpr,
        r: (Math.random() * 1.6 + 1.2) * dpr, g: Math.random() < .22, f: 0
      });
    }
    function pair() {
      for (var t = 0; t < 12; t++) {
        var a = nodes[(Math.random() * nodes.length) | 0], b = nodes[(Math.random() * nodes.length) | 0];
        if (a !== b && Math.hypot(a.x - b.x, a.y - b.y) < R) return [a, b];
      }
      return null;
    }
    function frame(now) {
      if (!running) return;
      requestAnimationFrame(frame);
      var dt = Math.min(48, now - (last || now)); last = now;
      ctx.clearRect(0, 0, W, H);
      var i, j, a, b, d, dx, dy;
      for (i = 0; i < nodes.length; i++) {
        a = nodes[i];
        dx = mouse.x - a.x; dy = mouse.y - a.y; d = Math.hypot(dx, dy);
        if (d < R * 1.4 && d > 1) { a.vx += dx / d * .012 * dpr; a.vy += dy / d * .012 * dpr; }
        a.vx *= .985; a.vy *= .985;
        var sp = Math.hypot(a.vx, a.vy), min = .08 * dpr;
        if (sp < min) { a.vx += (Math.random() - .5) * .04 * dpr; a.vy += (Math.random() - .5) * .04 * dpr; }
        a.x += a.vx * dt / 16; a.y += a.vy * dt / 16;
        if (a.x < 0 || a.x > W) a.vx *= -1; if (a.y < 0 || a.y > H) a.vy *= -1;
        a.x = Math.max(0, Math.min(W, a.x)); a.y = Math.max(0, Math.min(H, a.y));
      }
      ctx.lineWidth = dpr;
      for (i = 0; i < nodes.length; i++) for (j = i + 1; j < nodes.length; j++) {
        a = nodes[i]; b = nodes[j]; d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < R) { ctx.strokeStyle = "rgba(190,225,255," + (0.22 * (1 - d / R)).toFixed(3) + ")"; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      }
      for (i = 0; i < nodes.length; i++) {
        a = nodes[i]; d = Math.hypot(mouse.x - a.x, mouse.y - a.y);
        if (d < R * 1.1) { ctx.strokeStyle = "rgba(160,255,210," + (0.35 * (1 - d / (R * 1.1))).toFixed(3) + ")"; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke(); }
      }
      if (pulses.length < 7 && Math.random() < dt / 380) { var p = pair(); if (p) pulses.push({ a: p[0], b: p[1], t: 0, s: .0006 + Math.random() * .0006 }); }
      for (i = pulses.length - 1; i >= 0; i--) {
        var q = pulses[i]; q.t += q.s * dt;
        if (q.t >= 1) { q.b.f = 1; rings.push({ x: q.b.x, y: q.b.y, t: 0 }); pulses.splice(i, 1); continue; }
        var e = easeOut(q.t), x = q.a.x + (q.b.x - q.a.x) * e, y = q.a.y + (q.b.y - q.a.y) * e;
        var tx = q.a.x + (q.b.x - q.a.x) * easeOut(Math.max(0, q.t - .12)), ty = q.a.y + (q.b.y - q.a.y) * easeOut(Math.max(0, q.t - .12));
        var gr = ctx.createLinearGradient(tx, ty, x, y); gr.addColorStop(0, "rgba(111,240,184,0)"); gr.addColorStop(1, "rgba(111,240,184,.9)");
        ctx.strokeStyle = gr; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke();
        ctx.fillStyle = "#c9ffe6"; ctx.shadowColor = "#6ff0b8"; ctx.shadowBlur = 14 * dpr;
        ctx.beginPath(); ctx.arc(x, y, 2.6 * dpr, 0, 6.283); ctx.fill(); ctx.shadowBlur = 0;
      }
      ctx.lineWidth = 1.5 * dpr;
      for (i = rings.length - 1; i >= 0; i--) {
        var rg = rings[i]; rg.t += dt / 900;
        if (rg.t >= 1) { rings.splice(i, 1); continue; }
        ctx.strokeStyle = "rgba(111,240,184," + (0.6 * (1 - rg.t)).toFixed(3) + ")";
        ctx.beginPath(); ctx.arc(rg.x, rg.y, (4 + 26 * easeOut(rg.t)) * dpr, 0, 6.283); ctx.stroke();
      }
      for (i = 0; i < nodes.length; i++) {
        a = nodes[i]; a.f *= .96;
        ctx.fillStyle = a.g || a.f > .05 ? "rgba(140,245,200," + (0.75 + a.f * .25).toFixed(3) + ")" : "rgba(225,240,255,.75)";
        ctx.beginPath(); ctx.arc(a.x, a.y, a.r + a.f * 2.5 * dpr, 0, 6.283); ctx.fill();
      }
    }
    size();
    addEventListener("resize", function () { clearTimeout(size.t); size.t = setTimeout(size, 150); });
    hero.addEventListener("pointermove", function (e) { var r = cv.getBoundingClientRect(); mouse.x = (e.clientX - r.left) * dpr; mouse.y = (e.clientY - r.top) * dpr; });
    hero.addEventListener("pointerleave", function () { mouse.x = mouse.y = -1e4; });
    var start = function () { if (!running) { running = true; last = 0; requestAnimationFrame(frame); } };
    new IntersectionObserver(function (es) { es[0].isIntersecting && !document.hidden ? start() : (running = false); }).observe(hero);
    document.addEventListener("visibilitychange", function () { document.hidden ? (running = false) : start(); });
    requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------------ aplikacja: wejście widoku
  function appEnter(app) {
    var t;
    var stagger = function () {
      app.classList.remove("enter"); void app.offsetWidth; app.classList.add("enter");
      $$(":scope > *", app).forEach(function (el, i) { el.style.setProperty("--d", Math.min(i, 8) * 55); });
      $$(".grid, .list, .reklist", app).forEach(function (g) {
        Array.prototype.forEach.call(g.children, function (el, i) { el.style.setProperty("--d", 120 + Math.min(i, 12) * 45); });
      });
      clearTimeout(t); t = setTimeout(function () { app.classList.remove("enter"); }, 1400);
    };
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) if (ms[i].target === app && ms[i].addedNodes.length) { stagger(); return; }
    }).observe(app, { childList: true });
  }
})();
