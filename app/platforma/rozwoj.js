/* Kompetencje: (1) zapytaj asystenta AI, jak podnieść kompetencje firmy,
   (2) brakujące ogniwa w łańcuchach zamówień: etap pośredni, którego nikt w powiecie nie wykonuje, i zgłoszenie się do niego. */
(function () {
  'use strict';
  /* cap = zdolność potrzebna w ogniwie; ogniwo jest luką, gdy żadna inna firma w sieci (bez sklepów) jej nie ma */
  const GAPS = [
    { id: 'przec', cap: 'przecieranie', title: 'Przecieranie porzeczki i malin na przecier', from: 'Rolnicy (porzeczka bez odbiorcy)', to: 'Przetwórnia i piekarnie', offer: 'o1',
      need: 'Przecieraczka z podgrzewaczem', machine: 'przecieranie', comp: ['HACCP', 'Technologia przetwórstwa owoców'], value: 40000, fits: ['przetwórnia', 'piekarnia', 'rolnik'],
      why: '6,2 t porzeczki z 3 gospodarstw nie ma odbiorcy w 2026, a piekarnie kupują przecier spoza powiatu.' },
    { id: 'hds', cap: 'wywoz-drewna', title: 'Wywóz drewna z małych lasów prywatnych', from: 'Lasy prywatne (660 m³ sosny)', to: 'Tartak', offer: null,
      need: 'Przyczepa leśna z żurawiem HDS', machine: 'wywoz-drewna', comp: ['Uprawnienia operatora HDS (UDT)', 'Prawo jazdy kat. C+E'], value: 48000, fits: ['usługi leśne', 'tartak', 'rolnik'],
      why: 'Ścinka i zrywka są w powiecie, ale nikt nie wozi kłód z lasów do tartaku. Drewno stoi niesprzedane.' },
    { id: 'chlod', cap: 'transport', title: 'Transport chłodniczy 20 palet tygodniowo do Lublina', from: 'Sad owocowy, Urzędów', to: 'Odbiorcy w Lublinie', offer: 'o10',
      need: 'Samochód z chłodnią (do 3,5 t albo ciężarowy)', machine: null, comp: ['Transport żywności (ATP)', 'Kierowca kat. C'], value: 18000, fits: ['przetwórnia', 'piekarnia', 'rolnik', 'tartak', 'usługi leśne'],
      why: 'Zlecenie wisi na giełdzie bez wykonawcy: chłodnie mają w sieci tylko sklepy.' },
    { id: 'mycie', cap: 'mycie-skrzynek', title: 'Mycie i dezynfekcja skrzynek zwrotnych', from: 'Przetwórnia (puste skrzynki)', to: 'Rolnicy (zbiór owoców)', offer: 'o11',
      need: 'Myjka tunelowa do skrzynek (ok. 35 tys. zł)', machine: null, comp: ['HACCP', 'Dezynfekcja opakowań do żywności'], value: 22000, fits: ['przetwórnia', 'tartak', 'rolnik'],
      why: 'Skrzynki z tartaku mogłyby krążyć między rolnikami a przetwórnią, ale nikt ich nie myje między kursami.' },
    { id: 'wytl', cap: 'suszenie-wytlokow', title: 'Odbiór i suszenie wytłoków owocowych na paszę', from: 'Przetwórnia (wytłoki)', to: 'Rolnicy (pasza)', offer: null,
      need: 'Suszarnia bębnowa albo adaptacja suszarni komorowej', machine: null, comp: ['Rejestracja w PIW (pasze)', 'Transport odpadów spożywczych'], value: 15000, fits: ['tartak', 'rolnik', 'przetwórnia'],
      why: 'Przetwórnia płaci za wywóz wytłoków, a rolnicy kupują paszę. Brakuje firmy pośrodku.' }
  ];
  const CAT = (window.SEED || {}).machineCatalog || {};

  function network() {
    const out = Object.values(st.firms).filter(f => f.kind && f.kind !== 'sklep');
    const names = new Set(out.map(f => f.name));
    (D.pool || []).forEach(p => { if (p.firm.kind !== 'sklep' && !names.has(p.reg.name)) out.push({ id: 'pool' + p.nip, name: p.reg.name, kind: p.firm.kind, machines: p.machines }); });
    return out;
  }
  const hasCap = (f, cap) => (f.machines || []).some(m => (m.caps || []).includes(cap) && (+m.free || 0) > 0);
  function openGaps() {
    const net = network(), f = me();
    return GAPS.filter(g => !net.some(x => x.id !== st.me && hasCap(x, g.cap))).map(g => {
      const mine = hasCap(f, g.cap), kindFit = g.fits.includes(f.kind), compHit = g.comp.some(c => (f.competences || []).some(k => k.toLowerCase().includes(c.split(' ')[0].toLowerCase())));
      return { ...g, mine, fit: mine ? 95 : Math.min(90, (kindFit ? 62 : 35) + (compHit ? 15 : 0) + Math.min(10, (f.machines || []).length * 2)) };
    }).sort((a, b) => b.fit - a.fit);
  }

  const CSS = document.createElement('style');
  CSS.textContent = `
  .gap .chainq{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:10px 0;font-size:13px;font-weight:700}
  .gap .chainq span{background:#fff;border:1px solid var(--line);border-radius:10px;padding:6px 10px}
  .gap .chainq .q{background:var(--amber2);border:1px dashed var(--amber);color:var(--amber)}
  .rz-steps{display:grid;gap:8px;margin-top:10px}.rz-steps .s{background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 12px}
  .rz-steps .s b{display:block}.rz-steps .s small{color:var(--ink2)}
  .rz-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.rz-chips button{border:1px solid var(--line);background:#fff;border-radius:20px;padding:7px 12px;font:600 13px inherit;cursor:pointer}`;
  document.head.appendChild(CSS);

  function view() {
    const f = me(), gaps = openGaps(), apps = st.gapApps || {};
    $('#view').innerHTML = `<div class="page-h"><div class="grow"><h1>Kompetencje</h1><p>Zgłoś się tam, gdzie w łańcuchach zamówień brakuje ogniwa.</p></div><a class="btn o" href="#/kompetencje">${I.people}Baza pracowników</a></div>
      <div class="stack" style="max-width:1180px">
        <div class="card"><h2>${I.spark} Zapytaj asystenta AI</h2>
          <form id="rzF" class="row" style="gap:8px;margin-top:10px"><input class="in grow" id="rzQ" placeholder="np. Jak mogę podnieść kompetencje mojej firmy?" autocomplete="off"><button class="btn">Zapytaj</button></form>
          <div class="rz-chips">${['Jak mogę podnieść kompetencje mojej firmy?', 'Jakie certyfikaty otworzą mi nowe zlecenia?', 'Do którego łańcucha zamówień mogę dołączyć?', 'Czego nauczyć pracowników w tym roku?'].map(t => `<button>${esc(t)}</button>`).join('')}</div>
          <div id="rzOut"></div></div>
        <div><h2 style="margin:6px 0 4px">Brakujące ogniwa w łańcuchach</h2><p class="sm ink2" style="margin:0 0 10px">Etapy pośrednie, których dziś nie wykonuje żadna firma w powiecie. Zgłoś się, jeśli możesz je przejąć: włączymy Cię do łańcucha.</p>
          <div class="stack" style="gap:12px">${gaps.map(g => `<div class="card gap"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><h2 style="margin:0">${esc(g.title)}</h2><div class="row" style="gap:6px"><span class="tag ${g.fit >= 70 ? '' : 'g'}">dopasowanie ${g.fit}%</span><span class="tag b">ok. ${num(g.value)} zł/rok</span></div></div>
            <div class="chainq"><span>${esc(g.from)}</span>→<span class="q">? ${g.mine ? 'Ty to umiesz' : 'brak wykonawcy'}</span>→<span>${esc(g.to)}</span></div>
            <p class="sm ink2" style="margin:0">${esc(g.why)}</p>
            <div class="sm" style="margin-top:8px"><b>Czego potrzeba:</b> ${esc(g.need)}${CAT[g.machine] ? ` (ok. ${num(CAT[g.machine].price)} zł albo leasing ${num(CAT[g.machine].lease)} zł/mies.)` : ''} · ${g.comp.map(esc).join(', ')}</div>
            <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">${apps[g.id] ? `<span class="tag">✓ Zgłoszono ${new Date(apps[g.id].ts).toLocaleDateString('pl-PL')}</span>` : `<button class="btn sm" data-apply="${g.id}">Zgłoś się do łańcucha</button>`}<button class="btn o sm" data-how="${g.id}">${I.spark}Jak mogę to zrobić?</button>${g.offer ? `<a class="btn o sm" href="#/oferta/${g.offer}">Zobacz zlecenie</a>` : ''}</div>
            <div id="how_${g.id}"></div></div>`).join('') || '<div class="card empty">Wszystkie ogniwa w łańcuchach mają wykonawców.</div>'}</div></div>
        <div class="card"><h2>Twoje kompetencje</h2><div class="chips" style="margin-top:10px">${(f.competences || []).map(c => `<span class="chip">${esc(c)}</span>`).join('') || '<span class="sm mut">Brak. Uzupełnij profil.</span>'}</div></div>
      </div>`;
    $('#rzF').onsubmit = e => { e.preventDefault(); const q = $('#rzQ').value.trim(); if (q) ask(q, $('#rzOut')); };
    $$('.rz-chips button').forEach(b => b.onclick = () => { $('#rzQ').value = b.textContent; ask(b.textContent, $('#rzOut')); });
    $$('[data-how]').forEach(b => b.onclick = () => { const g = gaps.find(x => x.id === b.dataset.how); ask(`Jak moja firma może przejąć ogniwo „${g.title}” (${g.from} → ${g.to})? Potrzeba: ${g.need}; ${g.comp.join(', ')}.`, $('#how_' + g.id), g); });
    $$('[data-apply]').forEach(b => b.onclick = () => apply(gaps.find(x => x.id === b.dataset.apply)));
    pen = () => $$('.rz-chips button')[0].click();
  }

  function apply(g) {
    modal(`<h2>Zgłoś się do łańcucha</h2><p class="ink2 sm" style="margin:4px 0 12px"><b>${esc(g.title)}</b><br>${esc(g.from)} → <b>Ty</b> → ${esc(g.to)}</p>
      <form id="apF" class="stack" style="gap:10px"><div class="f"><label>Co możesz zrobić i w jakim zakresie</label><textarea class="in" id="apT" required placeholder="np. 2 kursy tygodniowo, własna chłodnia 8 palet"></textarea></div>
      <div class="grid2"><div class="f"><label>Od kiedy</label><input class="in" type="date" id="apD"></div><div class="f"><label>Czego Ci brakuje</label><input class="in" id="apM" placeholder="np. leasing przyczepy HDS"></div></div>
      <div class="row" style="justify-content:flex-end;gap:8px"><button type="button" class="btn o" data-close>Anuluj</button><button class="btn">Wyślij zgłoszenie</button></div></form>`, box => {
      $('#apF', box).onsubmit = e => { e.preventDefault();
        st.gapApps = Object.assign({}, st.gapApps, { [g.id]: { ts: Date.now(), text: $('#apT', box).value.trim(), from: $('#apD', box).value, missing: $('#apM', box).value.trim() } }); save(); closeModal();
        toast('Zgłoszono do łańcucha', `${g.title}: powiadomimy firmy z obu końców łańcucha.`); view(); };
    });
  }

  async function ask(q, box, gap) {
    const f = me(), gaps = openGaps(), t0 = Date.now();
    box.innerHTML = `<div class="ws-wait" style="padding:12px 0"><span class="dots"><i></i><i></i><i></i></span><span>Analizujemy Twoją firmę…</span></div>`;
    let j = null;
    try {
      const r = await fetch('/api/rozwoj', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pytanie: q,
        firma: { nazwa: f.name, rodzaj: f.kind, miasto: f.town, opis: f.about, kompetencje: f.competences, maszyny: (f.machines || []).map(m => `${m.name} (${m.free}% wolne)`), nie_przyjmuje: f.noTake },
        brakujace_ogniwa: gaps.map(g => ({ ogniwo: g.title, miedzy: g.from + ' -> ' + g.to, potrzeba: g.need, kompetencje: g.comp, wartosc_zl_rok: g.value, dopasowanie: g.fit })),
        zlecenia_na_gieldzie: D.offers.filter(o => !o.group).map(o => o.title) }) });
      j = await r.json(); if (!j.reply) j = null;
    } catch (e) {}
    if (!j) j = rules(f, gaps, gap);
    const steps = (j.steps || []).slice(0, 4);
    box.innerHTML = `<div class="card" style="box-shadow:none;border:1px solid var(--line);margin-top:12px;background:#fafcfb"><p style="margin:0">${esc(j.reply)}</p>
      ${steps.length ? `<div class="rz-steps">${steps.map((s, i) => `<div class="s"><b>${i + 1}. ${esc(s.title)}</b><small>${[s.cost && 'koszt: ' + s.cost, s.time && 'czas: ' + s.time].filter(Boolean).map(esc).join(' · ')}</small>${s.why ? `<div class="sm ink2" style="margin-top:3px">${esc(s.why)}</div>` : ''}</div>`).join('')}</div>` : ''}
      <div class="xs mut" style="margin-top:8px">Analiza${j.sec ? ' · ' + String(j.sec).replace('.', ',') + ' s' : ''}</div></div>`;
  }

  /* bez serwera: plan z luk w łańcuchach i profilu */
  function rules(f, gaps, gap) {
    const top = gap ? [gap] : gaps.slice(0, 2), steps = [];
    top.forEach(g => {
      steps.push({ title: `Przejmij ogniwo: ${g.title}`, cost: CAT[g.machine] ? `ok. ${num(CAT[g.machine].price)} zł lub ${num(CAT[g.machine].lease)} zł/mies.` : 'zależnie od sprzętu', time: CAT[g.machine] ? `${CAT[g.machine].leadWeeks} tyg.` : '1–2 mies.', why: `${g.need}. Wartość ok. ${num(g.value)} zł/rok.` });
      g.comp.filter(c => !(f.competences || []).includes(c)).slice(0, 1).forEach(c => steps.push({ title: `Zdobądź: ${c}`, cost: 'ok. 1–3 tys. zł', time: '2–6 tyg.', why: 'Wymagane w tym ogniwie łańcucha.' }));
    });
    if ((f.competences || []).length < 6) steps.push({ title: 'Dodaj pracowników do bazy kompetencji', cost: '0 zł', time: '10 min', why: 'Pełniejszy profil daje więcej dopasowań do zleceń.' });
    return { reply: gap ? `To ogniwo pasuje do Twojej firmy w ${gap.fit}%. Oto plan wejścia do łańcucha.` : `Najwięcej zyskasz, przejmując brakujące ogniwa: ${top.map(g => g.title).join(' oraz ')}.`, steps: steps.slice(0, 4) };
  }

  window.RZ = { view };
})();
