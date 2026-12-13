/* Widok telefonu (do 760 px): osobny układ jak w aplikacji mobilnej.
   - nagłówek z nazwą firmy i skrótami, lupą, dzwonkiem i kontem,
   - przesunięcie palcem w lewo/prawo = sąsiednia zakładka,
   - dolny pasek + arkusz „Menu” z kafelkami wszystkich opcji,
   - zapamiętana pozycja przewinięcia każdej zakładki. */
(function () {
  'use strict';
  const mq = matchMedia('(max-width:760px)');
  const LINK = I.link.replace('stroke="#fff"', 'stroke="currentColor"');
  const TABS = [
    ['/panel', 'Panel', I.home], ['/gielda', 'Giełda', I.market], ['/zapotrzebowania', 'Moje', I.list], ['/rozwoj', 'Kompetencje', I.people],
    ['/rozwiazania', 'Rozwiązania', LINK], ['/kompetencje', 'Baza', I.people], ['/zakupy', 'Zakupy', I.bolt], ['/profil', 'Profil', I.user], ['/ustawienia', 'Ustawienia', I.gear]
  ];
  const SHEET = [
    ['/zapotrzebowanie/nowe', 'Dodaj zapotrzebowanie', I.plus, 'r'], ['publish', 'Dodaj ofertę', I.market, ''],
    ...TABS.map(t => [t[0], { '/zapotrzebowania': 'Moje zapotrzebowania', '/rozwoj': 'Kompetencje', '/rozwiazania': 'Gotowe rozwiązania', '/kompetencje': 'Baza kompetencji', '/zakupy': 'Wspólne zakupy', '/profil': 'Twój profil', '/gielda': 'Giełda zleceń' }[t[0]] || t[1], t[2], '']),
    ['ai', 'Agent AI', I.spark, 'g'], ['/gielda?v=oferty', 'Oferty firm', I.market, '']
  ];
  const scrolls = {};
  const cur = () => parseHash().path;
  const tabIdx = p => TABS.findIndex(t => p === t[0] || (t[0] !== '/panel' && p.startsWith(t[0])) || (t[0] === '/gielda' && p.startsWith('/oferta')));

  const css = document.createElement('style');
  css.textContent = `
  .mhead,.msheet,.msheetShade,.msearch{display:none}
  @media (max-width:760px){
    html,body{overscroll-behavior-x:none}
    .topbar{display:none!important}
    .mhead{display:flex;align-items:center;gap:8px;position:sticky;top:0;z-index:20;background:#fff;padding:calc(8px + env(safe-area-inset-top)) 12px 8px;border-bottom:1px solid var(--line2)}
    .mhead .ib{width:40px;height:40px;border-radius:12px;border:0;background:#f2f5f3;display:grid;place-items:center;position:relative;flex:none;color:var(--ink)}
    .mhead .ib .dot{position:absolute;top:6px;right:6px;width:9px;height:9px;border-radius:50%;background:var(--rasp);border:2px solid #fff}
    .mhead .av{width:40px;height:40px;font-size:13px}
    #mBellWrap .menu{position:fixed;left:10px;right:10px;top:calc(60px + env(safe-area-inset-top));z-index:1280}
    .msearch{display:none;padding:0 12px 8px;background:#fff}.msearch.on{display:block}
    .msearch form{display:flex;gap:8px;align-items:center;background:#f2f5f3;border-radius:12px;padding:0 12px;height:44px}
    .msearch input{flex:1;border:0;background:none;outline:0;font-size:16px;min-width:0}
    #view{transition:opacity .12s,transform .12s}
    #view.swL{opacity:0;transform:translateX(-18px)}#view.swR{opacity:0;transform:translateX(18px)}
    .content{padding-top:14px}
    .mhide{display:none}
    .page-h h1{font-size:22px}
    .tabbar a{touch-action:manipulation}
    .tabbar a:active,.msheet a:active{transform:scale(.95)}
    .msheetShade{display:block;position:fixed;inset:0;background:rgba(15,23,19,.4);z-index:1290;opacity:0;pointer-events:none;transition:opacity .2s}
    .msheetShade.on{opacity:1;pointer-events:auto}
    .msheet{display:block;position:fixed;left:0;right:0;bottom:0;z-index:1295;background:#fff;border-radius:22px 22px 0 0;padding:10px 14px calc(18px + env(safe-area-inset-bottom));transform:translateY(105%);transition:transform .22s ease;max-height:85dvh;overflow:auto}
    .msheet.on{transform:none}
    .msheet .grab{width:42px;height:5px;border-radius:3px;background:#dfe5e1;margin:0 auto 12px}
    .msheet .who{display:flex;align-items:center;gap:10px;padding:4px 4px 14px;border-bottom:1px solid var(--line2);margin-bottom:12px}
    .msheet .who b{display:block}.msheet .who small{color:var(--mut)}
    .msheet .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
    .msheet .grid a{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;text-align:center;padding:14px 6px;border-radius:16px;background:#f5f8f6;font:700 12.5px/1.2 inherit;color:var(--ink);min-height:92px}
    .msheet .grid a i{width:40px;height:40px;border-radius:12px;background:#fff;display:grid;place-items:center;color:var(--green);box-shadow:0 2px 6px rgba(0,0,0,.06)}
    .msheet .grid a.r i{background:var(--rasp);color:#fff}.msheet .grid a.g i{background:var(--green);color:#fff}
    .msheet .grid a.on{outline:2px solid var(--green)}
    .msheet .sw{margin-top:12px;display:flex;flex-direction:column;gap:4px}
    .msheet .sw a{display:flex;align-items:center;gap:10px;padding:10px;border-radius:12px;background:#f5f8f6;font-weight:600}
    .mtools{flex:0 0 100%;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px}
    .mtools button{display:flex;align-items:center;justify-content:center;gap:7px}
    #mAgent{background:linear-gradient(115deg,#124730,#18744f);color:#fff;box-shadow:0 2px 4px #0e482620,0 5px 12px #0e482614;min-height:48px;font-weight:700;transition:transform 150ms ease-out}
    #mAgent i{display:grid;place-items:center;flex:none;width:30px;height:30px;border-radius:9px;background:#ffffff20;color:#b9ffcf}
    #mAgent:active,#aiChips button:active{transform:scale(.96)}
    #mSwitch{padding-inline:10px}
    @media(max-width:365px){#mAgent .go,#mSwitch svg{display:none}#mAgent{font-size:13px;gap:4px;padding:5px}}
    #aiDrawer{width:100%;height:100dvh;padding-bottom:0;background:#f6faf8;visibility:hidden}
    #aiDrawer.on{visibility:visible}
    body:has(#aiDrawer.on){overflow:hidden}
    #aiDrawer .hd{background:white;padding:12px 14px}
    #aiDrawer .hd small{color:#436455}
    #aiDrawer .hd .av{border-radius:14px}
    #aiMsgs{min-height:0;overscroll-behavior:contain}
    #aiMsgs .aim{flex:none;overflow-wrap:anywhere;font-size:15px}
    #aiMsgs .aim.a{background:white;box-shadow:0 1px 5px #153d2812}
    #aiChips{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));max-height:35dvh;overflow:auto;padding:10px 12px;overscroll-behavior:contain}
    #aiChips button{display:flex;align-items:center;text-align:left;gap:6px;border-radius:12px;font:600 13px/1.3 system-ui;color:#15583c;min-height:46px;padding:8px;transition:transform 150ms ease-out}
    #aiChips button:first-child{grid-column:1/-1;background:#e2f5e9;border-color:#c3e6cf}
    #aiChips button svg{flex:none}
    #aiDrawer:has(#aiIn:focus) #aiChips{display:none}
    #aiDrawer #aiF{background:white;padding-inline:12px}
    #aiIn:focus{box-shadow:0 0 0 2px var(--green)}
    @media(prefers-reduced-motion:reduce){#aiDrawer,#mAgent,#aiChips button{transition:none}#mAgent:active,#aiChips button:active{transform:none}}
    #mAgent svg{width:18px;height:18px}
    #aiDrawer #aiIn{min-width:0;font-size:16px}
    #aiDrawer #aiF{padding-bottom:calc(12px + env(safe-area-inset-bottom))}
    #aiDrawer #aiX{min-width:44px;min-height:44px}
    .mhead #mAcct b{font-size:15px}
    .mhead #mAcct .av{flex:none}
    .msheet .grid a.g{background:var(--green);color:#fff}
    .mhead{flex-wrap:wrap;gap:6px;z-index:1010}
    .mhead .ib,.mhead .av{width:44px;height:44px}
    #mAcct{display:flex;align-items:center;gap:8px;min-width:0;flex:1;background:none;border:none;padding:0;text-align:left;color:inherit;font:inherit}
    #mAcct b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .mchange,.msheet button,.msheet .grid a{font-family:inherit;font-size:14px;font-weight:650;line-height:1.25;cursor:pointer;border:none;min-height:44px;color:var(--green);background:#edf5ef;border-radius:12px;padding:8px}
    .mchange{font-size:13px}
    .msheet{max-height:90dvh;overscroll-behavior:contain;visibility:hidden}
    .msheet.on{visibility:visible}
    .msheet .who{overflow-wrap:anywhere}
    .msheet .who button{margin-left:auto;flex:none}
    .msheet .grid{grid-template-columns:repeat(2,minmax(0,1fr))}
    .msheet .grid a{min-width:0;overflow-wrap:anywhere;min-height:60px;justify-content:flex-start;flex-direction:row;text-align:left;gap:6px}
    .msheet .grid a i{width:28px;height:28px;flex:none;border-radius:8px}
    .msheet .grid a.r{background:var(--rasp);color:white}
    .msheet .sw button{display:flex;align-items:center;text-align:left;gap:10px;overflow-wrap:anywhere}
    .msheet .sw button:disabled{background:white;color:var(--mut)}
    .msheet .sw button small{margin-left:auto}
    .tabbar a,.tabbar a.add{min-height:44px;gap:2px}
    .tabbar a span,.tabbar a.add span{display:block}
    .tabbar a.add svg{width:30px;height:30px;padding:5px;margin:0;border-radius:10px}
    .switchNotice{position:fixed;bottom:calc(76px + env(safe-area-inset-bottom));left:10px;right:10px;display:flex;align-items:center;background:#123d2e;color:white;gap:8px;padding:12px;border-radius:16px;box-shadow:0 6px 24px #0002;z-index:1260;font-size:14px}
    .switchNotice b{display:block;margin-bottom:3px}
    .switchNotice button{flex:none}
    .switchNotice .dismiss{background:none;color:white;min-width:36px;font-size:20px;border:0}
    .filters .seg{flex-wrap:wrap;overflow:visible}
    .page-h,.row:has(>.btn),.banner{flex-wrap:wrap}
    #view,.modal-box{overflow-wrap:anywhere}
    .btn{max-width:100%;white-space:normal;height:auto;min-height:44px}
    .grid2>*,.f,.in,.sel{min-width:0;max-width:100%}
    @media(max-width:365px){.msheet .grid a{flex-direction:column;text-align:center;font-size:13px}.mhead .lg{display:none}}
  }`;
  document.head.appendChild(css);

  const sheet = document.createElement('div'); sheet.className = 'msheet';
  const shade = document.createElement('div'); shade.className = 'msheetShade';
  document.body.append(shade, sheet);
  const sheetOn = v => { sheet.classList.toggle('on', v); shade.classList.toggle('on', v); };
  shade.onclick = () => sheetOn(false);

  // Konta pokazu i firmy utworzone na tym urządzeniu, bez pozostałych wpisów katalogowych.
  const accounts = () => Object.keys(st.firms).filter(id =>
    (id === 'witabo' || id === 'sklep' || !D.firms[id]) && st.firms[id].registered === true);
  function drawSheet(companies = false) {
    const f = me(), p = cur();
    sheet.innerHTML = `<div class="grab"></div>
      <div class="who"><div><b>${companies ? 'Wybierz firmę' : 'Wszystkie opcje'}</b><small>${esc(f.name)}</small></div><button id="closeSheet">Zamknij</button></div>
      ${companies ? `<div class="sw">${accounts().map(id => {
        const x = st.firms[id];
        return `<button data-sw="${esc(id)}" ${id === st.me ? 'disabled' : ''}><span class="av ${avClass(x)}">${esc(initials(x.name))}</span>${esc(x.name)}${id === st.me ? '<small>Aktywna</small>' : ''}</button>`;
      }).join('')}</div>` : `<div class="grid">${SHEET.map(([h,l,ic,c]) => `<a href="#${h}" data-go="${h}" class="${c} ${h === p ? 'on' : ''}"><i>${ic}</i>${l}</a>`).join('')}</div>
      <div class="sw"><button id="chooseFirm">Zmień firmę</button><button id="mobileLogout">Wyloguj się</button></div>`}`;
    $('#closeSheet').onclick = () => sheetOn(false);
    sheet.querySelectorAll('[data-go]').forEach(a => a.onclick = e => {
      sheetOn(false);
      if (a.dataset.go === 'ai') { e.preventDefault(); openAgent(); return; }
      if (a.dataset.go === 'publish') {
        e.preventDefault();
        OFR.modal(() => { if (location.hash === '#/gielda?v=oferty') render(); else location.hash='/gielda?v=oferty'; });
      }
    });
    if (!companies) {
      $('#chooseFirm').onclick = () => drawSheet(true);
      $('#mobileLogout').onclick = () => { sheetOn(false); st.me=null; save(); location.hash='/'; };
    }
    sheet.querySelectorAll('button[data-sw]').forEach(a => a.onclick = () => {
      sheetOn(false); $('#mBellWrap')?.remove(); $('#toasts').replaceChildren();
      Object.keys(scrolls).forEach(k => delete scrolls[k]);
      switchTo(a.dataset.sw);
    });
    sheet.scrollTop = 0;
  }
  function changeFirm() { $('.switchNotice')?.remove(); drawSheet(true); sheetOn(true); }
  function sent(title) {
    if (!mq.matches || !me()?.registered || accounts().length < 2) return false;
    $('.switchNotice')?.remove();
    const box = document.createElement('div');
    box.className='switchNotice'; box.setAttribute('role','status');
    box.innerHTML=`<div class="grow"><b>${esc(title)}</b>Możesz teraz przełączyć się na inną firmę.</div><button class="mchange">Zmień firmę</button><button class="dismiss" aria-label="Zamknij">×</button>`;
    box.querySelector('.mchange').onclick=changeFirm;
    box.querySelector('.dismiss').onclick=()=>box.remove();
    document.body.append(box); setTimeout(()=>box.remove(),10000);
    return true;
  }

  function decorate() {
    const main = $('.shell .main'); if (!main || $('.mhead', main)) return;
    const f = me(), p = cur();
    main.insertAdjacentHTML('afterbegin', `<div class="mhead"><button id="mAcct" aria-label="Wszystkie opcje"><span class="av ${avClass(f)}">${esc(initials(f.name))}</span><b>${esc(f.name)}</b></button>
      <button class="ib" id="mSearch" aria-label="Szukaj">${I.search}</button><button class="ib" id="mBell" aria-label="Powiadomienia">${I.bell}<span class="dot" ${myNotifs().some(n => !n.read) ? '' : 'hidden'}></span></button>
      <div class="mtools"><button class="mchange" id="mAgent" aria-controls="aiDrawer" aria-haspopup="dialog"><i>${I.spark}</i><span>Zapytaj Agenta AI</span><svg class="go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6"/></svg></button><button class="mchange" id="mSwitch">Zmień firmę ${I.chev}</button></div>
      </div>
      <div class="msearch" id="mSearchBox"><form id="mSF">${I.search}<input id="mQ" placeholder="Szukaj zleceń, firm, maszyn…" enterkeyhint="search"></form></div>
`);
    $('#mAgent').onclick = () => openAgent();
    $('#mSwitch').onclick = changeFirm;
    $('#tabMenu span').textContent = 'Menu';
    $('#mSearch').onclick = () => { const b = $('#mSearchBox'); b.classList.toggle('on'); if (b.classList.contains('on')) $('#mQ').focus(); };
    $('#mSF').onsubmit = e => { e.preventDefault(); location.hash = '/gielda?q=' + encodeURIComponent($('#mQ').value); };
    $('#mBell').onclick = e => {
      e.stopPropagation(); let w = $('#mBellWrap'); if (!w) { w = document.createElement('div'); w.id = 'mBellWrap'; w.className = 'dd'; document.body.appendChild(w); }
      const m = $('#bellMenu'); if (m && m.parentElement !== w) { w.innerHTML = ''; w.appendChild(m); }
      toggleMenu('#bellMenu'); renderBell();
    };
    $('#mAcct').onclick = () => { drawSheet(); sheetOn(true); };
    const tm = $('#tabMenu'); if (tm) tm.onclick = e => { if (!mq.matches) return; e.stopImmediatePropagation(); drawSheet(); sheetOn(true); };
    if (scrolls[p] != null) requestAnimationFrame(() => scrollTo(0, scrolls[p]));
  }
  addEventListener('keydown', e => { if(e.key==='Escape') sheetOn(false); });
  mq.addEventListener('change', () => { sheetOn(false); $('.switchNotice')?.remove(); });
  let lastP = cur();
  addEventListener('scroll', () => { lastP = cur(); scrolls[lastP] = scrollY; }, { passive: true });
  addEventListener('hashchange', () => { sheetOn(false); const w = $('#mBellWrap'); if (w) w.remove(); decorate(); });
  decorate();
  const render0 = render; render = function () { const r = render0.apply(this, arguments); decorate(); return r; };

  /* przesunięcie palcem między zakładkami */
  let sx = 0, sy = 0, st0 = 0, ok = false;
  addEventListener('touchstart', e => {
    if (!mq.matches || e.touches.length !== 1) return;
    const t = e.target; ok = !t.closest('.seg,table,.leaflet-container,.chainrow,input,textarea,select,#aiDrawer,.msheet,.modal,.side');
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; st0 = Date.now();
  }, { passive: true });
  addEventListener('touchend', e => {
    if (!ok || !mq.matches) return; ok = false;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8 || Date.now() - st0 > 600) return;
    const i = tabIdx(cur()); if (i < 0) return;
    const j = i + (dx < 0 ? 1 : -1); if (j < 0 || j >= TABS.length) return;
    const v = $('#view'); if (v) v.classList.add(dx < 0 ? 'swL' : 'swR');
    setTimeout(() => { location.hash = TABS[j][0]; }, 90);
  }, { passive: true });

  window.MOB = { sent, sheet: () => { drawSheet(); sheetOn(true); } };
})();
