/* Tryb deweloperski: zaznaczasz element, piszesz uwagę, idzie do zespołu (devserver.py). */
(function () {
  'use strict';
  const qs = new URLSearchParams(location.search);
  if (qs.has('dev')) { device.dev = qs.get('dev') !== '0'; saveDev(); }
  let on = false, hover = null, items = [], known = {}, polling = null;

  const style = document.createElement('style');
  style.textContent = `
  @media (max-width:760px){#devPill{bottom:calc(76px + env(safe-area-inset-bottom))!important;max-width:96vw;overflow-x:auto}#devPill button{padding:0 11px;font-size:13px}#devList,#devPop{left:8px!important;right:8px;width:auto!important}}
  #devPill{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9000;display:flex;gap:6px;align-items:center;background:#111;color:#fff;border-radius:40px;padding:6px;box-shadow:0 10px 30px rgba(0,0,0,.3);font:600 14px "Segoe UI",system-ui,sans-serif}
  #devPill button{border:0;border-radius:30px;height:40px;padding:0 16px;font:inherit;cursor:pointer;background:#2a2a2a;color:#fff}
  #devPill button.on{background:#e8364f}
  #devPill .cnt{background:#e8364f;border-radius:10px;padding:1px 7px;font-size:12px;margin-left:6px}
  body.devmode, body.devmode *{cursor:crosshair!important}
  #devBox{position:fixed;pointer-events:none;z-index:8999;border:2px solid #e8364f;background:rgba(232,54,79,.08);border-radius:6px;transition:all .06s;display:none}
  #devTag{position:absolute;left:-2px;top:-22px;background:#e8364f;color:#fff;font:600 11px monospace;padding:2px 6px;border-radius:4px;white-space:nowrap}
  #devPop{position:fixed;z-index:9001;width:380px;background:#fff;border-radius:16px;box-shadow:0 24px 70px rgba(0,0,0,.3);padding:16px;display:none;font-family:"Segoe UI",system-ui,sans-serif;cursor:auto}
  #devPop *{cursor:auto!important}
  #devPop h4{font-size:15px;margin-bottom:8px}
  #devPop .types{display:flex;gap:6px;margin-bottom:8px}
  #devPop .types button{flex:1;height:36px;border-radius:10px;border:1px solid #e3e8e5;background:#fff;font-weight:600;font-size:13px;cursor:pointer!important}
  #devPop .types button.sel{background:#fcebf0;border-color:#e8364f;color:#b3264a}
  #devPop textarea{width:100%;min-height:96px;border:1px solid #e3e8e5;border-radius:10px;padding:10px;font:15px inherit;resize:vertical;outline:none}
  #devPop .row2{display:flex;gap:8px;justify-content:flex-end;margin-top:10px}
  #devPop .row2 button{height:40px;padding:0 16px;border-radius:10px;border:1px solid #e3e8e5;background:#fff;font-weight:600;cursor:pointer!important}
  #devPop .row2 button.go{background:#e8364f;border-color:#e8364f;color:#fff}
  #devPop .el{font:12px monospace;color:#87958f;margin-bottom:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #devList{position:fixed;right:16px;bottom:76px;z-index:9001;width:400px;max-height:60vh;overflow:auto;background:#fff;border-radius:16px;box-shadow:0 24px 70px rgba(0,0,0,.3);padding:12px;display:none;font-family:"Segoe UI",system-ui,sans-serif}
  #devList .it{padding:10px;border-bottom:1px solid #eef2ef;font-size:13.5px}
  #devList .it b{font-size:12px;border-radius:8px;padding:1px 7px;margin-right:6px}
  #devList .reply{margin-top:4px;color:#1f6b4a;font-size:13px}
  `;
  document.head.appendChild(style);

  const pill = document.createElement('div'); pill.id = 'devPill';
  const box = document.createElement('div'); box.id = 'devBox'; box.innerHTML = '<span id="devTag"></span>';
  const pop = document.createElement('div'); pop.id = 'devPop';
  const list = document.createElement('div'); list.id = 'devList';
  document.body.append(box, pop, list, pill);
  const isDevUi = el => el && el.closest && el.closest('#devPill,#devPop,#devList');

  function drawPill() {
    pill.style.display = device.dev ? 'flex' : 'none';
    const open = items.filter(i => i.status !== 'naprawione').length;
    pill.innerHTML = `<button id="dvT" class="${on ? 'on' : ''}">${on ? 'Zaznaczanie włączone (Esc)' : 'Zaznacz błąd'}</button><button id="dvP">Uwaga do strony</button><button id="dvL">Zgłoszenia${open ? `<span class="cnt">${open}</span>` : ''}</button><button id="dvX" title="Wyłącz tryb deweloperski">×</button>`;
    pill.querySelector('#dvT').onclick = () => setOn(!on);
    pill.querySelector('#dvP').onclick = () => openPop(null, innerWidth / 2 - 190, innerHeight / 2 - 150);
    pill.querySelector('#dvL').onclick = () => { list.style.display = list.style.display === 'block' ? 'none' : 'block'; drawList(); };
    pill.querySelector('#dvX').onclick = () => { device.dev = false; saveDev(); setOn(false); list.style.display = 'none'; drawPill(); };
  }
  function setOn(v) { on = v; document.body.classList.toggle('devmode', on); if (!on) box.style.display = 'none'; drawPill(); }

  function selector(el) {
    const parts = [];
    while (el && el.nodeType === 1 && el.id !== 'app' && parts.length < 6) {
      let p = el.tagName.toLowerCase();
      if (el.id) { parts.unshift(p + '#' + el.id); break; }
      const cls = [...el.classList].filter(c => !/^(on|open|sel|flash|typing)$/.test(c)).slice(0, 2);
      if (cls.length) p += '.' + cls.join('.');
      const sib = el.parentElement ? [...el.parentElement.children].filter(c => c.tagName === el.tagName) : [];
      if (sib.length > 1) p += `:nth-of-type(${sib.indexOf(el) + 1})`;
      parts.unshift(p); el = el.parentElement;
    }
    return parts.join(' > ');
  }

  addEventListener('pointermove', e => {
    if (!on || isDevUi(e.target) || pop.style.display === 'block') return;
    const el = document.elementFromPoint(e.clientX, e.clientY); if (!el || isDevUi(el)) return;
    hover = el; const r = el.getBoundingClientRect();
    Object.assign(box.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    box.firstChild.textContent = selector(el).split(' > ').pop();
  }, true);
  const block = e => { if (on && !isDevUi(e.target)) { if (e.type !== 'touchstart') e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); } };
  ['pointerdown', 'mousedown', 'touchstart', 'pointerup', 'mouseup'].forEach(t => addEventListener(t, block, { capture: true, passive: false }));
  addEventListener('click', e => {
    if (!on || isDevUi(e.target)) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    const el = document.elementFromPoint(e.clientX, e.clientY) || e.target;
    hover = el; openPop(el, Math.min(e.clientX + 12, innerWidth - 400), Math.min(e.clientY + 12, innerHeight - 330));
  }, true);
  /* Caps Lock + D (jak Caps Lock + Q dla kodu QR): włącza tryb deweloperski i zaznaczanie; drugi raz wyłącza zaznaczanie */
  let capsHeld = false;
  addEventListener('keyup', e => { if (e.code === 'CapsLock') capsHeld = false; }, true);
  addEventListener('blur', () => { capsHeld = false; });
  window.devToggle = () => { if (!device.dev) { window.devEnable(true); setOn(true); toast('Tryb deweloperski', 'Kliknij element, opisz błąd i wyślij. Esc kończy zaznaczanie.'); } else setOn(!on); };
  addEventListener('keydown', e => {
    if (e.code === 'CapsLock') capsHeld = true;
    const typing = /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '');
    if (e.code === 'KeyD' && (capsHeld || (e.getModifierState && e.getModifierState('CapsLock') && !typing))) { e.preventDefault(); e.stopImmediatePropagation(); window.devToggle(); return; }
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'e') { e.preventDefault(); if (!device.dev) window.devEnable(true); setOn(!on); }
    else if (e.key === 'Escape' && (on || pop.style.display === 'block')) { pop.style.display = 'none'; setOn(false); }
  }, true);

  let target = null, type = 'Błąd';
  function openPop(el, x, y) {
    target = el;
    const r = el && el.getBoundingClientRect();
    if (el) Object.assign(box.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    pop.innerHTML = `<h4>${el ? 'Co jest nie tak z tym elementem?' : 'Uwaga do całej strony'}</h4>
      ${el ? `<div class="el">${esc(selector(el))}</div>` : ''}
      <div class="types">${['Błąd', 'Nie podoba mi się', 'Pomysł'].map(t => `<button class="${t === type ? 'sel' : ''}">${t}</button>`).join('')}</div>
      <textarea id="dvTxt" placeholder="Opisz, co poprawić…"></textarea>
      <div class="row2"><button id="dvC">Anuluj</button><button class="go" id="dvS">Wyślij</button></div>`;
    Object.assign(pop.style, { display: 'block', left: Math.max(8, x) + 'px', top: Math.max(8, y) + 'px' });
    pop.querySelectorAll('.types button').forEach(b => b.onclick = () => { type = b.textContent; pop.querySelectorAll('.types button').forEach(x => x.classList.toggle('sel', x === b)); });
    pop.querySelector('#dvC').onclick = () => { pop.style.display = 'none'; box.style.display = on ? box.style.display : 'none'; };
    pop.querySelector('#dvS').onclick = send;
    setTimeout(() => pop.querySelector('#dvTxt').focus(), 50);
  }

  async function shot(rect) {
    if (!window.html2canvas) return null;
    try {
      pop.style.visibility = 'hidden'; pill.style.visibility = 'hidden'; list.style.visibility = 'hidden';
      const scale = Math.min(1, 1280 / innerWidth);
      const c = await Promise.race([
        html2canvas(document.body, { useCORS: true, logging: false, scale, x: scrollX, y: scrollY, width: innerWidth, height: innerHeight, windowWidth: innerWidth, windowHeight: innerHeight }),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 7000))]);
      if (rect) { const g = c.getContext('2d'); g.strokeStyle = '#e8364f'; g.lineWidth = 4; g.strokeRect(rect.left * scale - 3, rect.top * scale - 3, rect.width * scale + 6, rect.height * scale + 6); }
      return c.toDataURL('image/jpeg', 0.75);
    } catch (e) { console.warn('zrzut', e); return null; }
    finally { pop.style.visibility = ''; pill.style.visibility = ''; list.style.visibility = ''; }
  }

  async function send() {
    const text = pop.querySelector('#dvTxt').value.trim();
    if (!text) { pop.querySelector('#dvTxt').focus(); return; }
    const btn = pop.querySelector('#dvS'); btn.textContent = 'Wysyłam…'; btn.disabled = true;
    const r = target && target.getBoundingClientRect();
    box.style.display = 'none';
    const img = await shot(r);
    const payload = {
      type, text, route: location.hash || '#/', page: (document.querySelector('h1') || {}).textContent || '',
      firm: st.me || '', selector: target ? selector(target) : '', elText: target ? (target.innerText || target.value || '').slice(0, 300) : '',
      rect: r ? { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } : null,
      viewport: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio }, ua: navigator.userAgent.slice(0, 160), shot: img
    };
    try {
      const res = await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      if (!res.ok) throw new Error(res.status);
      pop.style.display = 'none'; toast('Wysłano', type + ': ' + text.slice(0, 80)); poll();
    } catch (e) {
      btn.textContent = 'Wyślij'; btn.disabled = false;
      toast('Nie udało się wysłać', 'Serwer deweloperski (devserver.py) nie odpowiada.');
    }
  }

  const statusTag = s => s === 'naprawione' ? '<b style="background:#e7f3ec;color:#1f6b4a">naprawione</b>' : s === 'w trakcie' ? '<b style="background:#fdf3e1;color:#a86d14">w trakcie</b>' : s === 'odrzucone' ? '<b style="background:#eef1ef;color:#4b5a54">wyjaśnione</b>' : '<b style="background:#fcebf0;color:#b3264a">nowe</b>';
  function drawList() {
    list.innerHTML = '<div style="font-weight:700;padding:4px 10px 8px">Zgłoszenia</div>' + (items.length ? items.slice().reverse().map(i => `<div class="it">${statusTag(i.status)}<span style="color:#87958f">${esc(i.ts.slice(11, 16))} · ${esc(i.type)} · ${esc(i.route)}</span><div style="margin-top:3px">${esc(i.text)}</div>${i.reply ? `<div class="reply">Odpowiedź: ${esc(i.reply)}</div>` : ''}</div>`).join('') : '<div class="it" style="color:#87958f">Brak zgłoszeń.</div>');
  }
  async function poll() {
    try {
      const r = await fetch('/api/feedback', { cache: 'no-store' }); if (!r.ok) return;
      items = await r.json();
      items.forEach(i => {
        if (known[i.id] && known[i.id] !== i.status && i.status === 'naprawione') {
          toast('Poprawione', i.text.slice(0, 70) + (i.reply ? ' · ' + i.reply.slice(0, 60) : '') + ' · Dotknij, aby odświeżyć.', null);
          const t = document.querySelector('#toasts .toast:last-child'); if (t) t.onclick = () => location.reload();
        }
        known[i.id] = i.status;
      });
      drawPill(); if (list.style.display === 'block') drawList();
    } catch (e) {}
  }
  function start() { if (!polling) { poll(); polling = setInterval(poll, 5000); } }
  window.devEnable = v => { device.dev = v; saveDev(); if (!v) setOn(false); drawPill(); if (v) start(); };
  drawPill();
  if (device.dev) start();
})();
