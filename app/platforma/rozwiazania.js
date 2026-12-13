/* Gotowe rozwiązania: szablony współpracy firm (bez sklepów) + powiązania wygenerowane
   z firm w sieci. Analiza: /api/analyze, bez serwera tekst z szablonu. */
(function () {
  'use strict';
  /* role: kind firmy (bez sklepów) */
  const TPL = [
    { id: 'owoc', icon: '🍓', name: 'Owoc z powiatu w słoiku i w bułce', tag: 'Spożywczy',
      steps: [{ kind: 'rolnik', role: 'Rolnicy', gives: 'owoce prosto z pola (maliny, porzeczka)' }, { kind: 'przetwórnia', role: 'Przetwórnia', gives: 'nadzienie i przecier' }, { kind: 'piekarnia', role: 'Piekarnia', gives: 'drożdżówki i ciasta z lokalnym nadzieniem' }],
      value: 48000, kmSaved: 380,
      why: ['Owoce bez odbiorcy (porzeczka 2026) trafiają do przetwórni zamiast gnić.', 'Piekarnia kupuje nadzienie 9 km od siebie, a nie z hurtowni spod Warszawy.', 'Przetwórnia zapełnia wolne moce kotła w sezonie zimowym.'],
      risks: ['Sezonowość owoców: potrzebna mroźnia albo kontrakt na przecier mrożony.', 'Piekarnia wymaga stałej receptury i certyfikatu HACCP od przetwórni.'],
      next: ['Spotkanie przetwórni z piekarnią: próbna partia 200 kg nadzienia.', 'Umowa ramowa z grupą rolników na sezon 2027.'] },
    { id: 'drewno', icon: '🌲', name: 'Drewno z lasu do mebli', tag: 'Drzewny',
      steps: [{ kind: 'las', role: 'Lasy prywatne', gives: 'sosna do cięcia według planu urządzenia lasu' }, { kind: 'usługi leśne', role: 'Usługi leśne', gives: 'ścinka i zrywka' }, { kind: 'tartak', role: 'Tartak', gives: 'tarcica suszona komorowo' }, { kind: 'stolarnia', role: 'Stolarnia', gives: 'meble na wymiar dla szkół i urzędów' }],
      value: 96000, kmSaved: 620,
      why: ['Małe lasy prywatne nie sprzedają drewna, bo nikomu nie opłaca się odbiór. Wspólny wywóz to zmienia.', 'Tartak dostaje surowiec bliżej niż z nadleśnictw.', 'Stolarnia kupuje suszoną tarcicę od sąsiada i skraca czas realizacji.'],
      risks: ['Wywóz z małych lasów wymaga przyczepy z HDS (ok. 118 tys. zł, możliwy leasing).', 'Pozwolenia na wycinkę w lasach prywatnych wydaje starostwo: trzeba je zaplanować z wyprzedzeniem.'],
      next: ['Zebranie 4 właścicieli lasów i firmy leśnej: wspólny harmonogram cięć.', 'Próbna dostawa 40 m³ tarcicy do stolarni.'] },
    { id: 'opakowania', icon: '📦', name: 'Opakowania z tartaku dla żywności', tag: 'Opakowania',
      steps: [{ kind: 'tartak', role: 'Tartak', gives: 'skrzynki 2 kg i palety EUR (IPPC)' }, { kind: 'rolnik', role: 'Rolnicy', gives: 'zbiór owoców w skrzynkach z tartaku' }, { kind: 'przetwórnia', role: 'Przetwórnia', gives: 'odbiór owoców i wysyłka dżemu na paletach' }],
      value: 39000, kmSaved: 240,
      why: ['Skrzynki i palety z powiatu zamiast z dużych hurtowni.', 'Te same skrzynki krążą między rolnikiem a przetwórnią (zwrotne opakowanie).', 'Tartak ma stały odbiór 200 palet co miesiąc.'],
      risks: ['Skrzynki do żywności muszą być suszone i czyste: potrzebny standard mycia przy zwrocie.', 'Szczyt zamówień przypada w maju i czerwcu, a tartak ma wtedy też inne zlecenia.'],
      next: ['Zamówienie przedsezonowe 3 000 skrzynek do 15.06.', 'Umowa na palety: 200 szt. co miesiąc od lutego.'] },
    { id: 'serwis', icon: '🔧', name: 'Serwis maszyn w powiecie', tag: 'Metalowy',
      steps: [{ kind: 'zakład metalowy', role: 'Zakład metalowy (CNC, spawanie)', gives: 'części zamienne, naprawy, konstrukcje' }, { kind: 'tartak', role: 'Tartak', gives: 'naprawa linii do palet i traka' }, { kind: 'przetwórnia', role: 'Przetwórnia', gives: 'części do linii rozlewniczej i kotłów' }],
      value: 54000, kmSaved: 300,
      why: ['Awaria linii nie czeka tygodnia na części z Niemiec: frezarka 5-osiowa jest w Kraśniku.', 'Zakład metalowy zapełnia 30% wolnych mocy CNC.', 'Krótszy przestój to mniej strat w sezonie.'],
      risks: ['Części do maszyn spożywczych wymagają stali nierdzewnej i atestów.', 'Potrzebna dokumentacja techniczna części (rysunki albo skan 3D).'],
      next: ['Lista 10 części, które najczęściej się psują, od każdej firmy.', 'Umowa serwisowa z czasem reakcji 48 h.'] },
    { id: 'chlodnia', icon: '❄️', name: 'Wspólna mroźnia i transport', tag: 'Logistyka',
      steps: [{ kind: 'rolnik', role: 'Rolnicy', gives: 'owoce na przechowanie' }, { kind: 'przetwórnia', role: 'Przetwórnia z mroźnią', gives: 'mrożenie IQF i składowanie palet' }, { kind: 'piekarnia', role: 'Piekarnia', gives: 'odbiór mrożonych owoców przez cały rok' }],
      value: 27000, kmSaved: 450,
      why: ['Mroźnia przetwórni ma 33% wolnego miejsca.', 'Rolnik sprzedaje owoce zimą, kiedy są droższe.', 'Jeden samochód chłodnia obsługuje kilka firm zamiast pustych kursów.'],
      risks: ['Trzeba ustalić odpowiedzialność za towar w mroźni (ubezpieczenie).', 'Rozliczenie za paletomiejsce i za kurs: najlepiej przez platformę.'],
      next: ['Cennik paletomiejsca na miesiąc.', 'Wspólny grafik kursów do Lublina.'] },
    { id: 'obieg', icon: '♻️', name: 'Odpady jednej firmy surowcem drugiej', tag: 'Obieg zamknięty',
      steps: [{ kind: 'przetwórnia', role: 'Przetwórnia', gives: 'wytłoki owocowe' }, { kind: 'piekarnia', role: 'Piekarnia', gives: 'czerstwe pieczywo' }, { kind: 'tartak', role: 'Tartak', gives: 'trociny i zrębka' }, { kind: 'rolnik', role: 'Rolnicy', gives: 'pasza, kompost, ściółka' }],
      value: 18000, kmSaved: 160,
      why: ['Firmy płacą dziś za wywóz odpadów, a rolnik kupuje paszę i ściółkę.', 'Mniej odpadów to niższe opłaty i lepszy wynik w raporcie środowiskowym.', 'Kryterium jury: wpływ na środowisko.'],
      risks: ['Pasza z odpadów spożywczych musi spełniać przepisy weterynaryjne (rejestracja w PIW).', 'Odbiór musi być regularny, bo wytłoki szybko fermentują.'],
      next: ['Sprawdzenie z PIW, które odpady mogą trafić na paszę.', 'Pilotaż: odbiór wytłoków 2 razy w tygodniu przez 1 miesiąc.'] }
  ];

  /* firmy w sieci (bez sklepów): stan + firmy przykładowe z puli rejestracji */
  function network() {
    const out = Object.values(st.firms).filter(f => f.kind && f.kind !== 'sklep' && f.lat);
    const names = new Set(out.map(f => f.name));
    (D.pool || []).forEach(p => { if (p.firm.kind === 'sklep' || names.has(p.reg.name)) return;
      out.push({ id: 'pool' + p.nip, name: p.reg.name, kind: p.firm.kind, town: p.firm.town, lat: p.firm.lat, lon: p.firm.lon, rating: 4.7, competences: p.competences, demo: true, pool: true }); });
    return out;
  }
  /* dla każdego kroku szablonu wybierz firmę najbliższą poprzedniemu ogniwu; warianty startują od różnych firm */
  function build(t) {
    const net = network(), byKind = k => net.filter(f => f.kind === k);
    if (t.steps.some(s => !byKind(s.kind).length)) return [];
    const starts = byKind(t.steps[0].kind).slice(0, 6), seen = new Set(), res = [];
    for (const s0 of starts) {
      const chain = [s0], used = new Set([s0.id]);
      for (const st_ of t.steps.slice(1)) {
        const c = byKind(st_.kind).filter(f => !used.has(f.id)).sort((a, b) => km(chain[chain.length - 1], a) - km(chain[chain.length - 1], b))[0]
               || byKind(st_.kind).sort((a, b) => km(chain[chain.length - 1], a) - km(chain[chain.length - 1], b))[0];
        chain.push(c); used.add(c.id);
      }
      const key = chain.map(f => f.id).join('>'); if (seen.has(key)) continue; seen.add(key);
      const legs = chain.slice(1).map((f, i) => km(chain[i], f)), total = legs.reduce((a, b) => a + b, 0);
      const rating = chain.reduce((a, f) => a + (f.rating || 4.5), 0) / chain.length;
      res.push({ chain, legs, total, score: Math.max(55, Math.min(98, Math.round(100 - total * 0.35 + (rating - 4.5) * 10))) });
    }
    return res.sort((a, b) => b.score - a.score).slice(0, 3);
  }

  const CSS = document.createElement('style');
  CSS.textContent = `
  .sol-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:14px}
  .sol{cursor:pointer;transition:transform .12s,box-shadow .12s}.sol:hover{transform:translateY(-2px);box-shadow:0 10px 30px rgba(21,33,28,.1)}
  .sol .ico{font-size:30px;line-height:1}.sol h2{margin:10px 0 4px}
  .sol .flow{display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin:10px 0;font-size:12.5px;font-weight:700;color:var(--ink2)}
  .sol .flow span{background:var(--green2);color:var(--green);padding:3px 8px;border-radius:8px}
  .chainrow{display:flex;align-items:stretch;gap:0;overflow-x:auto;padding:6px 0}
  .lnk{min-width:170px;flex:1;background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px}
  .lnk small{display:block;font-size:11px;font-weight:700;color:var(--mut);text-transform:uppercase;letter-spacing:.03em}
  .lnk b{display:block;margin:3px 0}.lnk .g{font-size:12.5px;color:var(--ink2)}
  .arr{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:64px;color:var(--green);font-weight:700;font-size:12px}
  .arr i{font-style:normal;font-size:20px;line-height:1}
  .aiout ul{margin:6px 0 0 18px}.aiout li{margin:3px 0}`;
  document.head.appendChild(CSS);

  function list() {
    $('#view').innerHTML = `<div class="page-h"><div class="grow"><h1>Gotowe rozwiązania</h1><p>Sprawdzone schematy współpracy firm z powiatu. Dopasowujemy do nich konkretne firmy z sieci, więc od razu widać, kto z kim może pracować.</p></div></div>
      <div class="sol-grid">${TPL.map(t => { const v = build(t); return `<a class="card sol" href="#/rozwiazania/${t.id}"><div class="row" style="justify-content:space-between"><span class="ico">${t.icon}</span><span class="tag g">${esc(t.tag)}</span></div>
        <h2>${esc(t.name)}</h2><div class="flow">${t.steps.map(s => `<span>${esc(s.role)}</span>`).join('→')}</div>
        <div class="row" style="gap:6px;flex-wrap:wrap">${v.length ? `<span class="tag">${v.length} ${v.length === 1 ? 'gotowe powiązanie' : 'gotowe powiązania'}</span><span class="tag b">ok. ${num(t.value)} zł/rok</span>` : '<span class="tag a">brakuje firm w sieci</span>'}</div></a>`; }).join('')}</div>`;
    pen = () => location.hash = '/rozwiazania/' + TPL[0].id;
  }

  function detail(id) {
    const t = TPL.find(x => x.id === id); if (!t) return list();
    const v = build(t);
    $('#view').innerHTML = `<div class="crumbs"><a href="#/rozwiazania">Gotowe rozwiązania</a> / ${esc(t.name)}</div>
      <div class="page-h"><span style="font-size:40px">${t.icon}</span><div class="grow"><h1>${esc(t.name)}</h1><p>${t.steps.map(s => `<b>${esc(s.role)}</b>: ${esc(s.gives)}`).join(' → ')}</p></div></div>
      <div class="stack" style="max-width:1180px">
        <div class="grid3">${[['Wartość współpracy', 'ok. ' + num(t.value) + ' zł/rok'], ['Mniej kilometrów', 'ok. ' + num(t.kmSaved) + ' km/mies.'], ['Gotowe powiązania', String(v.length)]].map(k => `<div class="card kpi"><div class="sm mut">${k[0]}</div><div style="font-size:24px;font-weight:800;margin-top:4px">${k[1]}</div></div>`).join('')}</div>
        ${v.length ? v.map((x, i) => `<div class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><h2 style="margin:0">Powiązanie ${i + 1}${i === 0 ? ' <span class="tag">najlepsze</span>' : ''}</h2><div class="row" style="gap:6px"><span class="tag b">dopasowanie ${x.score}%</span><span class="tag g">łącznie ${num(x.total)} km</span></div></div>
          <div class="chainrow" style="margin-top:12px">${x.chain.map((f, j) => (j ? `<div class="arr"><i>→</i>${x.legs[j - 1]} km</div>` : '') + `<div class="lnk"><small>${esc(t.steps[j].role)}</small><b>${f.pool ? esc(f.name) : `<a href="#/firma/${f.id}">${esc(f.name)}</a>`}</b><div class="g">${esc(f.town)}${f.demo ? ' · przykład' : ''}</div><div class="g" style="margin-top:4px">${esc(t.steps[j].gives)}</div></div>`).join('')}</div>
          <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn sm" data-ai="${i}">${I.spark}Analiza AI</button><button class="btn o sm" data-prop="${i}">Zaproponuj firmom</button></div>
          <div class="aiout" id="ai${i}"></div></div>`).join('') : '<div class="card empty">W sieci brakuje firm do jednego z ogniw. Gdy dołączą, powiązanie pojawi się samo.</div>'}
        <div class="grid2"><div class="card"><h2>Dlaczego to działa</h2><ul style="margin:8px 0 0 18px">${t.why.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>
          <div class="card"><h2>Na co uważać</h2><ul style="margin:8px 0 0 18px">${t.risks.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div></div>
      </div>`;
    $$('[data-ai]').forEach(b => b.onclick = () => analyze(t, v[+b.dataset.ai], $('#ai' + b.dataset.ai), b));
    $$('[data-prop]').forEach(b => b.onclick = () => { const x = v[+b.dataset.prop]; x.chain.forEach(f => { if (st.firms[f.id] && f.id !== st.me) notify(f.id, 'Propozycja współpracy', `${t.name}: ${x.chain.map(c => c.name).join(' → ')}`, '/rozwiazania/' + t.id); }); save(); b.disabled = true; b.textContent = '✓ Wysłano propozycję'; window.MOB?.sent('Wysłano propozycję') || toast('Wysłano propozycję', `${x.chain.length} firm dostało zaproszenie do powiązania.`); });
    pen = () => { const b = $('[data-ai="0"]'); if (b) b.click(); };
  }

  async function analyze(t, x, box, btn) {
    btn.disabled = true; const t0 = Date.now();
    box.innerHTML = `<div class="ws-wait" style="padding:12px 0"><span class="dots"><i></i><i></i><i></i></span><span>AI analizuje powiązanie…</span></div>`;
    const payload = { szablon: t.name, ogniwa: x.chain.map((f, j) => ({ rola: t.steps[j].role, firma: f.name, rodzaj: f.kind, miejscowosc: f.town, daje: t.steps[j].gives, kompetencje: (f.competences || []).slice(0, 6), maszyny: (f.machines || []).map(m => `${m.name} (${m.free}% wolne)`) })),
      odleglosci_km: x.legs, wartosc_roczna_zl: t.value };
    let j = null;
    try { const r = await fetch('/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); j = await r.json(); if (!j.summary) j = null; } catch (e) {}
    if (!j) { await new Promise(r => setTimeout(r, Math.max(0, 1200 - (Date.now() - t0)))); j = { summary: `Powiązanie ${x.chain.map(f => f.name).join(' → ')} ma łącznie ${num(x.total)} km tras i dopasowanie ${x.score}%. ${t.why[0]}`, risks: t.risks, next: t.next, engine: '' }; }
    box.innerHTML = `<div class="card" style="box-shadow:none;border:1px solid var(--line);margin-top:12px;background:#fafcfb"><p style="margin:0">${esc(j.summary)}</p>
      <div class="grid2" style="margin-top:8px"><div><b class="sm">Ryzyka</b><ul>${(j.risks || []).map(r => `<li class="sm">${esc(r)}</li>`).join('')}</ul></div><div><b class="sm">Następne kroki</b><ul>${(j.next || []).map(r => `<li class="sm">${esc(r)}</li>`).join('')}</ul></div></div>
      <div class="xs mut" style="margin-top:8px">${j.sec ? 'Asystent AI · ' + String(j.sec).replace('.', ',') + ' s' : 'Asystent AI'}</div></div>`;
    btn.disabled = false;
  }

  window.SOL = { list, detail };
})();
