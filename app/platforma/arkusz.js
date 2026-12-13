/* Arkusz roboczy AI: wklejasz luźny tekst (notatka, mail, lista zakupów, opis pracownika),
   lokalny model rozpisuje go na wiersze, a Ty tylko poprawiasz, zatwierdzasz albo usuwasz.
   Typy wierszy: need = zapotrzebowanie, group = wspólny zakup, person = baza kompetencji.
   Serwer: /api/sheet. Bez serwera: reguły poniżej. */
(function () {
  'use strict';
  const TYPES = { need: ['Zapotrzebowanie', 'r'], group: ['Wspólny zakup', 'b'], person: ['Pracownik', 'a'] };
  const UNITS = ['szt.', 'kg', 't', 'l', 'm³', 'm²', 'MWh', 'os.', 'h'];
  const FREQ = { '4.33': 'co tydzień', '2.17': 'co 2 tygodnie', '1': 'co miesiąc', '0': 'jednorazowo' };
  const EXAMPLES = [
    ['Notatka z zebrania', 'Na luty: 3 tony cukru, 20 000 słoików 280 ml z zakrętkami, etykiety 25 tys. szt.\nCo tydzień potrzebujemy transportu chłodniczego do Lublina.\nPrąd: zużywamy ok. 180 MWh rocznie, umowa kończy się w marcu, chętnie wejdziemy w grupę zakupową z innymi firmami.\nSzkolenie BHP i HACCP dla 12 osób, może razem z piekarnią.'],
    ['Opis pracownika', 'Marek Nowak, tel. 600 100 200. Pracuje u nas 11 lat jako operator CNC. Programuje Fanuc i Heidenhain, czyta rysunek techniczny, robi pomiary na maszynie współrzędnościowej. Ma uprawnienia UDT na wózki widłowe i SEP do 1 kV, prawo jazdy C. Od marca może brać zlecenia na pół etatu.'],
    ['Lista zakupów', 'palety EUR 200 szt. co miesiąc\nfolia stretch 40 rolek\nrękawice robocze 500 par razem z innymi zakładami\nolej napędowy 6 000 l na kwartał']
  ];

  /* ---------- stan ---------- */
  function ensure() {
    if (!st.sheet) st.sheet = { text: '', hint: 'auto', rows: [], engine: '' };
    if (!st.groups) st.groups = [
      { id: 'g1', title: 'Energia elektryczna 2027', qty: '2 400', unit: 'MWh', price: '620', members: ['KCPiI', '11 firm'], count: 12, saving: 14, due: '31.01.2027', by: 'KCPiI Kraśnik' },
      { id: 'g2', title: 'Palety EUR i folia stretch', qty: '3 000', unit: 'szt.', price: '52', members: ['WITABO', 'Tartak Drewpal'], count: 4, saving: 9, due: 'luty 2027', by: 'Tartak Drewpal' },
      { id: 'g3', title: 'Szkolenie BHP i pierwsza pomoc', qty: '40', unit: 'os.', price: '180', members: ['Piekarnia Pod Lipami'], count: 3, saving: 25, due: 'marzec 2027', by: 'Piekarnia Pod Lipami' }];
    if (!st.people) st.people = [
      { id: 'p1', firm: 'metaltech', firmName: 'Metal-Tech Kraśnik · Kraśnik', role: 'Spawacz TIG/MIG', years: 14, skills: ['Spawanie TIG', 'Spawanie MIG/MAG', 'Konstrukcje stalowe', 'Czytanie rysunku'], certs: ['Certyfikat spawalniczy EN ISO 9606-1'], avail: 'wolne soboty' },
      { id: 'p2', firm: 'witabo', role: 'Technolog żywności', years: 8, skills: ['HACCP', 'IFS Food', 'Receptury dżemów', 'Kontrola jakości'], certs: ['Audytor wewnętrzny IFS'], avail: 'konsultacje 4 h/tydz.' }];
  }

  /* ---------- reguły awaryjne (bez modelu) ---------- */
  const UNIT_RE = /(\d[\d\s.,]*)\s*(tys\.?\s*)?(m³|m3|m²|m2|sztuk|szt\.?|słoików|par|rolek|kg|ton[ya]?|t|litrów|l|mwh|osób|os\.?|h)(?=[\s,.;)]|$)/i;
  const UNIT_MAP = { m3: 'm³', 'm³': 'm³', m2: 'm²', 'm²': 'm²', kg: 'kg', t: 't', ton: 't', tony: 't', tona: 't', l: 'l', 'litrów': 'l', mwh: 'MWh', 'osób': 'os.', os: 'os.', 'os.': 'os.', h: 'h' };
  function scrub(s) { return String(s || '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '').replace(/(\+48\s*)?(\d[\s-]?){9}/g, '').replace(/\b(tel|e-?mail)\.?:?\s*/gi, '').replace(/\s{2,}/g, ' ').trim(); }
  function isoIn(m) { const d = new Date(); d.setMonth(d.getMonth() + m, 1); return d.toISOString().slice(0, 10); }
  const MON = ['stycz', 'lut', 'mar', 'kwie', 'maj', 'czerw', 'lip', 'sierp', 'wrze', 'październik', 'listopad', 'grud'];
  function guessFrom(low) { const i = MON.findIndex(m => low.includes(m)); if (i < 0) return ''; const d = new Date(), y = d.getFullYear() + (i < d.getMonth() ? 1 : 0); return `${y}-${String(i + 1).padStart(2, '0')}-01`; }
  function rules(text, hint) {
    const t = text.trim(); if (!t) return [];
    const personText = hint === 'person' || /(\d+\s*lat|pracownik|operator|spawacz|technolog|uprawnie|doświadcz|etat)/i.test(t) && t.split(/\n/).filter(Boolean).length <= 2;
    if (personText) return [personRow(t)];
    return t.split(/\n|;|(?<=\.)\s+(?=[A-ZĄĆĘŁŃÓŚŹŻ])/).map(s => s.trim().replace(/^[-•*\d.)\s]+/, '')).filter(s => s.length > 3).slice(0, 12).flatMap(s => {
      const low = s.toLowerCase();
      if (/\d+\s*lat|operator|spawacz|uprawnie/.test(low)) return [personRow(s)];
      const type = hint === 'group' || /wspóln|grup|razem|z innymi|energi|prąd|paliw|olej napęd|ubezpiecz|szkoleni/.test(low) ? 'group' : 'need';
      const parts = s.split(/,(?![^(]*\))/).map(x => x.trim()).filter(x => UNIT_RE.test(x));
      return (parts.length > 1 ? parts : [s]).map(p => {
        const q = p.match(UNIT_RE); let qty = '', unit = 'szt.';
        if (q) { let n = parseNum(q[1].replace(/\s/g, '')); if (q[2]) n *= 1000; qty = num(n); unit = UNIT_MAP[q[3].toLowerCase()] || 'szt.'; }
        const title = p.replace(/^(na \w+:|potrzebujemy|potrzebuję|kupujemy|zamawiamy)\s*/i, '').replace(/^prąd:/i, 'Energia elektryczna').replace(UNIT_RE, (m, n, k, u) => /słoik/i.test(u) ? ' ' + u + ' ' : ' ').replace(/\b(zużywamy|ok\.|około|rocznie|potrzebujemy)\s*/gi, '').replace(/\s+(co (tydzień|miesiąc)|na kwartał|razem z .*|chętnie .*)$/i, '').replace(/[\s,.;:]+$/, '').replace(/\s{2,}/g, ' ').trim().replace(/^./, c => c.toUpperCase()).slice(0, 70) || p.slice(0, 70);
        return { type, title, qty, unit, price: '', from: guessFrom(low), dur: /kwarta/.test(low) ? 3 : /roczn|rok/.test(low) ? 12 : 1, freq: /co tydzie|tygodniow/.test(low) ? '4.33' : /co miesi|miesięczn/.test(low) ? '1' : '0', why: 'Z tekstu: „' + p.slice(0, 60) + '”' };
      });
    });
  }
  function personRow(t) {
    const low = t.toLowerCase(), y = low.match(/(\d+)\s*lat/);
    const role = (t.match(/jako ([^.,]+)/i) || t.match(/(operator[^.,]*|spawacz[^.,]*|technolog[^.,]*|elektryk[^.,]*|mechanik[^.,]*)/i) || [, 'Specjalista'])[1].trim();
    const certs = []; if (/udt/i.test(t)) certs.push('UDT wózki widłowe'); if (/sep/i.test(t)) certs.push('SEP do 1 kV'); const pj = t.match(/prawo jazdy (kat\.\s*)?([A-Z+]+)/); if (pj) certs.push('Prawo jazdy kat. ' + pj[2]);
    const skills = [...t.matchAll(/(programuje [^,.]+|czyta [^,.]+|robi [^,.]+|obsługuje [^,.]+|spawa [^,.]+|zna [^,.]+)/gi)].map(m => m[1].replace(/^./, c => c.toUpperCase())).slice(0, 8);
    const av = t.match(/(od \w+ [^.]*(etat|zlecen)[^.]*)/i);
    return { type: 'person', role: role.replace(/^./, c => c.toUpperCase()), years: y ? +y[1] : '', skills, certs, avail: av ? av[1] : '', why: 'Dane osobowe pominięte: baza jest anonimowa.' };
  }

  /* ---------- normalizacja wierszy z modelu ---------- */
  function norm(r) {
    const type = TYPES[r.type] ? r.type : (r.role || (r.skills || []).length ? 'person' : 'need');
    const o = { id: uid(), type, status: 'draft', why: scrub(r.why || '') };
    if (type === 'person') Object.assign(o, { role: scrub(r.role || r.title || 'Specjalista'), years: +r.years || '', skills: (r.skills || []).map(scrub).filter(Boolean).slice(0, 8), certs: (r.certs || []).map(scrub).filter(Boolean).slice(0, 6), avail: scrub(r.avail || '') });
    else Object.assign(o, { title: scrub(r.title || '').slice(0, 90), qty: String(r.qty || ''), unit: UNITS.includes(r.unit) ? r.unit : (UNIT_MAP[String(r.unit || '').toLowerCase()] || 'szt.'), price: String(r.price || r.budget || ''), from: /^\d{4}-\d\d-\d\d$/.test(r.from || '') ? r.from : '', dur: +r.dur || 1, freq: FREQ[String(r.freq)] ? String(r.freq) : '0' });
    return o;
  }

  /* ---------- widok: arkusz ---------- */
  const CSS = document.createElement('style');
  CSS.textContent = `
  .ws-in textarea{min-height:170px;font:15px/1.5 inherit;resize:vertical}
  .ws-seg{display:flex;flex-wrap:wrap;gap:6px}.ws-seg button{border:1px solid var(--line);background:#fff;border-radius:20px;padding:7px 13px;font:600 13px inherit;cursor:pointer}
  .ws-seg button.on{background:var(--green);border-color:var(--green);color:#fff}
  .ws-ex{display:flex;flex-wrap:wrap;gap:8px}.ws-ex button{border:0;background:none;color:var(--green);font:700 13px inherit;cursor:pointer;padding:0}
  .ws-row{display:grid;grid-template-columns:175px 1fr auto;gap:12px;align-items:start;padding:14px;border:1px solid var(--line);border-radius:12px;background:#fff;animation:wsIn .3s both}
  .ws-row.ok{border-color:#b9dcc7;background:#f3faf6}.ws-row.del{opacity:.45}
  .ws-row .fl{display:grid;grid-template-columns:2fr 90px 80px 100px 130px 120px;gap:8px}
  .ws-row .fl.p{grid-template-columns:1.4fr 70px 2fr 1.4fr 1.2fr}
  .ws-row .in,.ws-row .sel{height:38px;font-size:14px;padding:0 10px}
  .ws-row label{display:block;font-size:11px;font-weight:700;color:var(--mut);margin-bottom:3px;text-transform:uppercase;letter-spacing:.03em}
  .ws-row .why{grid-column:2/3;font-size:12.5px;color:var(--ink2);margin-top:-4px}
  .ws-act{display:flex;gap:6px}.ws-act button{width:40px;height:38px;border-radius:10px;border:1px solid var(--line);background:#fff;font-size:17px;cursor:pointer}
  .ws-act .y{background:var(--green);border-color:var(--green);color:#fff}.ws-act .n:hover{background:var(--rasp2);color:var(--rasp)}
  .ws-foot{display:flex;gap:10px;align-items:center;justify-content:flex-end;flex-wrap:wrap}
  .ws-wait{display:flex;align-items:center;gap:12px;padding:18px;color:var(--ink2)}
  @keyframes wsIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
  @media(max-width:1100px){.ws-row{grid-template-columns:1fr}.ws-row .fl,.ws-row .fl.p{grid-template-columns:1fr 1fr}.ws-row .why{grid-column:1}}
  .pp{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px}`;
  document.head.appendChild(CSS);

  let engineTxt = 'Asystent AI';
  fetch('/api/agent/status').then(r => r.json()).then(s => { engineTxt = 'Asystent AI'; const e = $('#wsEng'); if (e) e.textContent = engineTxt; }).catch(() => { engineTxt = 'bez serwera: reguły awaryjne'; });

  function sheetView(q) {
    ensure(); const S = st.sheet;
    if (q && q.get('typ') && TYPES[q.get('typ')]) S.hint = q.get('typ');
    $('#view').innerHTML = `
      <div class="page-h"><div class="grow"><h1>Arkusz roboczy AI</h1><p>Wklej notatkę, maila, listę zakupów albo opis pracownika. Asystent AI rozpisze to na wiersze, a Ty tylko poprawiasz, zatwierdzasz albo usuwasz.</p></div><span class="tag g" id="wsEng">${esc(engineTxt)}</span></div>
      <div class="stack" style="max-width:1180px">
        <div class="card stack ws-in" style="gap:12px">
          <div class="ws-seg" id="wsHint">${[['auto', 'Rozpoznaj sam'], ['need', 'Zapotrzebowania'], ['group', 'Wspólne zakupy'], ['person', 'Pracownik / kompetencje']].map(([k, l]) => `<button data-k="${k}" class="${S.hint === k ? 'on' : ''}">${l}</button>`).join('')}</div>
          <textarea class="in" id="wsText" placeholder="np. Na luty 3 t cukru i 20 000 słoików, co tydzień transport do Lublina, prąd razem z innymi firmami…">${esc(S.text)}</textarea>
          <div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:10px"><div class="ws-ex"><span class="xs mut">Przykłady:</span>${EXAMPLES.map((e, i) => `<button data-i="${i}">${e[0]}</button>`).join('')}</div>
            <button class="btn lg" id="wsGo">${I.spark}Utwórz arkusz</button></div>
        </div>
        <div id="wsRows" class="stack" style="gap:10px"></div>
      </div>`;
    $$('#wsHint button').forEach(b => b.onclick = () => { S.hint = b.dataset.k; save(); $$('#wsHint button').forEach(x => x.classList.toggle('on', x === b)); });
    $$('.ws-ex button').forEach(b => b.onclick = () => { const e = EXAMPLES[+b.dataset.i]; $('#wsText').value = e[1]; S.text = e[1]; if (b.dataset.i === '1') { S.hint = 'person'; $$('#wsHint button').forEach(x => x.classList.toggle('on', x.dataset.k === 'person')); } save(); });
    $('#wsText').oninput = e => { S.text = e.target.value; save(); };
    $('#wsGo').onclick = generate;
    drawRows();
    pen = () => { if (!$('#wsText').value) { $('#wsText').value = S.text = EXAMPLES[0][1]; save(); } else generate(); };
  }

  async function generate() {
    const S = st.sheet, text = $('#wsText').value.trim(); if (!text) return toast('Pusty tekst', 'Wklej notatkę albo wybierz przykład.');
    const btn = $('#wsGo'); btn.disabled = true;
    const box = $('#wsRows'); const t0 = Date.now();
    box.insertAdjacentHTML('afterbegin', `<div class="card ws-wait" id="wsWait"><span class="dots"><i></i><i></i><i></i></span><span>Model rozpisuje tekst na wiersze… <b id="wsSec">0 s</b></span></div>`);
    const tick = setInterval(() => { const e = $('#wsSec'); if (e) e.textContent = Math.round((Date.now() - t0) / 1000) + ' s'; }, 500);
    const f = me();
    let rows = null, engine = '';
    try {
      const r = await fetch('/api/sheet', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, hint: S.hint, context: { nazwa: f.name, rodzaj: f.kind, miasto: f.town, kompetencje: f.competences, maszyny: (f.machines || []).map(m => m.name) } }) });
      const j = await r.json(); if ((j.rows || []).length) { rows = j.rows; engine = j.sec ? `${String(j.sec).replace('.', ',')} s` : ''; }
    } catch (e) {}
    if (!rows) { rows = rules(text, S.hint); engine = ''; }
    clearInterval(tick); btn.disabled = false;
    const made = rows.map(norm);
    S.rows = [...made, ...S.rows.filter(r => r.status === 'draft')]; S.engine = engine; save();
    drawRows(made.length);
    toast('Arkusz gotowy', `${made.length} ${made.length === 1 ? 'wiersz' : made.length < 5 ? 'wiersze' : 'wierszy'} do sprawdzenia${engine ? ' · ' + engine : ''}`);
  }

  function field(r, k, label, attrs) { return `<div><label>${label}</label><input class="in" data-k="${k}" value="${esc(Array.isArray(r[k]) ? r[k].join(', ') : r[k])}" ${attrs || ''}></div>`; }
  function rowHtml(r, i) {
    const t = TYPES[r.type];
    const typeSel = `<div><label>Typ</label><select class="sel" data-k="type" style="width:100%">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${k === r.type ? 'selected' : ''}>${v[0]}</option>`).join('')}</select><div style="margin-top:6px"><span class="tag ${r.status === 'ok' ? '' : t[1]}">${r.status === 'ok' ? '✓ dodano' : r.status === 'del' ? 'usunięto' : 'szkic'}</span></div></div>`;
    const fl = r.type === 'person'
      ? `<div class="fl p">${field(r, 'role', 'Stanowisko')}${field(r, 'years', 'Lat', 'inputmode="numeric"')}${field(r, 'skills', 'Umiejętności (po przecinku)')}${field(r, 'certs', 'Uprawnienia')}${field(r, 'avail', 'Dostępność')}</div>`
      : `<div class="fl">${field(r, 'title', r.type === 'group' ? 'Co kupujemy razem' : 'Czego potrzebujesz')}${field(r, 'qty', 'Ilość', 'inputmode="decimal"')}<div><label>Jedn.</label><select class="sel" data-k="unit" style="width:100%">${UNITS.map(u => `<option ${u === r.unit ? 'selected' : ''}>${u}</option>`).join('')}</select></div>${field(r, 'price', 'Cena / jedn. zł', 'inputmode="decimal"')}<div><label>Od</label><input class="in" type="date" data-k="from" value="${esc(r.from)}"></div><div><label>Dostawy</label><select class="sel" data-k="freq" style="width:100%">${Object.entries(FREQ).map(([k, v]) => `<option value="${k}" ${k === r.freq ? 'selected' : ''}>${v}</option>`).join('')}</select></div></div>`;
    const act = r.status === 'draft' ? `<div class="ws-act"><button class="y" data-a="ok" title="Zatwierdź">✓</button><button class="n" data-a="del" title="Usuń">✕</button></div>` : r.status === 'del' ? `<div class="ws-act"><button data-a="undo" title="Przywróć">↺</button></div>` : `<div class="ws-act"></div>`;
    return `<div class="ws-row ${r.status === 'draft' ? '' : r.status}" data-id="${r.id}" style="animation-delay:${Math.min(i, 10) * 60}ms">${typeSel}<div>${fl}</div>${act}${r.why ? `<div class="why">${I.spark} ${esc(r.why)}</div>` : ''}</div>`;
  }
  function drawRows(fresh) {
    const S = st.sheet, box = $('#wsRows'); if (!box) return;
    const drafts = S.rows.filter(r => r.status === 'draft').length, ok = S.rows.filter(r => r.status === 'ok').length;
    if (!S.rows.length) { box.innerHTML = `<div class="card empty">Tu pojawi się arkusz. Każdy wiersz możesz poprawić, zatwierdzić ✓ albo usunąć ✕.</div>`; return; }
    box.innerHTML = `<div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><h2 style="margin:0">Arkusz: ${drafts} do sprawdzenia${ok ? `, ${ok} dodanych` : ''}</h2><span class="xs mut">${esc(S.engine || '')}</span></div>
      ${S.rows.map(rowHtml).join('')}
      <div class="ws-foot"><label class="toggle" style="margin-right:auto"><input type="checkbox" id="wsComp" ${S.toProfile !== false ? 'checked' : ''}>umiejętności pracowników dopisz też do kompetencji firmy</label>
        <button class="btn o" id="wsClear">Wyczyść arkusz</button><button class="btn" id="wsAll" ${drafts ? '' : 'disabled'}>✓ Zatwierdź wszystkie (${drafts})</button></div>`;
    $$('.ws-row', box).forEach(el => {
      const r = S.rows.find(x => x.id === el.dataset.id);
      $$('[data-k]', el).forEach(inp => inp.onchange = () => {
        const k = inp.dataset.k, v = inp.value;
        if (k === 'type') { const keep = r.type === 'person' ? { title: r.role } : { role: r.title }; Object.assign(r, norm({ ...r, ...keep, type: v }), { id: r.id, status: r.status }); save(); return drawRows(); }
        r[k] = k === 'skills' || k === 'certs' ? v.split(',').map(s => s.trim()).filter(Boolean) : k === 'years' ? (+v || '') : v; save();
      });
      $$('[data-a]', el).forEach(b => b.onclick = () => { const a = b.dataset.a; if (a === 'ok') commit([r]); else { r.status = a === 'del' ? 'del' : 'draft'; save(); drawRows(); } });
    });
    $('#wsComp').onchange = e => { S.toProfile = e.target.checked; save(); };
    $('#wsAll').onclick = () => commit(S.rows.filter(r => r.status === 'draft'));
    $('#wsClear').onclick = () => { S.rows = []; save(); drawRows(); };
  }

  function commit(list) {
    const f = me(), S = st.sheet, c = { need: 0, group: 0, person: 0 };
    list.forEach(r => {
      if (r.type === 'need') {
        const n = { id: uid(), by: st.me, ts: Date.now(), title: r.title || 'Zapotrzebowanie', desc: r.why || '', qty: r.qty, unit: r.unit, budget: r.price, offersBy: '', from: r.from, dur: +r.dur || 1, freqN: +r.freq, freq: FREQ[r.freq], logistics: '', ai: 'Dodane przez Asystenta AI. Preferuj dostawców z powiatu.', flex: 3, status: 'nowy' };
        if (n.from) { const s = new Date(n.from), e = new Date(s.getFullYear(), s.getMonth() + n.dur, 0); n.to = e.toISOString().slice(0, 10); }
        n.qtyN = parseNum(n.qty) || 0; n.termTxt = termTxt(n); st.needs.unshift(n);
      } else if (r.type === 'group') {
        const same = st.groups.find(g => g.title.toLowerCase().split(' ')[0] === (r.title || '').toLowerCase().split(' ')[0] && !g.members.includes(f.name));
        if (same) { same.members.push(f.name); same.count++; same.joined = true; }
        else st.groups.unshift({ id: uid(), title: r.title || 'Wspólny zakup', qty: r.qty, unit: r.unit, price: r.price, members: [f.name], count: 1, saving: 0, due: r.from ? new Date(r.from).toLocaleDateString('pl-PL') : 'do ustalenia', by: f.name, mine: true });
      } else {
        st.people.unshift({ id: uid(), firm: st.me, role: r.role, years: r.years, skills: r.skills || [], certs: r.certs || [], avail: r.avail });
        if (S.toProfile !== false) f.competences = [...new Set([...(f.competences || []), ...(r.skills || []).slice(0, 4)])];
      }
      c[r.type]++; r.status = 'ok';
    });
    save(); drawRows();
    const parts = [c.need && `${c.need} zapotrz.`, c.group && `${c.group} wspólne zakupy`, c.person && `${c.person} prac. do bazy kompetencji`].filter(Boolean).join(', ');
    toast('Dodano', parts, c.person ? '/kompetencje' : c.group ? '/zakupy' : '/zapotrzebowania');
  }

  /* ---------- widok: baza kompetencji ---------- */
  function peopleView() {
    ensure();
    $('#view').innerHTML = `<div class="page-h"><div class="grow"><h1>Baza kompetencji</h1><p>Anonimowe profile specjalistów z firm w sieci. Inne firmy widzą stanowisko i umiejętności, nie dane osobowe.</p></div><button class="btn" onclick="openAgentFor('person')">${I.spark}Dodaj z opisu (Asystent AI)</button></div>
      <div class="pp">${st.people.map(p => { const firm = st.firms[p.firm]; return `<div class="card"><div class="row" style="justify-content:space-between;gap:8px"><h2 style="margin:0">${esc(p.role)}</h2>${p.years ? `<span class="tag">${p.years} lat</span>` : ''}</div>
        <div class="xs mut" style="margin:4px 0 10px">${firm ? esc(firm.name) + ' · ' + esc(firm.town) : esc(p.firmName || 'firma z sieci')}${p.firm === st.me ? ' · Twój pracownik' : ''}</div>
        <div class="chips">${(p.skills || []).map(s => `<span class="chip">${esc(s)}</span>`).join('')}</div>
        ${(p.certs || []).length ? `<div class="sm ink2" style="margin-top:10px"><b>Uprawnienia:</b> ${p.certs.map(esc).join(', ')}</div>` : ''}
        ${p.avail ? `<div class="sm ink2" style="margin-top:4px"><b>Dostępność:</b> ${esc(p.avail)}</div>` : ''}
        ${p.firm === st.me ? `<button class="btn o sm" style="margin-top:12px" data-del="${p.id}">Usuń z bazy</button>` : `<button class="btn o sm" style="margin-top:12px" onclick="toast('Wysłano zapytanie','Firma dostanie prośbę o kontakt w sprawie specjalisty.')">Zapytaj o współpracę</button>`}</div>`; }).join('')}</div>`;
    $$('[data-del]').forEach(b => b.onclick = () => { st.people = st.people.filter(p => p.id !== b.dataset.del); save(); peopleView(); });
    pen = () => openAgentFor('person');
  }

  /* ---------- widok: wspólne zakupy ---------- */
  function groupsView() {
    ensure(); const f = me();
    $('#view').innerHTML = `<div class="page-h"><div class="grow"><h1>Wspólne zakupy</h1><p>Firmy z powiatu łączą zamówienia: im więcej firm w grupie, tym niższa cena i tańszy transport.</p></div><button class="btn" onclick="openAgentFor('group')">${I.spark}Dodaj z notatki (Asystent AI)</button></div>
      <div class="stack" style="gap:12px;max-width:900px">${st.groups.map(g => { const inG = g.mine || g.joined || g.members.includes(f.name); const sav = g.saving || Math.min(20, 3 * g.count); return `<div class="card row" style="gap:16px;align-items:center;flex-wrap:wrap">
        <div class="grow"><h2 style="margin:0">${esc(g.title)}</h2><div class="sm ink2" style="margin-top:4px">${g.qty ? esc(g.qty) + ' ' + esc(g.unit) + ' · ' : ''}${g.price ? esc(g.price) + ' zł/' + esc(g.unit) + ' · ' : ''}zgłoszenia: ${esc(g.due)} · zakłada: ${esc(g.by)}</div></div>
        <span class="tag b">${g.count} ${g.count === 1 ? 'firma' : g.count < 5 ? 'firmy' : 'firm'}</span>${g.count > 1 ? `<span class="tag">ok. −${sav}%</span>` : '<span class="tag g">szuka partnerów</span>'}
        ${inG ? '<span class="tag">✓ jesteś w grupie</span>' : `<button class="btn sm" data-join="${g.id}">Dołącz</button>`}</div>`; }).join('')}</div>`;
    $$('[data-join]').forEach(b => b.onclick = () => { const g = st.groups.find(x => x.id === b.dataset.join); g.members.push(f.name); g.count++; g.joined = true; save(); groupsView(); toast('Dołączono do grupy', g.title); });
    pen = () => openAgentFor('group');
  }

  /* szkic wierszy dla Asystenta AI: serwer, a bez niego reguły */
  async function draft(text, hint) {
    ensure(); const f = me();
    try {
      const r = await fetch('/api/sheet', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, hint: hint || 'auto', context: { nazwa: f.name, rodzaj: f.kind, miasto: f.town, kompetencje: f.competences, maszyny: (f.machines || []).map(m => m.name) } }) });
      const j = await r.json(); if ((j.rows || []).length) return j.rows.map(norm);
    } catch (e) {}
    return rules(text, hint).map(norm);
  }
  function commitRows(list) { ensure(); const keep = st.sheet.rows; st.sheet.rows = list; commit(list); st.sheet.rows = keep; save(); }

  /* trasy rejestruje app.js (ten plik ładuje się przed nim) */
  window.SHEET = { people: peopleView, groups: groupsView, draft, commit: commitRows, TYPES, UNITS, FREQ };
})();
