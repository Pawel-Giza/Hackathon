/* Giełda: oferty firm, czyli co firma może zrobić dla innych (wolne moce, usługi, surowiec).
   Własne oferty w st.myOffers, a oferty innych firm z ich wolnych mocy maszyn. Bez sklepów. */
(function () {
  'use strict';
  const CATS = ['Spożywcza', 'Metalowa', 'Usługi', 'Drzewna'];
  const catOf = f => /metal/.test(f.kind || '') ? 'Metalowa' : /tartak|stolarnia|leśne|las/.test(f.kind || '') ? 'Drzewna' : /przetwórnia|piekarnia|rolnik/.test(f.kind || '') ? 'Spożywcza' : 'Usługi';

  function all() {
    const mine = (st.myOffers || []);
    const auto = Object.values(st.firms).filter(x => x.id !== st.me && x.kind !== 'sklep' && x.lat)
      .flatMap(x => (x.machines || []).filter(m => (+m.free || 0) >= 30).map(m => ({ id: 'a_' + x.id + '_' + m.name.length, by: x.id, title: m.name + (m.note ? ` (${m.note})` : ''), cat: catOf(x),
        desc: `Wolne moce ${m.free}% · ${x.about || ''}`.slice(0, 140), qty: `${m.free}% wolnych mocy`, price: '', from: '', range: 50, demo: x.demo, lat: x.lat, lon: x.lon, town: x.town })));
    const names = new Set(Object.values(st.firms).map(x => x.name));
    const pool = (D.pool || []).filter(p => p.firm.kind !== 'sklep' && !names.has(p.reg.name)).flatMap(p => (p.machines || []).filter(m => (+m.free || 0) >= 30).map(m => ({
      id: 'p_' + p.nip + '_' + m.name.length, by: '', firmName: p.reg.name, town: p.firm.town, title: m.name + (m.note ? ` (${m.note})` : ''), cat: catOf(p.firm),
      desc: `Wolne moce ${m.free}% · ${p.firm.about || ''}`.slice(0, 140), qty: `${m.free}% wolnych mocy`, price: '', from: '', demo: true, lat: p.firm.lat, lon: p.firm.lon })));
    return [...mine, ...auto, ...pool];
  }
  function card(o, f) {
    const firm = st.firms[o.by] || {}, own = o.by === st.me, d = own ? 0 : km(f, { lat: o.lat || firm.lat, lon: o.lon || firm.lon });
    return `<div class="offer" data-of="${o.id}"><div class="hd"><span class="fit" style="background:var(--blue2);color:var(--blue)">OF</span><h3>${esc(o.title)}${o.demo ? '<span class="ex">przykład</span>' : ''}</h3>${own ? '<span class="tag">Twoja oferta</span>' : `<span class="tag g">${I.pin}${d} km</span>`}</div>
      <div class="meta"><span>${esc(firm.name || o.firmName || '')}${(firm.town || o.town) ? ', ' + esc(firm.town || o.town) : ''}</span><span>${esc(o.cat)}</span>${o.qty ? `<span>${esc(o.qty)}</span>` : ''}${o.price ? `<span>cena: ${esc(o.price)}${/^[\d\s.,]+$/.test(o.price) ? ' zł' : ''}</span>` : ''}${o.from ? `<span>od ${new Date(o.from).toLocaleDateString('pl-PL')}</span>` : ''}</div>
      ${o.desc ? `<p class="sm ink2" style="margin:8px 0 0">${esc(o.desc)}</p>` : ''}
      <div class="row" style="gap:8px;margin-top:10px">${own ? `<button class="btn o sm" data-ofdel="${o.id}">Usuń ofertę</button>` : `<button class="btn sm" data-ofask="${o.id}">Zapytaj o termin</button>${o.by ? `<a class="btn o sm" href="#/firma/${o.by}">Profil firmy</a>` : ''}`}</div></div>`;
  }
  function bind(redraw) {
    $$('[data-ofdel]').forEach(b => b.onclick = () => { st.myOffers = (st.myOffers || []).filter(o => o.id !== b.dataset.ofdel); save(); redraw(); toast('Usunięto ofertę', ''); });
    $$('[data-ofask]').forEach(b => b.onclick = () => { const o = all().find(x => x.id === b.dataset.ofask); if (o && o.by && st.firms[o.by]) notify(o.by, 'Zapytanie o Twoją ofertę', `${me().name} pyta o: ${o.title}`, '/gielda'); save(); b.disabled = true; b.textContent = '✓ Wysłano zapytanie'; window.MOB?.sent('Wysłano zapytanie') || toast('Wysłano zapytanie', 'Firma dostanie powiadomienie.'); });
  }

  function modal(onDone) {
    const f = me(), best = (f.machines || []).slice().sort((a, b) => (+b.free || 0) - (+a.free || 0))[0];
    window.modal(`<h2>Dodaj ofertę</h2><p class="ink2 sm" style="margin:4px 0 12px">Napisz, co możesz zrobić dla innych firm z powiatu: wolne moce maszyn, usługę albo surowiec.</p>
      <form id="ofF" class="stack" style="gap:10px">
        <div class="f"><label>Co oferujesz</label><input class="in" id="ofT" required placeholder="np. Malowanie proszkowe detali do 3 m"></div>
        <div class="grid2"><div class="f"><label>Branża</label><select class="sel" id="ofC" style="height:46px">${CATS.map(c => `<option ${c === catOf(f) ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
          <div class="f"><label>Ile możesz przyjąć</label><input class="in" id="ofQ" placeholder="np. 200 palet / tydzień"></div>
          <div class="f"><label>Cena orientacyjna (zł)</label><input class="in" id="ofP" inputmode="decimal" placeholder="np. 45 za sztukę"></div>
          <div class="f"><label>Dostępne od</label><input class="in" type="date" id="ofD"></div></div>
        <div class="f"><label>Opis</label><textarea class="in" id="ofX" placeholder="Maszyny, certyfikaty, czego nie przyjmujesz"></textarea></div>
        <div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap">${best ? `<button type="button" class="btn o" id="ofAI">${I.spark}Podpowiedz z profilu</button>` : '<span></span>'}
          <div class="row" style="gap:8px"><button type="button" class="btn o" data-close>Anuluj</button><button class="btn">Opublikuj ofertę</button></div></div>
      </form>`, box => {
      const ai = $('#ofAI', box);
      const jam = tourMode && st.me === 'witabo' && st.needs.find(n => n.match?.kind === 'dzem' && n.match.proc.id === st.me);
      if (jam) {
        const form = $('#ofF', box);
        form.insertAdjacentHTML('afterbegin', `<button type="button" class="btn" id="fillOffer">${I.spark}Wypełnij · oferta WITABO</button>`);
        $('#fillOffer', box).onclick = () => {
          $('#ofT', box).value = 'Kwaśny dżem malinowy pod marką klienta';
          $('#ofQ', box).value = num(jam.qtyN / jam.match.months) + ' słoików miesięcznie';
          $('#ofP', box).value = dec(jam.match.price, 2) + ' zł / szt.';
          $('#ofD', box).value = jam.from;
          $('#ofX', box).value = 'Słoik 280 g. Maliny i porzeczki z powiatu, bez kwasku cytrynowego.';
        };
      } else if (ai) ai.innerHTML = I.spark + 'Wypełnij z profilu';
      if (ai) ai.onclick = () => { $('#ofT', box).value = best.name + (best.note ? ` (${best.note})` : ''); $('#ofQ', box).value = `${best.free}% wolnych mocy`; $('#ofD', box).value = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
        $('#ofX', box).value = [f.about, (f.competences || []).slice(0, 4).join(', '), f.noTake ? 'Nie przyjmujemy: ' + f.noTake : ''].filter(Boolean).join(' · '); toast('Uzupełniono z profilu', 'Sprawdź i opublikuj.'); };
      $('#ofF', box).onsubmit = e => { e.preventDefault();
        const o = { id: uid(), by: st.me, title: $('#ofT', box).value.trim(), cat: $('#ofC', box).value, qty: $('#ofQ', box).value.trim(), price: $('#ofP', box).value.trim(), from: $('#ofD', box).value, desc: $('#ofX', box).value.trim(), ts: Date.now() };
        if (!o.title) return; st.myOffers = [o, ...(st.myOffers || [])]; save(); closeModal(); window.MOB?.sent('Opublikowano ofertę') || toast('Opublikowano ofertę', o.title); onDone && onDone(); };
      $$('[data-close]', box).forEach(b => b.onclick = closeModal);
    });
  }
  window.OFR = { all, card, bind, modal };
})();
