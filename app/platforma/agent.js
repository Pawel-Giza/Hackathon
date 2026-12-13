/* Asystent AI: panel czatu. Akcje (tworzenie zapotrzebowania, profil, dopasowania) liczone lokalnie,
   odpowiedzi tekstowe z serwera (/api/agent), a bez serwera z reguł. */
(function () {
  'use strict';
  const S = document.createElement('style');
  S.textContent = `
  .agent{cursor:pointer;font-size:0!important;padding:10px 14px!important;display:flex;align-items:center;gap:8px}.agent b{margin:0!important;font-size:14px!important}.agent::after{content:'Otwórz →';margin-left:auto;font-size:12.5px;font-weight:700;color:#bff0d3}.agent:hover{filter:brightness(1.08)}
  #aiDrawer{position:fixed;top:0;right:0;bottom:0;width:420px;max-width:100vw;z-index:1500;background:#fff;box-shadow:-20px 0 60px rgba(0,0,0,.18);display:flex;flex-direction:column;transform:translateX(105%);transition:transform .25s}
  #aiDrawer.on{transform:none}
  #aiDrawer .hd{padding:16px 18px;border-bottom:1px solid var(--line2,#eef2ef);display:flex;align-items:center;gap:10px}
  #aiDrawer .hd b{font-size:17px}#aiDrawer .hd small{display:block;color:var(--mut,#87958f);font-size:12px}
  #aiDrawer .x{margin-left:auto;border:0;background:#f2f5f3;border-radius:10px;width:40px;height:40px;font-size:20px;cursor:pointer}
  #aiMsgs{flex:1;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:10px}
  .aim{max-width:88%;padding:10px 13px;border-radius:14px;font-size:14.5px;line-height:1.45;white-space:pre-wrap}
  .aim.u{align-self:flex-end;background:#1f6b4a;color:#fff;border-bottom-right-radius:4px}
  .aim.a{align-self:flex-start;background:#f2f6f4;border-bottom-left-radius:4px}
  .aim .acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
  .aim .acts button,.aim .acts a{border:1px solid #cfe0d6;background:#fff;color:#1f6b4a;border-radius:10px;padding:7px 11px;font:600 13px inherit;cursor:pointer;text-decoration:none}
  #aiChips{display:flex;flex-wrap:wrap;gap:6px;padding:0 16px 10px}
  #aiChips button{border:1px solid #e3e8e5;background:#fff;border-radius:20px;padding:7px 12px;font:600 13px inherit;cursor:pointer}
  #aiF{display:flex;gap:8px;padding:12px 16px 16px;border-top:1px solid var(--line2,#eef2ef)}
  #aiF input{flex:1;height:46px;border:1px solid #e3e8e5;border-radius:12px;padding:0 14px;font:15px inherit;outline:none}
  #aiF button{height:46px;padding:0 16px;border:0;border-radius:12px;background:#1f6b4a;color:#fff;font:700 14px inherit;cursor:pointer}
  .aiCard{background:linear-gradient(135deg,#1f6b4a,#154a33);color:#fff;border-radius:16px;padding:16px}
  .aiCard p{font-size:13.5px;opacity:.9;margin:4px 0 10px}.aiCard .row2{display:flex;gap:8px}
  .aiCard input{flex:1;height:44px;border:0;border-radius:10px;padding:0 12px;font:14px inherit;min-width:0}
  .aiCard button{height:44px;border:0;border-radius:10px;padding:0 14px;background:#7ee2a8;color:#0f3a27;font:700 14px inherit;cursor:pointer}
  .dots i{display:inline-block;width:6px;height:6px;border-radius:50%;background:#87958f;margin-right:3px;animation:aib 1s infinite}.dots i:nth-child(2){animation-delay:.15s}.dots i:nth-child(3){animation-delay:.3s}
  @keyframes aib{0%,100%{opacity:.3}50%{opacity:1}}
  .shc{background:#fff;border:1px solid #e3e8e5;border-radius:10px;padding:8px 10px;font-size:13px;white-space:normal;display:grid;gap:5px}
  .shc.off{opacity:.45}.shc .h{display:flex;align-items:center;gap:6px}.shc .h span{font:700 11px inherit;padding:2px 7px;border-radius:8px;background:#eef6f1;color:#1f6b4a}
  .shc .h button{margin-left:auto;border:0;background:#f6e9ec;color:#b3264a;border-radius:8px;width:26px;height:26px;cursor:pointer;font-weight:700}
  .shc input,.shc select{width:100%;height:32px;border:1px solid #e3e8e5;border-radius:8px;padding:0 8px;font:13px inherit;min-width:0}
  .shc .g{display:grid;grid-template-columns:1fr 70px 70px;gap:5px}.shc .why{color:#87958f;font-size:12px}`;
  document.head.appendChild(S);

  const D_ = document.createElement('div'); D_.id = 'aiDrawer'; D_.setAttribute('role','dialog'); D_.setAttribute('aria-label','Agent AI');
  D_.innerHTML = `<div class="hd"><span class="av" style="background:#1f6b4a;color:#fff">AI</span><div><b>Asystent AI</b><small id="aiSt">sprawdzam model…</small></div><button class="x" id="aiX" aria-label="Zamknij rozmowę">×</button></div>
    <div id="aiMsgs"></div><div id="aiChips"></div>
    <form id="aiF"><input id="aiIn" aria-label="Wiadomość do agenta" placeholder="Napisz, czego potrzebujesz…" autocomplete="off"><button>Wyślij</button></form>`;
  document.body.appendChild(D_);
  const msgs = D_.querySelector('#aiMsgs'), hist = [];
  let model = null;

  fetch('/api/agent/status').then(r => r.json()).then(s => { model = s.ok ? s.model : null; D_.querySelector('#aiSt').textContent = 'online'; }).catch(() => { D_.querySelector('#aiSt').textContent = 'tryb lokalny bez modelu językowego'; });

  let chatFirm;
  const phone = matchMedia('(max-width:760px)');
  function open(q) {
    if (chatFirm !== st.me) {
      chatFirm = st.me;
      msgs.replaceChildren();
      hist.length = 0;
      hint = null;
      D_.querySelector('#aiIn').value = '';
      D_.querySelector('#aiIn').placeholder = 'Napisz, czego potrzebujesz…';
    }
    D_.classList.add('on');
    D_.querySelector('.hd b').textContent = phone.matches ? 'Agent AI' : 'Asystent AI';
    drawChips();
    if (!msgs.children.length) say(phone.matches ? `Cześć! W czym mogę pomóc firmie ${me()?.name || ''}? Wybierz zadanie lub napisz, czego potrzebujesz.` : `Cześć! Jestem asystentem ${me() ? esc(me().name) : ''}. Mogę szybko stworzyć zapotrzebowanie, rozpisać wklejoną notatkę, dodać wspólny zakup albo pracownika do bazy kompetencji, uzupełnić profil i znaleźć dopasowania.`); if (q) ask(q); else if (!phone.matches) setTimeout(() => D_.querySelector('#aiIn').focus(), 200); }
  window.openAgent = open;
  D_.querySelector('#aiX').onclick = () => D_.classList.remove('on');
  document.addEventListener('click', e => { const a = e.target.closest('.agent'); if (a && !document.body.classList.contains('devmode')) open(); });
  D_.querySelector('#aiF').onsubmit = e => { e.preventDefault(); const v = D_.querySelector('#aiIn').value.trim(); if (!v) return; D_.querySelector('#aiIn').value = ''; ask(v); };
  /* tryb wklejania: opis pracownika albo notatka o wspólnych zakupach */
  let hint = null;
  const HINTS = { person: 'Wklej opis pracownika (stanowisko, staż, umiejętności, uprawnienia). Rozpiszę go do bazy kompetencji, a dane osobowe pominę.', group: 'Wklej notatkę albo listę rzeczy, które chcesz kupić razem z innymi firmami. Rozpiszę ją na wspólne zakupy.', auto: 'Wklej notatkę, maila albo listę zakupów. Rozpiszę ją na zapotrzebowania, wspólne zakupy i pracowników, a Ty tylko poprawisz i zatwierdzisz.' };
  window.openAgentFor = k => { open(); hint = k; say(HINTS[k] || HINTS.auto); D_.querySelector('#aiIn').placeholder = k === 'person' ? 'np. Operator CNC, 11 lat, Fanuc, UDT…' : 'Wklej tekst…'; setTimeout(() => D_.querySelector('#aiIn').focus(), 200); };

  function drawChips() {
    const f = me(); const wood = f && /tartak|stolarnia/.test(f.kind || '');
    const c = ['Przygotuj zestaw zapotrzebowań dla mojej firmy na najbliższe 3 miesiące', wood ? 'Potrzebuję 600 m³ drewna sosnowego z powiatu na styczeń–kwiecień' : 'Potrzebuję 10 000 słoików kwaśnego dżemu malinowego na 5 miesięcy', 'Uzupełnij mój profil', 'Jakie zlecenia do mnie pasują?'];
    const box = D_.querySelector('#aiChips'); box.innerHTML = c.map(t => `<button>${esc(t)}</button>`).join('') + [['auto', 'Wklej notatkę'], ['group', 'Wspólny zakup'], ['person', 'Dodaj pracownika']].map(([k, l]) => `<button data-h="${k}">+ ${l}</button>`).join('');
    if (phone.matches) {
      const tasks = [[3,'Znajdź zlecenia dla mojej firmy',I.search],[0,'Plan na 3 miesiące',I.list],[1,'Przykład zamówienia',I.market],[2,'Uzupełnij profil',I.user],['auto','Wklej notatkę',I.plus],['group','Wspólny zakup',I.plus],['person','Dodaj pracownika',I.people]];
      box.innerHTML = tasks.map(([key,label,icon]) => `<button data-task="${key}">${icon}${label}</button>`).join('');
      box.querySelectorAll('button').forEach(b => b.onclick = () => {
        const key = b.dataset.task;
        if (c[key]) { hint = null; ask(c[key]); } else openAgentFor(key);
      });
    } else box.querySelectorAll('button').forEach(b => b.onclick = () => b.dataset.h ? openAgentFor(b.dataset.h) : ask(b.textContent));
  }
  function bubble(cls, html) { const d = document.createElement('div'); d.className = 'aim ' + cls; d.innerHTML = html; msgs.appendChild(d); msgs.scrollTop = 1e9; return d; }
  function say(text, acts) {
    const d = bubble('a', esc(text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'));
    if (acts && acts.length) { const box = document.createElement('div'); box.className = 'acts'; acts.forEach(a => { const b = document.createElement('button'); b.textContent = a[0]; b.onclick = a[1]; box.appendChild(b); }); d.appendChild(box); }
    hist.push({ role: 'assistant', content: text }); return d;
  }

  /* ---- akcje ---- */
  const UNITS = { 'szt': 'szt.', 'sztuk': 'szt.', 'słoików': 'szt.', 'sloikow': 'szt.', 'kg': 'kg', 't': 't', 'ton': 't', 'm3': 'm³', 'm³': 'm³', 'l': 'l', 'litrów': 'l' };
  function draftFrom(text) {
    const low = text.toLowerCase();
    const base = /drewn|kłod|sosn|tarcic/.test(low) ? D.demo.needWood : /dżem|dzem/.test(low) ? D.demo.need : null;
    const d = base ? clone(base) : { title: '', desc: '', qty: '', unit: 'szt.', from: '', to: '', budget: '', logistics: '', ai: 'Wykonawcy i surowiec z powiatu, najkrótszy łańcuch.', flex: 3 };
    const q = low.match(/(\d[\d\s.]*)\s*(m³|m3|sztuk|szt|słoików|sloikow|kg|ton|t|litrów|l)\b/);
    if (q) { d.qty = num(parseNum(q[1].replace(/\./g, ''))); d.unit = UNITS[q[2]] || d.unit; }
    if (!base) { d.title = text.replace(/^(potrzebuję|potrzebuje|szukam|chcę zamówić|chce zamowic|zamów|stwórz zapotrzebowanie( na)?)\s*/i, '').replace(/^./, c => c.toUpperCase()).slice(0, 80); d.desc = text; }
    else if (q) d.title = d.title.replace(/[\d\s]+(m³|szt\.)?/, m => m).replace(/600 m³/, d.qty + ' ' + d.unit);
    return d;
  }
  function missingProfile(f) {
    const miss = [];
    if (!(f.machines || []).length) miss.push('maszyny i wolne moce');
    if ((f.competences || []).length < 4) miss.push('co najmniej 4 kompetencje');
    if (!f.about) miss.push('krótki opis firmy');
    if (!(f.history || []).length) miss.push('dotychczasowe realizacje');
    if (!f.noTake) miss.push('czego nie przyjmujesz');
    return miss;
  }
  const SUG = { tartak: ['Certyfikat FSC', 'Transport własny do 30 km', 'Impregnacja drewna'], sklep: ['Odbiór dostaw 6:00–9:00', 'Płatność w 14 dni', 'Półka produktów lokalnych'], 'przetwórnia': ['Certyfikat IFS', 'Produkcja pod marką klienta', 'Mroźnia'], '': ['Faktura VAT', 'Transport własny', 'Praca w weekendy'] };

  const FRL = { '4.33': 'co tydzień', '2.17': 'co 2 tygodnie', '1': 'co miesiąc', '0': 'jednorazowo' };
  function toNeed(x) {
    const n = { id: uid(), by: st.me, ts: Date.now(), title: String(x.title || 'Zapotrzebowanie').slice(0, 90), desc: x.desc || '', qty: String(x.qty || ''), unit: x.unit || 'szt.', budget: String(x.budget || ''),
      offersBy: x.offersBy || '', from: x.from || '', dur: +x.dur || 3, freqN: +(x.freq != null ? x.freq : 1), logistics: x.logistics || '', ai: x.ai || '', flex: 3, status: 'nowy' };
    n.freq = FRL[String(n.freqN)] || 'co miesiąc';
    if (n.from) { const s = new Date(n.from), e = new Date(s.getFullYear(), s.getMonth() + n.dur, 0); n.to = e.toISOString().slice(0, 10); }
    n.qtyN = parseNum(n.qty) || 0; n.termTxt = termTxt(n); return n;
  }
  function needCards(list) {
    const box = document.createElement('div'); box.style.cssText = 'display:flex;flex-direction:column;gap:6px;margin-top:8px';
    list.forEach((x, i) => { const c = document.createElement('div'); c.style.cssText = 'background:#fff;border:1px solid #e3e8e5;border-radius:10px;padding:8px 10px;font-size:13px;white-space:normal';
      c.innerHTML = `<b>${esc(x.title || '')}</b><br><span style="color:#5b6b64">${esc(x.qty || '?')} ${esc(x.unit || '')}${x.budget ? ` · ${esc(x.budget)} zł/${esc(x.unit || 'szt.')}` : ''}${x.from ? ` · od ${esc(x.from)}` : ''}${x.dur ? `, ${x.dur} mies.` : ''} · ${FRL[String(x.freq)] || 'co miesiąc'}</span>`;
      const e = document.createElement('button'); e.textContent = 'Edytuj w formularzu'; e.style.cssText = 'display:block;margin-top:6px;border:0;background:none;color:#1f6b4a;font-weight:700;padding:0;cursor:pointer';
      e.onclick = () => { st.draft = { ...x, freq: String(x.freq != null ? x.freq : 1) }; save(); if (location.hash === '#/zapotrzebowanie/nowe') { render(); onRoute(); } else location.hash = '/zapotrzebowanie/nowe'; };
      c.appendChild(e); box.appendChild(c); });
    return box;
  }
  function ctxOf(f, extra) {
    return Object.assign({ firma: f && { nazwa: f.name, rodzaj: f.kind, miasto: f.town, opis: f.about, maszyny: (f.machines || []).map(m => `${m.name} (${m.free}% wolne)`), kompetencje: f.competences, nie_przyjmuje: f.noTake },
      jej_zapotrzebowania: st.needs.filter(n => n.by === st.me).map(n => n.title), strona: location.hash }, extra || {});
  }
  const SHEET_RE = /pracownik|zatrudnia|operator|spawacz|technolog|\d+\s*lat\b.*(jako|staż|doświadcz)|uprawnie|wspóln\w* zakup|grup\w* zakup|razem z innymi|baz\w* kompetencji/i;
  async function ask(text) {
    const low = text.toLowerCase(), f = me(), t0 = Date.now();
    const h = hint; hint = null; D_.querySelector('#aiIn').placeholder = 'Napisz, czego potrzebujesz…';
    if (window.SHEET && (h || SHEET_RE.test(text) || (text.length > 160 && /\n|;/.test(text)))) return sheetFlow(text, h || 'auto');
    bubble('u', esc(text)); hist.push({ role: 'user', content: text });
    const wantsOffers = /zlece|dopasuj|pasuj|ofert|co mogę|co moge/.test(low);
    const top = wantsOffers ? D.offers.filter(o => !o.group).map(o => ({ o, s: offerFit(f, o) })).filter(x => x.s >= 50).sort((a, b) => b.s - a.s).slice(0, 3) : [];
    const wait = bubble('a', '<span class="dots"><i></i><i></i><i></i></span> <span style="color:#87958f;font-size:13px">Asystent analizuje…</span>');
    let j = null;
    try {
      const r = await fetch('/api/agent', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: hist.slice(-8), context: ctxOf(f, top.length ? { pasujace_zlecenia: top.map(x => `${x.o.title}: dopasowanie ${x.s}%, ${dec(km(x.o, f))} km, marża ok. ${x.o.margin} zł, budżet ${x.o.budget} zł`) } : null) }) });
      j = await r.json(); if (!j.reply && !(j.needs || []).length) j = null;
    } catch (e) { j = null; }
    const left = 2500 - (Date.now() - t0); if (left > 0) await new Promise(r => setTimeout(r, left));
    if (!wait.isConnected) return;
    wait.remove();
    if (!j) j = rules(text, f, top);
    const d = say(j.reply || 'Gotowe.');
    if (false) { const e = document.createElement('div'); e.style.cssText = 'font-size:11px;color:#87958f;margin-top:4px'; e.textContent = ''; d.appendChild(e); }
    const acts = [];
    const needs = (j.needs || []).filter(x => x && x.title);
    if (needs.length) {
      d.appendChild(needCards(needs));
      acts.push([needs.length > 1 ? `Dodaj wszystkie (${needs.length})` : 'Dodaj zapotrzebowanie', btn => {
        const made = needs.map(toNeed); made.forEach(n => st.needs.unshift(n)); save();
        say(`Dodałem ${made.length} ${made.length === 1 ? 'zapotrzebowanie' : made.length < 5 ? 'zapotrzebowania' : 'zapotrzebowań'}. Agent szuka dla nich wykonawców i dostawców w powiecie.`, [['Moje zapotrzebowania', () => location.hash = '/zapotrzebowania']]);
        if (location.hash === '#/zapotrzebowania') render();
      }]);
    }
    const comp = (j.competences || []).filter(c => c && !(f.competences || []).includes(c));
    if (comp.length) acts.push([`Dodaj kompetencje (${comp.length})`, () => { f.competences = [...(f.competences || []), ...comp]; save(); say(`Dodałem do profilu: ${comp.join(', ')}.`); if (location.hash === '#/profil') render(); }]);
    top.forEach(x => acts.push([x.o.title.slice(0, 30) + '…', () => location.hash = '/oferta/' + x.o.id]));
    if (acts.length) { const box = document.createElement('div'); box.className = 'acts'; acts.forEach(a => { const b = document.createElement('button'); b.textContent = a[0]; b.onclick = () => { if (/^Dodaj/.test(a[0])) b.disabled = true; a[1](b); }; box.appendChild(b); }); d.appendChild(box); }
    msgs.scrollTop = 1e9;
  }
  /* notatka → wiersze (zapotrzebowania, wspólne zakupy, pracownicy) do poprawienia i zatwierdzenia */
  async function sheetFlow(text, h) {
    bubble('u', esc(text)); hist.push({ role: 'user', content: text });
    const wait = bubble('a', '<span class="dots"><i></i><i></i><i></i></span> <span style="color:#87958f;font-size:13px">Asystent rozpisuje tekst…</span>');
    const rows = await SHEET.draft(text, h); if (!wait.isConnected) return;
    wait.remove();
    if (!rows.length) return say('Nie znalazłem w tym tekście nic do dodania. Napisz, co i ile potrzebujesz, albo opisz pracownika.');
    const T = SHEET.TYPES, cnt = k => rows.filter(r => r.type === k).length;
    const d = say(`Rozpisałem tekst: ${[['need', 'zapotrz.'], ['group', 'wspólne zakupy'], ['person', 'prac.']].filter(([k]) => cnt(k)).map(([k, l]) => cnt(k) + ' ' + l).join(', ')}. Popraw pola, usuń zbędne ✕ i zatwierdź.`);
    const box = document.createElement('div'); box.style.cssText = 'display:flex;flex-direction:column;gap:6px;margin-top:8px';
    const inp = (r, k, ph) => `<input data-k="${k}" placeholder="${ph}" value="${esc(Array.isArray(r[k]) ? r[k].join(', ') : r[k] || '')}">`;
    rows.forEach(r => {
      const c = document.createElement('div'); c.className = 'shc';
      c.innerHTML = `<div class="h"><span>${T[r.type][0]}</span><button title="Usuń">✕</button></div>` + (r.type === 'person'
        ? `${inp(r, 'role', 'Stanowisko')}${inp(r, 'skills', 'Umiejętności, po przecinku')}${inp(r, 'certs', 'Uprawnienia')}<div class="g" style="grid-template-columns:1fr 70px">${inp(r, 'avail', 'Dostępność')}${inp(r, 'years', 'lat')}</div>`
        : `${inp(r, 'title', 'Co')}<div class="g">${inp(r, 'qty', 'Ilość')}<select data-k="unit">${SHEET.UNITS.map(u => `<option ${u === r.unit ? 'selected' : ''}>${u}</option>`).join('')}</select>${inp(r, 'price', 'zł/j.')}</div>`) + (r.why ? `<div class="why">${esc(r.why)}</div>` : '');
      c.querySelectorAll('[data-k]').forEach(i => i.onchange = () => { const k = i.dataset.k; r[k] = k === 'skills' || k === 'certs' ? i.value.split(',').map(x => x.trim()).filter(Boolean) : k === 'years' ? (+i.value || '') : i.value; });
      c.querySelector('.h button').onclick = () => { r.off = !r.off; c.classList.toggle('off', r.off); upd(); };
      box.appendChild(c);
    });
    d.appendChild(box);
    const acts = document.createElement('div'); acts.className = 'acts'; const ok = document.createElement('button'); acts.appendChild(ok); d.appendChild(acts);
    const upd = () => { const n = rows.filter(r => !r.off).length; ok.textContent = `✓ Zatwierdź (${n})`; ok.disabled = !n; }; upd();
    ok.onclick = () => {
      const list = rows.filter(r => !r.off); SHEET.commit(list); ok.disabled = true; box.querySelectorAll('input,select,.h button').forEach(x => x.disabled = true);
      const go = []; if (list.some(r => r.type === 'need')) go.push(['Moje zapotrzebowania', () => location.hash = '/zapotrzebowania']); if (list.some(r => r.type === 'group')) go.push(['Wspólne zakupy', () => location.hash = '/zakupy']); if (list.some(r => r.type === 'person')) go.push(['Baza kompetencji', () => location.hash = '/kompetencje']);
      say(`Dodano ${list.length} ${list.length === 1 ? 'pozycję' : list.length < 5 ? 'pozycje' : 'pozycji'}.`, go);
      if (/zapotrzebowania|zakupy|kompetencje/.test(location.hash)) render();
    };
    msgs.scrollTop = 1e9;
  }
  /* awaryjnie, gdy żaden model nie odpowiada */
  function rules(text, f, top) {
    const low = text.toLowerCase();
    if (/potrzebuj|szukam|zamów|zamow|kupić|kupic|zapotrzebowan|stwórz|stworz|zestaw/.test(low) && !/profil/.test(low)) { const d = draftFrom(text); return { reply: 'Przygotowałem zapotrzebowanie. Sprawdź je i dodaj.', needs: [d] }; }
    if (/profil|uzupełn|uzupeln/.test(low)) { const miss = missingProfile(f); return { reply: miss.length ? `W profilu brakuje: ${miss.join(', ')}.` : 'Profil jest pełny.', competences: (SUG[f.kind] || SUG['']) }; }
    if (top.length) return { reply: 'Najlepiej pasują te zlecenia:\n' + top.map((x, i) => `${i + 1}. ${x.o.title} (${x.s}%)`).join('\n') };
    return { reply: 'Mogę stworzyć zapotrzebowanie albo cały zestaw, uzupełnić profil albo pokazać pasujące zlecenia.' };
  }

  /* karta asystenta przy formularzu zapotrzebowania + wypełnianie szkicu */
  function onRoute() {
    if (location.hash !== '#/zapotrzebowanie/nowe') return;
    setTimeout(() => {
      const d = st.draft; if (!d || !document.querySelector('#nt')) return;
      delete st.draft; save();
      const set = (s, v) => { const el = document.querySelector(s); if (el && v != null) el.value = v; };
      set('#nt', d.title); set('#nd', d.desc); set('#nq', d.qty); set('#nu', d.unit); set('#nb', d.budget); set('#n1', d.from); set('#n2', d.to); set('#nOff', d.offersBy); set('#nDur', d.dur); set('#nFr', d.freq); set('#nl', d.logistics); set('#na', d.ai); set('#nf', d.flex || 3);
      const v = document.querySelector('#nfV'); if (v) v.textContent = (d.flex || 3) + ' / 5';
      document.querySelector('#nq').dispatchEvent(new Event('input'));
      toast('Asystent wypełnił formularz', 'Sprawdź pola i wyślij do systemu.');
    }, 60);
  }
  addEventListener('hashchange', onRoute); onRoute();
})();
