/* Tryb prezentacji:
   - tylny boczny przycisk myszy („Wstecz”) = uzupełnij dane na bieżącym ekranie,
   - przedni boczny przycisk myszy („Dalej”) = następny slajd,
   - kursor prezentera płynnie dojeżdża do pól i przycisków,
   - na końcu slajd z kodem QR,
   - Shift + Caps Lock = pełny ekran (i tryb prezentacji), Caps Lock + Q = kod QR. Esc zamyka slajd QR. */
(function () {
  'use strict';
  const SITE = 'https://krasnikrazem.colosorge.com/';
  const SEQ = [
    ['/panel', 'Panel'], ['/gielda', 'Giełda zleceń'], ['/zapotrzebowanie/nowe', 'Nowe zapotrzebowanie'], ['/zapotrzebowania', 'Moje zapotrzebowania'],
    ['/rozwiazania', 'Gotowe rozwiązania'], ['/rozwoj', 'Kompetencje'], ['/kompetencje', 'Baza kompetencji'], ['/zakupy', 'Wspólne zakupy']
  ];
  const PARENT = [[/^\/oferta\//, '/gielda'], [/^\/rozwiazania\//, '/rozwiazania'], [/^\/zapotrzebowanie\/(?!nowe)/, '/zapotrzebowania'], [/^\/kontrakt\//, '/zapotrzebowania'], [/^\/(profil|firma\/)/, '/panel']];
  let on = false, busy = false;

  const css = document.createElement('style');
  css.textContent = `
  body.prez, body.prez *{cursor:none!important}
  #prezCur{position:fixed;left:0;top:0;z-index:2147483002;pointer-events:none;width:26px;height:26px;transform:translate(-100px,-100px);display:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}
  body.prez #prezCur{display:block}body:has(#prezQR.on) #prezCur{display:none!important}
  .prezRip{position:fixed;z-index:99998;pointer-events:none;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;border:3px solid #1f6b4a;animation:prezRip .45s ease-out forwards}
  @media(max-width:760px){
    #tourGuide{width:calc(100% - 24px);font-size:13px;bottom:calc(8px + env(safe-area-inset-bottom))!important}
    body:has(.tabbar) #tourGuide{bottom:calc(70px + env(safe-area-inset-bottom))!important}
    body:has(#tourGuide) #app{padding-bottom:84px}
    body:has(#aiDrawer.on,.msheet.on,.switchNotice) #tourGuide{visibility:hidden}
  }
  @media(max-width:760px),(hover:none) and (pointer:coarse) and (max-height:500px){#prezCur,.prezRip{display:none!important}}
  @keyframes prezRip{from{transform:scale(.3);opacity:.9}to{transform:scale(1.3);opacity:0}}
  #prezPill{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483001;background:rgba(15,40,29,.86);color:#fff;border-radius:20px;padding:7px 14px;font:600 13px system-ui,sans-serif;opacity:0;transition:opacity .3s;pointer-events:none}
  #prezPill.on{opacity:1}
  #prezQR{position:fixed;inset:0;z-index:2147483000;background:linear-gradient(135deg,#1f6b4a,#0f3a27);color:#fff;display:none;align-items:center;justify-content:center;text-align:center;flex-direction:column;gap:18px;animation:prezIn .5s ease}
  #prezQR.on{display:flex}
  #prezQR h1{font-size:46px;margin:0;color:#fff}#prezQR p{font-size:20px;opacity:.9;margin:0}
  #prezQR .qr{background:#fff;border-radius:24px;padding:22px;box-shadow:0 30px 80px rgba(0,0,0,.35)}#prezQR .qr svg{display:block;width:min(46vh,420px);height:auto}
  #prezQR .url{font:700 24px system-ui,sans-serif;letter-spacing:.3px;color:#bff0d3}
  @keyframes prezIn{from{opacity:0}to{opacity:1}}`;
  document.head.appendChild(css);
  const cur = document.createElement('div'); cur.id = 'prezCur';
  cur.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2.5v17.2l4.6-4.4 2.9 6.6 3-1.3-2.9-6.5h6.3z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  const pill = document.createElement('div'); pill.id = 'prezPill';
  const qrBox = document.createElement('div'); qrBox.id = 'prezQR';
  document.body.append(cur, pill, qrBox);

  /* ---------- kursor prezentera: szybki, naturalny ruch po łuku ---------- */
  let cx = innerWidth / 2, cy = innerHeight / 2;
  const place = (x, y) => { cx = x; cy = y; cur.style.transform = `translate(${x - 4}px,${y - 2}px)`; };
  addEventListener('mousemove', e => { if (on && !busy) place(e.clientX, e.clientY); }, { passive: true });
  function fly(x, y) {
    if (!on) return Promise.resolve();
    const x0 = cx, y0 = cy, dx = x - x0, dy = y - y0, dist = Math.hypot(dx, dy);
    if (dist < 4 || FAST) { place(x, y); return Promise.resolve(); }
    const dur = Math.min(620, 170 + dist * 0.42);
    const bend = (Math.random() * 0.36 - 0.18) * dist;                 // łuk jak u ręki
    const mx = x0 + dx * 0.5 - dy / dist * bend, my = y0 + dy * 0.5 + dx / dist * bend;
    const over = 1 + Math.min(0.05, 14 / dist);                          // lekki „przestrzał” i dojazd
    return new Promise(res => {
      const t0 = performance.now();
      const step = now => {
        let t = Math.min(1, (now - t0) / dur);
        const e = t < 0.85 ? (1 - Math.pow(1 - t / 0.85, 3)) * over : over - (over - 1) * ((t - 0.85) / 0.15);
        const u = Math.min(e, over), a = (1 - u), px = a * a * x0 + 2 * a * u * mx + u * u * x, py = a * a * y0 + 2 * a * u * my + u * u * y;
        place(t < 1 ? px : x, t < 1 ? py : y);
        t < 1 ? requestAnimationFrame(step) : res();
      };
      requestAnimationFrame(step);
    });
  }
  function target(el) {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) return null;
    const w = Math.min(r.width * 0.5, 60), h = Math.min(r.height * 0.3, 8);
    return [r.left + r.width / 2 + (Math.random() - 0.5) * w, r.top + r.height / 2 + (Math.random() - 0.5) * h];
  }
  function ripple() { const d = document.createElement('div'); d.className = 'prezRip'; d.style.left = cx + 'px'; d.style.top = cy + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 500); }
  async function flyTo(el) { const p = el && target(el); if (p) await fly(p[0], p[1]); }

  /* pola wpisywane przez asystenta: kursor najpierw dojeżdża do pola */
  const typeOrig = typeInto;
  typeInto = async function (el, text, speed) {
    if (on && !FAST) { const e = typeof el === 'string' ? $(el) : el; if (e) { e.scrollIntoView({ block: 'center' }); busy = true; await flyTo(e); ripple(); busy = false; } }
    return typeOrig(el, text, speed);
  };
  /* kliknięcia wykonywane przez skrypt: kursor leci do przycisku */
  const clickOrig = HTMLElement.prototype.click;
  HTMLElement.prototype.click = function () {
    if (on && !FAST && !this.__prezFlown && this.isConnected) { busy = true; flyTo(this).then(() => { ripple(); busy = false; }); }
    return clickOrig.call(this);
  };
  async function clickAt(el) { busy = true; await flyTo(el); ripple(); await new Promise(r => setTimeout(r, 90)); busy = false; el.__prezFlown = true; clickOrig.call(el); el.__prezFlown = false; }

  /* ---------- slajdy ---------- */
  function showPill(t) { pill.textContent = t; pill.classList.add('on'); clearTimeout(showPill.t); showPill.t = setTimeout(() => pill.classList.remove('on'), 1800); }
  function closeOverlays() { closeModal(); const d = $('#aiDrawer'); if (d) d.classList.remove('on'); }
  function showQR() {
    let svg = '';
    try { const q = qrcode(0, 'M'); q.addData(SITE); q.make(); svg = q.createSvgTag(8, 0); } catch (e) { svg = '<p style="color:#000">QR niedostępny</p>'; }
    qrBox.innerHTML = `<h1>Kraśnik Razem</h1><p>Sieć współpracy firm z powiatu kraśnickiego. Sprawdź sam:</p><div class="qr">${svg}</div><div class="url">${SITE.replace(/^https:\/\//, '').replace(/\/$/, '')}</div><p style="font-size:15px;opacity:.7">Dziękujemy!</p>`;
    qrBox.classList.add('on'); showPill(`Slajd ${SEQ.length + 1}/${SEQ.length + 1} · Kod QR`);
  }
  async function next() {
    if (busy) return;
    if (typeof penBusy !== 'undefined' && penBusy) { FAST = true; return; }
    if (qrBox.classList.contains('on')) return;
    closeOverlays();
    const { path } = parseHash();
    if (!st.me) {                                          // przed rejestracją: strona startowa → rejestracja → kolejne kroki
      if (path === '/' || path === '') { const a = $('a[href="#/rejestracja"]'); a ? await clickAt(a) : (location.hash = '/rejestracja'); }
      else if (path === '/rejestracja') await fillAllReg();
      return;
    }
    let i = SEQ.findIndex(s => s[0] === path);
    if (i < 0) { const p = PARENT.find(x => x[0].test(path)); i = p ? SEQ.findIndex(s => s[0] === p[1]) : -1; }
    if (i >= SEQ.length - 1) return showQR();
    const [href, title] = SEQ[i + 1];
    if (href === '/kompetencje' || href === '/zakupy') { st.sideOpen = true; save(); const g = $('#moreSub'); if (g) { g.classList.add('open'); $('#moreGrp').classList.add('open'); await new Promise(r => setTimeout(r, 150)); } }
    const link = $(`.side.nav a[href="#${href}"]`);
    if (link && target(link)) await clickAt(link); else location.hash = href;
    showPill(`Slajd ${i + 2}/${SEQ.length + 1} · ${title}`);
  }
  async function fill() {
    if (busy) return;
    if (qrBox.classList.contains('on')) return;
    return penPress();
  }

  function setOn(v) {
    on = v; document.body.classList.toggle('prez', v);
    if (v) { place(cx, cy); showPill('Tryb prezentacji · tylny przycisk: uzupełnij · przedni: dalej'); }
    else { qrBox.classList.remove('on'); }
  }
  window.PREZ = { next, fill, on: setOn, qr: showQR };

  // Jeden pokaz od rejestracji do realizacji zamówienia.
  let buyerId, order, step = 0, moving = false;
  const guide = document.createElement('button');
  guide.className = 'btn';
  guide.style.cssText = 'position:fixed;bottom:12px;left:50%;transform:translateX(-50%);z-index:2147483005;max-width:96vw;height:auto;padding:10px 18px;white-space:normal;box-shadow:0 3px 16px #0003';
  const go = path => { closeOverlays(); location.hash = path; };
  const hit = selector => $(selector).click();
  const focusOn = selector => $(selector)?.scrollIntoView({block:'center',behavior:'smooth'});
  const steps = [
    ['P','Profil Zielonego Gaju',()=>go('/profil')],
    ['P','Giełda zleceń',()=>go('/gielda')],
    ['T','Dlaczego to zlecenie pasuje?',()=>penPress()],
    ['P','Oferty firm',()=>go('/gielda?v=oferty')],
    ['P','Zamówienie na dżem',()=>go('/zapotrzebowanie/nowe')],
    ['T','Wpisz 10 000 słoików',()=>penPress()],
    ['T','Wyślij zapotrzebowanie',()=>{
      if (!$('#nt')?.value) return false;
      $('#needF').requestSubmit();
      order = st.needs.find(n=>n.by===buyerId);
      return !!order;
    }],
    ['P','Profil wykonawcy',()=>{
      if (!order?.match || !$('#lmap')) { showPill('Trwa analiza zamówienia'); return false; }
      go('/firma/'+order.match.proc.id);
    }],
    ['T','Wybierz termin rozmowy',()=>{hit('#meet');hit('.slots button');}],
    ['T','Zaproś na spotkanie',()=>hit('#mOk')],
    ['P','Przejdź do WITABO',()=>switchTo(order.match.proc.id)],
    ['T','Powiadomienia wykonawcy',()=>hit('#bell')],
    ['P','Kosztorys i ryzyko',()=>go('/kontrakt/'+order.id)],
    ['P','Terminarz i korzyści',()=>focusOn('#acc')],
    ['T','Przyjmij kontrakt w demo',()=>{hit('#acc');focusOn('.ctr .status');}],
    ['P','Giełda WITABO',()=>go('/gielda?v=oferty')],
    ['T','Przygotuj ofertę WITABO',()=>{
      hit('#addOffer');
      if ($('#fillOffer')) return $('#fillOffer').click();
      $('#ofT').value='Kwaśny dżem malinowy pod marką klienta';
      $('#ofQ').value='2 000 słoików miesięcznie';
      $('#ofP').value=dec(order.match.price,2)+' zł / szt.';
      $('#ofD').value=order.from;
      $('#ofX').value='Słoik 280 g. Maliny i porzeczki z powiatu, bez kwasku cytrynowego. Przykładowa oferta produkcji i rozlewu.';
    }],
    ['T','Dodaj ofertę do giełdy demo',()=>$('#ofF').requestSubmit()],
    ['P','Wróć do Zielonego Gaju',()=>switchTo(buyerId)],
    ['T','Potwierdzenie od WITABO',()=>hit('#bell')],
    ['P','Moje zapotrzebowania',()=>go('/zapotrzebowania')],
    ['P','Przyjęte zamówienie',()=>go('/zapotrzebowanie/'+order.id)],
    ['P','Oferta WITABO u kupującego',()=>go('/gielda?v=oferty&q=dżem')],
    ['P','Gotowe rozwiązania',()=>go('/rozwiazania')],
    ['T','Od owoców do piekarni',()=>penPress()],
    ['T','Analiza współpracy',()=>{hit('[data-ai="0"]');focusOn('#ai0');}],
    ['T','Zaproponuj współpracę w demo',()=>hit('[data-prop="0"]')],
    ['P','Rozwój firmy',()=>go('/rozwoj')],
    ['T','Zapytaj o kompetencje',()=>penPress()],
    ['P','Baza specjalistów',()=>go('/kompetencje')],
    ['T','Asystent firmy',()=>openAgentFor('person')],
    ['T','Przygotuj profil specjalisty',()=>{
      $('#aiIn').value='Technolog żywności, 6 lat doświadczenia, zna HACCP, obsługuje pasteryzator.';
      $('#aiF').requestSubmit();
    }],
    ['P','Wspólne zakupy',()=>go('/zakupy')],
    ['T','Dołącz do grupy w demo',()=>{const b=$('[data-join]');if(b)b.click();}],
    ['P','Ustawienia powiadomień',()=>go('/ustawienia')],
    ['P','Kod QR',()=>showQR()]
  ];
  function current() {
    if (st.me) return steps[step] || steps.at(-1);
    if (!reg || location.hash!=='#/rejestracja') return ['P','Zacznij rejestrację'];
    if (reg.step===4 && reg.consent) return ['T','Otwórz konto demo'];
    return pen ? ['T',['Wpisz NIP','Wczytaj realizacje','Zaznacz kompetencje','Dodaj maszyny','Zaznacz zgodę w demo'][reg.step]] : ['P','Dalej'];
  }
  function hint() {
    if (!tourMode) return;
    guide.hidden = qrBox.classList.contains('on');
    guide.style.display = guide.hidden ? 'none' : 'block';
    const [key,label] = current();
    guide.textContent = 'Demo · '+(st.me==='witabo'?'B · WITABO':'A · Zielony Gaj')+'   |   '+(key==='T'?'Tylny':'Przedni')+' → '+label;
  }
  async function advance(key) {
    if (penBusy) { FAST=true; return; }
    if (moving || busy || qrBox.classList.contains('on')) return;
    if (!st.me) {
      if (key!==current()[0]) return;
      moving=true;
      try { await (key==='T' ? fill() : next()); }
      finally { moving=false; hint(); }
      return;
    }
    buyerId ||= st.me;
    const [expected,,action] = steps[step] || steps.at(-1);
    if (key!==expected) {showPill('Użyj przycisku wskazanego na dole');return;}
    moving=true;
    try {
      if (await action()!==false) step++;
      hint();
      await new Promise(resolve=>setTimeout(resolve,250));
    } catch (e) {console.error(e);showPill('Odśwież stronę, aby rozpocząć pokaz od początku');}
    finally {moving=false;hint();}
  }
  guide.id = 'tourGuide';
  guide.onclick=e=>{e.stopPropagation();advance(current()[0]);};
  addEventListener('hashchange',hint);
  new MutationObserver(hint).observe(qrBox,{attributes:true,attributeFilter:['class']});
  window.PREZ.refreshGuide = hint;
  // Ręczne skróty i przyciski prezentera korzystają z tego samego zamówienia.
  function resumeAt(label) {
    step = steps.findIndex(entry => entry[1] === label);
    hint();
  }
  window.PREZ.readyToSend = () => {
    if (!moving) resumeAt('Wyślij zapotrzebowanie');
  };
  window.PREZ.syncOrder = (n, side) => {
    if (!tourMode || moving) return;
    order = n; buyerId = n.by;
    if (side === 'supplier') resumeAt(n.status === 'zaakceptowany' ? 'Giełda WITABO' : 'Terminarz i korzyści');
    else if (n.status !== 'zaakceptowany') resumeAt('Profil wykonawcy');
  };
  window.PREZ.startRegistration = () => {
    step=0; buyerId=null; order=null;
    document.body.append(guide);
    hint();
  };
  window.PREZ.endRegistration = () => { guide.remove(); setOn(false); };
  if (tourMode) window.PREZ.startRegistration();

  /* boczne przyciski myszy: 3 = Wstecz (tylny), 4 = Dalej (przedni). Blokujemy nawigację przeglądarki. */
  const side = e => e.pointerType !== 'pen' && (e.button === 3 || e.button === 4);
  ['pointerdown', 'mousedown'].forEach(t => addEventListener(t, e => {
    if (!side(e)) return; e.preventDefault(); e.stopImmediatePropagation();
    if (t === 'mousedown' && e.__done) return;
    if (t === 'pointerdown' || !side.last || Date.now() - side.last > 150) {
      side.last = Date.now(); if (!on) setOn(true);
      if (tourMode) advance(e.button===4?'P':'T'); else e.button === 4 ? next() : fill();
    }
  }, { capture: true }));
  ['pointerup', 'mouseup', 'auxclick'].forEach(t => addEventListener(t, e => { if (side(e)) { e.preventDefault(); e.stopImmediatePropagation(); } }, { capture: true }));

  /* Shift + Caps Lock = pełny ekran (oba porządki naciśnięcia) */
  let caps = false, shift = false;
  function toggleFull() {
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen).call(document.documentElement).catch(() => {});
    if (!on) setOn(true);
  }
  addEventListener('keydown', e => {
    if (tourMode && ['ArrowRight','F9',' '].includes(e.key)) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) advance(e.key==='F9'?'T':'P');
      return;
    }
    if (e.code === 'CapsLock') { caps = true; if (e.shiftKey || shift) { e.preventDefault(); toggleFull(); } }
    else if (e.key === 'Shift') { if (caps && !shift) toggleFull(); shift = true; }
    else if (e.code === 'KeyQ' && (caps || (e.getModifierState && e.getModifierState('CapsLock') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)))) {
      /* Caps Lock + Q: pokaż / schowaj kod QR do strony (działa też poza trybem prezentacji) */
      e.preventDefault(); e.stopImmediatePropagation();
      if (qrBox.classList.contains('on')) qrBox.classList.remove('on'); else showQR();
    }
    else if (e.key === 'Escape' && qrBox.classList.contains('on')) qrBox.classList.remove('on');
    else if (on && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && (e.key === 'ArrowRight' || e.key === ' ')) { e.preventDefault(); next(); }
  }, true);
  addEventListener('keyup', e => { if (e.code === 'CapsLock') caps = false; if (e.key === 'Shift') shift = false; }, true);
  addEventListener('blur', () => { caps = shift = false; });
  addEventListener('hashchange', () => qrBox.classList.remove('on'));
  if (/[?&]prezentacja/.test(location.search)) setOn(true);
})();
