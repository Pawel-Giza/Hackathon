/* Dostępność i pomoc telefoniczna (dla osób starszych i z niepełnosprawnościami).
   - Przycisk „Dostępność” (prawa krawędź ekranu, skrót Alt+D): większy tekst, wysoki kontrast,
     czytanie na głos, większe przyciski i odstępy, podkreślone linki, wyraźna ramka fokusu,
     zatrzymanie animacji, czytelna czcionka. Ustawienia zapamiętane w tej przeglądarce.
   - „Wolisz zadzwonić?”: numer telefonu na stronie startowej, w rejestracji i w panelu dostępności.
     Numer ustawia się w KONTAKT poniżej (albo window.KONTAKT w config.js).
   - Link „Przejdź do treści” dla klawiatury i czytników ekranu, etykiety ARIA dla przycisków-ikon. */
(function () {
  'use strict';
  const KONTAKT = Object.assign({
    tel: '',                                   // ← WPISAĆ numer, np. '81 000 00 00'
    godziny: 'pon.–pt. 8:00–16:00',
    kto: 'Konsultant Kraśnik Razem',
    opis: 'Pomożemy założyć konto, dodać zapotrzebowanie albo znaleźć wykonawcę. Bez komputera, przez telefon.'
  }, window.KONTAKT || {});
  const telHref = () => 'tel:+48' + KONTAKT.tel.replace(/\D/g, '').replace(/^48(?=\d{9}$)/, '');
  const KEY = 'kr-dostepnosc';
  let S = {}; try { S = JSON.parse(localStorage[KEY] || '{}'); } catch (e) {}
  const save = () => { try { localStorage[KEY] = JSON.stringify(S); } catch (e) {} };
  const ICON = {
    a11y: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="4.5" r="2"/><path d="M4 8.5l8 1.5 8-1.5M12 10v4.5m0 0l-3.5 6.5M12 14.5l3.5 6.5"/></svg>',
    tel: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>',
    spk: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>'
  };

  const css = document.createElement('style');
  css.textContent = `
  /* przycisk i panel */
  #a11yBtn{position:fixed;right:0;top:42%;z-index:1400;display:flex;flex-direction:column;align-items:center;gap:4px;
    background:#1d4ed8;color:#fff;border:0;border-radius:14px 0 0 14px;padding:12px 9px 10px;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.25);
    font:700 11.5px system-ui,sans-serif;letter-spacing:.2px}
  #a11yBtn:hover,#a11yBtn:focus-visible{background:#1e40af;outline:3px solid #facc15;outline-offset:2px}
  #a11yPanel{position:fixed;right:14px;top:50%;transform:translateY(-50%);z-index:1600;width:min(400px,calc(100vw - 28px));max-height:calc(100vh - 28px);overflow:auto;
    background:#fff;color:#15211c;border-radius:18px;box-shadow:0 24px 70px rgba(0,0,0,.3);padding:18px 18px 16px;display:none;font-family:system-ui,sans-serif}
  #a11yPanel.on{display:block}
  #a11yPanel h2{font-size:20px;margin:0 0 2px;display:flex;align-items:center;gap:8px}
  #a11yPanel .sub{font-size:13.5px;color:#4b5a54;margin:0 0 12px}
  #a11yPanel .x{position:absolute;right:12px;top:12px;width:40px;height:40px;border-radius:10px;border:0;background:#f2f5f3;font-size:22px;cursor:pointer;color:#15211c}
  #a11yPanel .grp{border-top:1px solid #eef2ef;padding:12px 0 4px}
  #a11yPanel .lbl{font-weight:700;font-size:14.5px;margin-bottom:8px}
  #a11yPanel .seg{display:flex;gap:6px}
  #a11yPanel .seg button,#a11yPanel .tg{flex:1;min-height:46px;border-radius:12px;border:2px solid #d5ddd8;background:#fff;color:#15211c;font:700 15px system-ui,sans-serif;cursor:pointer}
  #a11yPanel .seg button[aria-pressed="true"],#a11yPanel .tg[aria-pressed="true"]{border-color:#1d4ed8;background:#e8efff;color:#1d3fa8}
  #a11yPanel .tgs{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  #a11yPanel .tg{display:flex;align-items:center;justify-content:center;text-align:center;padding:8px;font-size:14px;line-height:1.2}
  #a11yPanel .row2{display:flex;gap:8px;margin-top:8px}
  #a11yPanel .act{flex:1;min-height:46px;border-radius:12px;border:0;background:#1d4ed8;color:#fff;font:700 15px system-ui,sans-serif;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px}
  #a11yPanel .act.o{background:#f2f5f3;color:#15211c}
  #a11yPanel :focus-visible{outline:3px solid #facc15;outline-offset:2px}
  .telCard{display:flex;gap:14px;align-items:center;background:#fff8e6;border:2px solid #f0c45a;border-radius:16px;padding:14px 16px;color:#3b2a05;font-family:inherit}
  .telCard .ic{width:48px;height:48px;border-radius:50%;background:#a86d14;color:#fff;display:grid;place-items:center;flex:none}
  .telCard b{display:block;font-size:16px;margin-bottom:2px}
  .telCard .num{display:inline-block;font-size:24px;font-weight:800;color:#7a4b00;text-decoration:none;letter-spacing:.5px;margin:2px 0}
  .telCard .num:focus-visible{outline:3px solid #1d4ed8;outline-offset:2px}
  .telCard small{display:block;font-size:13px;color:#6b5320}
  .land .telCard{margin-top:22px;max-width:520px}
  #a11yPanel .telCard{margin-top:4px}
  #skipLink{position:fixed;left:12px;top:-60px;z-index:3000;background:#1d4ed8;color:#fff;padding:10px 16px;border-radius:10px;font:700 15px system-ui,sans-serif;transition:top .15s}
  #skipLink:focus{top:12px}
  #a11yRead{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:1650;background:#1d4ed8;color:#fff;border-radius:14px;padding:10px 12px 10px 16px;
    display:none;align-items:center;gap:12px;font:700 15px system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.3)}
  #a11yRead.on{display:flex}#a11yRead button{min-height:40px;border-radius:10px;border:0;background:#fff;color:#1d3fa8;font:700 14px system-ui,sans-serif;padding:0 14px;cursor:pointer}
  .a11y-reading{outline:3px solid #facc15!important;outline-offset:3px;background:rgba(250,204,21,.15)!important}
  body.prez #a11yBtn{display:none}

  /* tryby */
  html.a11y-t1 #app{zoom:1.15} html.a11y-t2 #app{zoom:1.3} html.a11y-t3 #app{zoom:1.5}
  html.a11y-font body,html.a11y-font input,html.a11y-font button,html.a11y-font textarea,html.a11y-font select{font-family:Verdana,Tahoma,"Segoe UI",sans-serif!important;letter-spacing:.02em}
  html.a11y-space body{line-height:1.75!important} html.a11y-space p,html.a11y-space li{word-spacing:.12em}
  html.a11y-space .btn,html.a11y-space button,html.a11y-space .in,html.a11y-space input,html.a11y-space select{min-height:48px}
  html.a11y-space .side.nav a{padding-top:12px;padding-bottom:12px}
  html.a11y-links a{text-decoration:underline!important;text-underline-offset:3px}
  html.a11y-focus *:focus{outline:4px solid #facc15!important;outline-offset:3px!important;box-shadow:0 0 0 7px #1d4ed8!important}
  html.a11y-motion *,html.a11y-motion *::before,html.a11y-motion *::after{animation-duration:.001ms!important;animation-iteration-count:1!important;transition-duration:.001ms!important;scroll-behavior:auto!important}
  html.a11y-contrast{--ink:#000;--ink2:#111;--mut:#222;--line:#000;--line2:#444;--bg:#fff;--card:#fff;--green:#004d26;--green-d:#003318;--green2:#fff;--rasp:#8a0022;--rasp2:#fff;--amber:#5c3a00;--amber2:#fff;--blue:#002e80;--blue2:#fff}
  html.a11y-contrast body{background:#fff!important;color:#000!important}
  html.a11y-contrast #app .card,html.a11y-contrast #app .offer,html.a11y-contrast #app .pt{border:2px solid #000!important;box-shadow:none!important}
  html.a11y-contrast #app .btn{border:2px solid #000!important}
  html.a11y-contrast #app .mut,html.a11y-contrast #app .ink2,html.a11y-contrast #app small,html.a11y-contrast #app .sm,html.a11y-contrast #app .xs{color:#111!important}
  html.a11y-contrast #app input,html.a11y-contrast #app textarea,html.a11y-contrast #app select{border:2px solid #000!important;background:#fff!important;color:#000!important}`;
  document.head.appendChild(css);

  /* ---------- elementy ---------- */
  const skip = document.createElement('a'); skip.id = 'skipLink'; skip.href = '#'; skip.textContent = 'Przejdź do treści';
  skip.onclick = e => { e.preventDefault(); const m = document.querySelector('#view, .main, .land, #app'); if (m) { m.setAttribute('tabindex', '-1'); m.focus(); } };
  const btn = document.createElement('button'); btn.id = 'a11yBtn'; btn.type = 'button';
  btn.setAttribute('aria-label', 'Ułatwienia dostępu (Alt+D)'); btn.setAttribute('aria-haspopup', 'dialog'); btn.innerHTML = ICON.a11y + '<span>Dostępność</span>';
  const panel = document.createElement('div'); panel.id = 'a11yPanel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'false'); panel.setAttribute('aria-labelledby', 'a11yH');
  const reader = document.createElement('div'); reader.id = 'a11yRead'; reader.setAttribute('role', 'status');
  reader.innerHTML = `${ICON.spk}<span id="a11yReadT">Czytam na głos…</span><button type="button" id="a11yStop">Zatrzymaj</button>`;
  document.body.prepend(skip); document.body.append(btn, panel, reader);

  function telCard(compact) {
    if (!KONTAKT.tel) return '';
    return `<div class="telCard" role="region" aria-label="Pomoc telefoniczna"><span class="ic">${ICON.tel}</span><div>
      <b>Wolisz zadzwonić?</b>${compact ? '' : `<small>${KONTAKT.opis}</small>`}
      <a class="num" href="${telHref()}" aria-label="Zadzwoń: ${KONTAKT.tel.split('').join(' ')}">${KONTAKT.tel}</a>
      <small>${KONTAKT.kto} · ${KONTAKT.godziny}</small></div></div>`;
  }

  const TOG = [['contrast', 'Wysoki kontrast'], ['space', 'Większe przyciski i odstępy'], ['font', 'Czytelna czcionka'], ['links', 'Podkreśl linki'], ['focus', 'Wyraźna ramka (klawiatura)'], ['motion', 'Zatrzymaj animacje']];
  function drawPanel() {
    const t = S.text || 0;
    panel.innerHTML = `<button class="x" type="button" aria-label="Zamknij panel dostępności">×</button>
      <h2 id="a11yH">${ICON.a11y} Dostępność</h2><p class="sub">Dopasuj stronę do siebie. Ustawienia zostaną zapamiętane na tym urządzeniu. Skrót: Alt+D.</p>
      <div class="grp"><div class="lbl" id="a11yTL">Wielkość tekstu</div>
        <div class="seg" role="group" aria-labelledby="a11yTL">${['A', 'A+', 'A++', 'A+++'].map((l, i) => `<button type="button" data-t="${i}" aria-pressed="${t === i}" style="font-size:${14 + i * 3}px">${l}</button>`).join('')}</div></div>
      <div class="grp"><div class="lbl">Czytanie na głos</div>
        <div class="row2" style="margin-top:0"><button type="button" class="act" id="a11ySay">${ICON.spk} Przeczytaj stronę</button></div>
        <div class="tgs" style="margin-top:8px"><button type="button" class="tg" data-k="clickread" aria-pressed="${!!S.clickread}">Czytaj to, co kliknę</button><button type="button" class="tg" data-k="slow" aria-pressed="${!!S.slow}">Czytaj wolniej</button></div></div>
      <div class="grp"><div class="lbl">Wygląd</div><div class="tgs">${TOG.map(([k, l]) => `<button type="button" class="tg" data-k="${k}" aria-pressed="${!!S[k]}">${l}</button>`).join('')}</div></div>
      ${KONTAKT.tel ? `<div class="grp">${telCard(false)}</div>` : ''}
      <div class="row2"><button type="button" class="act o" id="a11yReset">Przywróć domyślne</button><button type="button" class="act" id="a11yClose">Gotowe</button></div>`;
    panel.querySelector('.x').onclick = close; panel.querySelector('#a11yClose').onclick = close;
    panel.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { S.text = +b.dataset.t; save(); apply(); drawPanel(); panel.querySelector(`[data-t="${S.text}"]`).focus(); });
    panel.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const k = b.dataset.k; S[k] = !S[k]; save(); apply(); drawPanel(); panel.querySelector(`[data-k="${k}"]`).focus(); });
    panel.querySelector('#a11ySay').onclick = () => { close(); readPage(); };
    panel.querySelector('#a11yReset').onclick = () => { S = {}; save(); apply(); drawPanel(); };
  }
  function apply() {
    const h = document.documentElement;
    ['a11y-t1', 'a11y-t2', 'a11y-t3'].forEach(c => h.classList.remove(c)); if (S.text) h.classList.add('a11y-t' + S.text);
    TOG.forEach(([k]) => h.classList.toggle('a11y-' + k, !!S[k]));
    btn.setAttribute('aria-pressed', Object.values(S).some(Boolean) ? 'true' : 'false');
  }
  let lastFocus = null;
  function open() { lastFocus = document.activeElement; drawPanel(); panel.classList.add('on'); btn.setAttribute('aria-expanded', 'true'); setTimeout(() => panel.querySelector('[data-t]').focus(), 30); }
  function close() { panel.classList.remove('on'); btn.setAttribute('aria-expanded', 'false'); if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  btn.onclick = () => panel.classList.contains('on') ? close() : open();
  addEventListener('keydown', e => {
    if (e.altKey && (e.key === 'd' || e.key === 'D')) { e.preventDefault(); panel.classList.contains('on') ? close() : open(); }
    else if (e.key === 'Escape' && panel.classList.contains('on')) close();
    else if (e.key === 'Escape' && speechSynthesis.speaking) stopRead();
  });

  /* ---------- czytanie na głos (syntezator mowy przeglądarki, pl-PL) ---------- */
  const canSpeak = 'speechSynthesis' in window;
  let reading = null;
  function voice() { const v = speechSynthesis.getVoices(); return v.find(x => /^pl/i.test(x.lang) && /natural|online|google/i.test(x.name)) || v.find(x => /^pl/i.test(x.lang)) || null; }
  function cleanText(el) {
    const c = el.cloneNode(true); c.querySelectorAll('script,style,svg,[aria-hidden="true"],#a11yPanel,#a11yBtn,#apCap,#apHud,#prezPill').forEach(x => x.remove());
    return (c.innerText || c.textContent || '').replace(/\s+\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
  }
  function say(text, el) {
    if (!canSpeak || !text) return; stopRead();
    const parts = text.match(/[^.!?\n]+[.!?]?/g) || [text];             // krótkie zdania: Chrome nie urywa długich wypowiedzi
    reading = el || null; if (reading) reading.classList.add('a11y-reading');
    reader.classList.add('on'); reader.querySelector('#a11yReadT').textContent = 'Czytam na głos…';
    parts.map(s => s.trim()).filter(Boolean).forEach((s, i, a) => {
      const u = new SpeechSynthesisUtterance(s); u.lang = 'pl-PL'; const v = voice(); if (v) u.voice = v; u.rate = S.slow ? 0.8 : 1;
      if (i === a.length - 1) u.onend = () => stopRead(true);
      speechSynthesis.speak(u);
    });
  }
  function stopRead(natural) { if (canSpeak && !natural) speechSynthesis.cancel(); reader.classList.remove('on'); if (reading) reading.classList.remove('a11y-reading'); reading = null; }
  function readPage() { const m = document.querySelector('#view') || document.querySelector('.land') || document.querySelector('#app'); if (m) say(cleanText(m)); }
  reader.querySelector('#a11yStop').onclick = () => stopRead();
  document.addEventListener('click', e => {
    if (!S.clickread || e.target.closest('#a11yPanel,#a11yBtn,#a11yRead')) return;
    const el = e.target.closest('p,h1,h2,h3,li,label,td,.pt,.offer,.card,button,a') || e.target;
    say(cleanText(el), el);
  }, true);
  if (canSpeak) speechSynthesis.onvoiceschanged = () => {};

  /* ---------- wstawki na stronach: telefon na stronie startowej i w rejestracji, etykiety ARIA ---------- */
  function decorate() {
    const land = document.querySelector('.land .land-l .hero');
    if (land && KONTAKT.tel && !land.querySelector('.telCard')) land.insertAdjacentHTML('beforeend', telCard(false));
    const regSide = location.hash === '#/rejestracja' && document.querySelector('#app .card ~ .card, #app aside, #app .side-col');
    if (regSide && KONTAKT.tel && !document.querySelector('#app .telCard')) regSide.insertAdjacentHTML('beforebegin', '<div style="margin-bottom:12px">' + telCard(true) + '</div>');
    document.querySelectorAll('#app button:not([aria-label]), #app a:not([aria-label])').forEach(b => {
      if (!b.textContent.trim()) { const t = b.getAttribute('title') || b.id || ''; if (t) b.setAttribute('aria-label', t.replace(/^m(?=[A-Z])/, '')); }
    });
    const main = document.querySelector('#view'); if (main && !main.getAttribute('role')) main.setAttribute('role', 'main');
    document.documentElement.lang = 'pl';
  }
  new MutationObserver(() => { clearTimeout(decorate.t); decorate.t = setTimeout(decorate, 60); }).observe(document.getElementById('app'), { childList: true, subtree: true });
  addEventListener('hashchange', () => { stopRead(); setTimeout(decorate, 80); });
  apply(); decorate();
  window.A11Y = { open, close, readPage, say, set: (k, v) => { S[k] = v; save(); apply(); }, kontakt: KONTAKT };
})();
