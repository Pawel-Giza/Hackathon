/* Tryb pokazu: plansza → kod (GitHub) ⇄ wiedza (Obsidian) → autopilot 6 min na żywej stronie. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = MD.esc, B = document.body;
  const SCENES = ['intro', 'work', 'demo'];
  const viaServer = location.protocol.startsWith('http') && location.pathname.startsWith('/show/');
  const SITE = viaServer ? '/site/?prezentacja' : 'https://krasnikrazem.colosorge.com/?prezentacja';

  /* ======================================================== sceny */
  let scene = 'intro';
  function go(s) {
    if (!SCENES.includes(s) || s === scene) return;
    const from = scene; scene = s; B.dataset.scene = s;
    if (from === 'demo') autopilot(false);
    if (s === 'demo') { autopilot(true); if (typeof clockStart === 'function') clockStart(); }
    if (s === 'work' && B.dataset.pane === 'ob') graph.kick();
    if (s === 'work') tour(B.dataset.pane); else tourStop();
    history.replaceState(null, '', '#' + s);
  }
  /* kolejka strzałek: plansza → GitHub → vault → autopilot */
  function step(d) {
    if (scene === 'work') {
      if (d > 0 && B.dataset.pane === 'gh') return pane('ob');
      if (d < 0 && B.dataset.pane === 'ob') return pane('gh');
    }
    if (d > 0 && scene === 'intro') B.dataset.pane = 'gh';
    if (d < 0 && scene === 'demo') B.dataset.pane = 'ob';
    go(SCENES[Math.max(0, Math.min(SCENES.length - 1, SCENES.indexOf(scene) + d))]);
  }
  function pane(p) {
    p = p || (B.dataset.pane === 'gh' ? 'ob' : 'gh');
    B.dataset.pane = p;
    if (p === 'ob') graph.kick();
    if (scene === 'work') tour(p);
  }

  /* ======================================================== powolne przewijanie
     GitHub: 3 s na górze, potem README powoli w dół (drzewo plików i commity jadą razem z nim),
     na dole chwila przerwy i samo przechodzi do vaulta: foldery się rozwijają, lista notatek jedzie w dół.
     Klik albo kółko myszy zatrzymuje, S = pauza / wznów. */
  const TOUR = { speed: +(new URLSearchParams(location.search).get('speed')) || 70, hold: 3000, end: 2000 };          // px na sekundę, ms na górze, ms na dole
  let tourRun = 0, tourAlive = false, tourPaused = false;
  function tourStop() { tourRun++; tourAlive = false; }
  function tour(which) {
    const id = ++tourRun; tourAlive = false; tourPaused = false;
    let main, extras = [], next = null;
    if (which === 'gh') { main = $('#gh .gh-view'); extras = [$('#gh .gh-tree'), $('#gh .gh-log')]; next = () => pane('ob'); }
    else { if (!$('#ob .ob-tree')) return; obGraph(); $$('#ob .ob-tree .d').forEach(d => d.classList.add('open')); main = $('#ob .ob-tree'); }
    if (!main) return;
    const max = el => el ? el.scrollHeight - el.clientHeight : 0;
    [main, ...extras].forEach(e => e && (e.scrollTop = 0));
    if (max(main) <= 0) { const alt = extras.find(e => max(e) > 0); if (alt) { extras = extras.filter(e => e !== alt).concat(main); main = alt; } }
    tourAlive = true;
    let pos = 0, last = 0, endAt = 0;
    const start = performance.now() + TOUR.hold;
    const frame = now => {
      if (id !== tourRun) return;
      if (tourPaused || now < start) { last = now; return requestAnimationFrame(frame); }
      const dt = Math.min(100, now - (last || now)) / 1000; last = now;
      const m = max(main);
      if (pos < m) {
        pos = Math.min(m, pos + TOUR.speed * dt); main.scrollTop = pos;
        const p = m ? pos / m : 1; extras.forEach(e => e && (e.scrollTop = p * max(e)));
      } else {
        endAt = endAt || now;
        if (!next) { tourAlive = false; return; }
        if (now - endAt > TOUR.end) { tourAlive = false; next(); return; }
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  /* ręczne przewinięcie albo klik = koniec automatu (operator przejmuje) */
  ['wheel', 'mousedown', 'touchstart'].forEach(ev => $('#work .panes').addEventListener(ev, e => { if (!e.button || ev !== 'mousedown') tourStop(); }, { passive: true }));
  $$('.switch [data-pane]').forEach(b => b.addEventListener('click', () => pane(b.dataset.pane)));

  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  }

  /* prawdziwa aplikacja Obsidian z vaultem hackathon-krasnik (obsidian://) */
  function openObsidian() {
    const a = document.createElement('a'); a.href = 'obsidian://open?vault=' + encodeURIComponent(OB_VAULT); a.click();
  }
  const OB_VAULT = 'hackathon-krasnik';
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName)) return;
    const k = e.key;
    const map = {
      ArrowRight: () => step(1), ' ': () => step(1), PageDown: () => step(1), Enter: () => step(1),
      ArrowLeft: () => step(-1), PageUp: () => step(-1), Backspace: () => step(-1),
      Tab: () => scene === 'work' ? pane() : (go('work')),
      '1': () => go('intro'), '2': () => go('work'), '3': () => go('demo'),
      f: fullscreen, F: fullscreen,
      g: () => { go('work'); pane('gh'); }, G: () => { go('work'); pane('gh'); },
      o: openObsidian, O: openObsidian,
      s: () => { if (scene !== 'work') return; if (tourAlive) tourPaused = !tourPaused; else tour(B.dataset.pane); },
      S: () => { if (scene !== 'work') return; if (tourAlive) tourPaused = !tourPaused; else tour(B.dataset.pane); },
      h: () => { $('#help').hidden = !$('#help').hidden; }, '?': () => { $('#help').hidden = !$('#help').hidden; },
      Escape: () => { $('#help').hidden = true; if (scene === 'work' && B.dataset.pane === 'ob' && B.dataset.ob === 'note') obGraph(); },
    };
    if (map[k]) { e.preventDefault(); map[k](); }
  }
  addEventListener('keydown', onKey);
  /* boczne przyciski myszy (jak w skrypcie pitchu): przedni = dalej, tylny = przełącz GitHub/Obsidian */
  const side = e => { if (e.button === 3 || e.button === 4) { e.preventDefault(); return true; } };
  addEventListener('mousedown', side);
  addEventListener('mouseup', e => { if (!side(e)) return; if (e.button === 4) step(1); else if (scene === 'work') pane(); else step(-1); });

  /* ======================================================== GitHub */
  const ICON = {
    dir: '<svg viewBox="0 0 16 16"><path d="M1.75 1A1.75 1.75 0 0 0 0 2.75v10.5C0 14.22.78 15 1.75 15h12.5A1.75 1.75 0 0 0 16 13.25v-8.5A1.75 1.75 0 0 0 14.25 3H7.5a.25.25 0 0 1-.2-.1l-.9-1.2C6.07 1.26 5.55 1 5 1H1.75Z"/></svg>',
    file: '<svg viewBox="0 0 16 16"><path d="M2 1.75C2 .78 2.78 0 3.75 0h6.59c.46 0 .9.18 1.23.51l2.92 2.92c.33.33.51.77.51 1.23v9.59A1.75 1.75 0 0 1 13.25 16h-9.5A1.75 1.75 0 0 1 2 14.25Zm1.75-.25a.25.25 0 0 0-.25.25v12.5c0 .14.11.25.25.25h9.5a.25.25 0 0 0 .25-.25V6h-2.75A1.75 1.75 0 0 1 9 4.25V1.5Zm6.75.06V4.25c0 .14.11.25.25.25h2.69Z"/></svg>',
  };
  const R = window.REPO;
  let ghBranch = R ? R.default : null, ghFile = null;
  const kb = n => n < 1024 ? n + ' B' : (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';

  function ghRender() {
    const el = $('#gh');
    if (!R) { el.innerHTML = '<div class="gh-empty">Brak data/repo.js · uruchom <code>python3 show/build_data.py</code></div>'; return; }
    const owner = R.url.split('/').slice(-2);
    const names = Object.keys(R.branches).sort((a, b) => (b === R.default) - (a === R.default) || a.localeCompare(b));
    const total = names.reduce((a, b) => a + R.branches[b].files.length, 0);
    el.innerHTML = `
      <div class="gh-top">${ICON_GH}<div class="gh-repo"><a>${esc(owner[0])}</a> / <b>${esc(owner[1])}</b></div><span class="gh-badge">Public</span>
        <div class="gh-stats"><span><b>${names.length}</b> gałęzi</span><span><b>${R.branches[ghBranch].count}</b> commitów na <b>${esc(ghBranch)}</b></span><span><b>${total}</b> plików razem</span></div></div>
      <div class="gh-bar"><span class="lbl">Gałąź</span>${names.map(n => `<button class="gh-br${n === ghBranch ? ' on' : ''}" data-br="${esc(n)}">${esc(n)}</button>`).join('')}</div>
      <div class="gh-main"><div class="gh-tree"></div><div class="gh-view"></div><div class="gh-log"></div></div>`;
    $$('.gh-br', el).forEach(b => b.addEventListener('click', () => { ghBranch = b.dataset.br; ghFile = null; ghRender(); }));
    const br = R.branches[ghBranch];
    /* drzewo plików */
    const root = {};
    br.files.forEach(f => { let n = root; const parts = f.path.split('/'); parts.slice(0, -1).forEach(p => n = (n[p + '/'] = n[p + '/'] || {})); n[parts[parts.length - 1]] = f; });
    const tree = (node, depth, prefix) => Object.keys(node).sort((a, b) => (b.endsWith('/') - a.endsWith('/')) || a.localeCompare(b)).map(k => {
      const pad = `style="padding-left:${14 + depth * 16}px"`;
      if (k.endsWith('/')) {
        const path = prefix + k, closed = /vendor\/|node_modules\//.test(path) || depth > 2;
        return `<div class="d" data-dir="${esc(path)}" ${pad}>${ICON.dir}${esc(k.slice(0, -1))}</div><div class="kids"${closed ? ' hidden' : ''}>${tree(node[k], depth + 1, path)}</div>`;
      }
      const f = node[k];
      return `<div class="f${ghFile === f.path ? ' on' : ''}" data-f="${esc(f.path)}" ${pad}>${ICON.file}${esc(k)}<span class="sz">${kb(f.size)}</span></div>`;
    }).join('');
    $('.gh-tree', el).innerHTML = tree(root, 0, '');
    $('.gh-tree', el).addEventListener('click', e => {
      const d = e.target.closest('.d'); if (d) { d.nextElementSibling.hidden = !d.nextElementSibling.hidden; return; }
      const f = e.target.closest('.f'); if (f) { ghFile = f.dataset.f; $$('.gh-tree .f', el).forEach(x => x.classList.toggle('on', x === f)); ghShow(); }
    });
    $('.gh-log', el).innerHTML = `<h3>Ostatnie commity · ${esc(ghBranch)}</h3>` + br.commits.map(c =>
      `<div class="gh-c"><div class="msg">${esc(c.msg)}</div><div class="meta"><code>${esc(c.sha)}</code> · ${esc(c.author)} · ${esc(c.date)}</div></div>`).join('');
    if (!ghFile) { const rd = br.files.map(f => f.path).filter(p => /(^|\/)README\.md$/i.test(p)).sort((a, b) => a.split('/').length - b.split('/').length);
      ghFile = rd.find(p => p.includes('/')) && br.files.length > 3 ? rd.find(p => p.includes('/')) : rd[0] || null; }
    $$('.gh-tree .f', el).forEach(x => x.classList.toggle('on', x.dataset.f === ghFile));
    ghShow();
  }
  function ghShow() {
    const view = $('#gh .gh-view'), f = R.branches[ghBranch].files.find(x => x.path === ghFile);
    if (!f) { view.innerHTML = '<div class="gh-empty">Wybierz plik po lewej</div>'; return; }
    const src = R.blobs[f.sha];
    let body;
    if (src == null) body = `<div class="gh-empty">${kb(f.size)} · plik binarny albo biblioteka – pomijamy podgląd</div>`;
    else if (/\.md$/i.test(f.path)) body = `<div class="gh-readme"><div class="md">${MD.render(src, { props: false })}</div></div>`;
    else { const lines = src.split('\n'); body = `<pre class="gh-code">${lines.slice(0, 4000).map(l => `<span>${esc(l) || ' '}</span>`).join('')}</pre>`; }
    view.innerHTML = `<div class="gh-file"><div class="gh-fh">${esc(f.path)}<span>${src != null ? src.split('\n').length + ' linii · ' : ''}${kb(f.size)}</span></div>${body}</div>`;
    view.scrollTop = 0;
  }
  const ICON_GH = $('.switch [data-pane="gh"] svg').outerHTML;

  /* ======================================================== Obsidian */
  const V = window.VAULT;
  const notes = V ? V.notes.map(n => ({ ...n, name: n.path.split('/').pop().replace(/\.md$/, ''), folder: n.path.includes('/') ? n.path.split('/')[0] : '' })) : [];
  const byName = new Map(notes.map(n => [n.name.toLowerCase(), n]));
  notes.forEach(n => {
    n.out = new Set();
    for (const m of n.text.matchAll(/\[\[([^\]|#]+)/g)) { const t = byName.get(m[1].trim().toLowerCase()); if (t && t !== n) n.out.add(t); }
  });
  notes.forEach(n => { n.inn = notes.filter(o => o.out.has(n)); n.deg = n.out.size + n.inn.length; });
  const FOLDERS = [...new Set(notes.map(n => n.folder))].sort();
  const PALETTE = ['#a882ff', '#4fb0c6', '#e5a052', '#69c37a', '#e06c8a', '#6c8ef0', '#d4c45a', '#56c2a6', '#c084d8', '#8fa3b8', '#e08a5a', '#7bc0e8', '#b8d46a', '#9b9b9b', '#f08cb0', '#5fd4c0'];
  const colorOf = f => f === '' ? '#dadada' : PALETTE[FOLDERS.filter(x => x).indexOf(f) % PALETTE.length];
  let current = null;

  function obRender() {
    const el = $('#ob');
    if (!V) { el.innerHTML = '<div class="gh-empty" style="grid-column:1/-1">Brak data/vault.js · wgraj vault do show/vault i uruchom <code>python3 show/build_data.py</code></div>'; return; }
    el.innerHTML = `
      <div class="ob-rib">
        <button data-act="files" title="Pliki"><svg viewBox="0 0 24 24"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/></svg></button>
        <button data-act="graph" title="Widok grafu"><svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg></button>
        <button data-act="start" title="Start"><svg viewBox="0 0 24 24"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/></svg></button>
      </div>
      <div class="ob-side"><div class="ob-vault">${esc(V.name)}<span>${notes.length} notatek</span></div><div class="ob-tree"></div></div>
      <div class="ob-main"><div class="ob-tabs"><div class="ob-tab on" id="obTab"></div></div>
        <div class="ob-body"><div class="ob-graph"><canvas></canvas><div class="ob-legend"></div></div><div class="ob-note"></div></div></div>`;
    /* drzewo */
    const root = {};
    notes.forEach(n => { let node = root; const parts = n.path.split('/'); parts.slice(0, -1).forEach(p => node = (node[p + '/'] = node[p + '/'] || {})); node[parts[parts.length - 1]] = n; });
    const tree = node => Object.keys(node).sort((a, b) => (b.endsWith('/') - a.endsWith('/')) || a.localeCompare(b, 'pl')).map(k =>
      k.endsWith('/') ? `<div class="d">${esc(k.slice(0, -1))}</div><div class="kids">${tree(node[k])}</div>`
        : `<div class="f" data-n="${esc(node[k].path)}">${esc(node[k].name)}</div>`).join('');
    $('.ob-tree', el).innerHTML = tree(root);
    $('.ob-tree', el).addEventListener('click', e => {
      const d = e.target.closest('.d'); if (d) { d.classList.toggle('open'); return; }
      const f = e.target.closest('.f'); if (f) obOpen(notes.find(n => n.path === f.dataset.n));
    });
    $('.ob-rib', el).addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.act === 'graph') obGraph();
      if (b.dataset.act === 'start') obOpen(notes.find(n => /Start$/.test(n.name)) || notes[0]);
      if (b.dataset.act === 'files') $$('.ob-tree .d', el).forEach(d => d.classList.toggle('open', !$$('.ob-tree .d.open', el).length));
    });
    $('.ob-note', el).addEventListener('click', e => { const w = e.target.closest('.md-wl[data-to]'); if (w) obOpen(byName.get(w.dataset.to)); });
    const used = FOLDERS.filter(f => f && notes.some(n => n.folder === f)).slice(0, 14);
    $('.ob-legend', el).innerHTML = used.map(f => `<div><i style="background:${colorOf(f)}"></i>${esc(f)}</div>`).join('');
    graph.mount($('.ob-graph canvas', el));
    obGraph();
  }
  function obGraph() {
    current = null; B.dataset.ob = 'graph';
    $('#obTab').textContent = 'Widok grafu';
    $$('#ob .ob-rib button').forEach(b => b.classList.toggle('on', b.dataset.act === 'graph'));
    $$('#ob .ob-tree .f').forEach(f => f.classList.remove('on'));
    graph.kick();
  }
  function obOpen(n) {
    if (!n) return;
    current = n; B.dataset.ob = 'note';
    $('#obTab').textContent = n.name;
    $$('#ob .ob-rib button').forEach(b => b.classList.toggle('on', b.dataset.act === 'start' && /Start$/.test(n.name)));
    const link = (t, label) => {
      const target = byName.get(t.toLowerCase());
      return target ? `<span class="md-wl" data-to="${esc(target.name.toLowerCase())}">${label}</span>` : `<span class="md-wl x">${label}</span>`;
    };
    const back = n.inn.length ? `<div class="ob-back"><b>Linkują tutaj (${n.inn.length})</b>${n.inn.map(o => `<span class="md-wl" data-to="${esc(o.name.toLowerCase())}">${esc(o.name)}</span>`).join('')}</div>` : '';
    const note = $('#ob .ob-note');
    const firstH1 = (/^(?:---[\s\S]*?---\s*)?#\s+(.+)$/m.exec(n.text) || [])[1] || '';
    const dupe = firstH1.trim().toLowerCase().startsWith(n.name.replace(/^\W+/u, '').toLowerCase());
    note.innerHTML = `${dupe ? '' : `<div class="ob-title">${esc(n.name)}</div>`}<div class="md">${MD.render(n.text, { link, tags: true })}</div>${back}`;
    note.scrollTop = 0;
    /* zaznacz w drzewie i rozwiń foldery */
    $$('#ob .ob-tree .f').forEach(f => {
      const on = f.dataset.n === n.path; f.classList.toggle('on', on);
      if (on) { let p = f.parentElement; while (p && p.classList.contains('kids')) { p.previousElementSibling.classList.add('open'); p = p.parentElement; } f.scrollIntoView({ block: 'nearest' }); }
    });
  }

  /* graf: prosta symulacja sił na canvasie, jak „Graph view” w Obsidianie */
  const graph = (function () {
    let cv, ctx, W = 0, H = 0, dpr = 1, raf = 0, alpha = 1, hover = null, drag = null, panning = null, moved = false;
    const cam = { x: 0, y: 0, k: 1, auto: true }, FONT = getComputedStyle(document.body).fontFamily;
    const N = notes.map((n, i) => {
      const a = i * 2.399963, r = 18 * Math.sqrt(i + 1);
      return { n, x: Math.cos(a) * r, y: Math.sin(a) * r, vx: 0, vy: 0, r: 3.2 + Math.sqrt(n.deg) * 1.7, c: colorOf(n.folder) };
    });
    const idx = new Map(N.map(d => [d.n, d]));
    const E = []; N.forEach(d => d.n.out.forEach(t => E.push([d, idx.get(t)])));
    const nb = new Map(N.map(d => [d, new Set()])); E.forEach(([a, b]) => { nb.get(a).add(b); nb.get(b).add(a); });

    function tick() {
      const k = alpha;
      for (let i = 0; i < N.length; i++) {
        const a = N[i];
        for (let j = i + 1; j < N.length; j++) {
          const b = N[j]; let dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy || .01;
          if (d2 > 160000) continue;
          const f = 1500 / d2 * k; dx *= f; dy *= f; a.vx -= dx; a.vy -= dy; b.vx += dx; b.vy += dy;
        }
        a.vx -= a.x * .006 * k; a.vy -= a.y * .006 * k;
      }
      E.forEach(([a, b]) => { const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, f = (d - 90) * .02 * k; a.vx += dx / d * f; a.vy += dy / d * f; b.vx -= dx / d * f; b.vy -= dy / d * f; });
      N.forEach(d => { if (d === drag) { d.vx = d.vy = 0; return; } d.vx *= .82; d.vy *= .82; d.x += d.vx; d.y += d.vy; });
      alpha = Math.max(alpha * .992, drag ? .3 : 0);
    }
    function fit() {
      if (!N.length) return;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      N.forEach(d => { x0 = Math.min(x0, d.x); y0 = Math.min(y0, d.y); x1 = Math.max(x1, d.x); y1 = Math.max(y1, d.y); });
      const k = Math.min(W / (x1 - x0 + 160), H / (y1 - y0 + 120), 2.2);
      cam.x += ((x0 + x1) / 2 - cam.x) * .08; cam.y += ((y0 + y1) / 2 - cam.y) * .08; cam.k += (k - cam.k) * .08;
    }
    const toScreen = d => [(d.x - cam.x) * cam.k + W / 2, (d.y - cam.y) * cam.k + H / 2];
    const toWorld = (sx, sy) => [(sx - W / 2) / cam.k + cam.x, (sy - H / 2) / cam.k + cam.y];
    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      const hi = hover ? nb.get(hover) : null;
      ctx.lineWidth = 1;
      E.forEach(([a, b]) => {
        const on = hover && (a === hover || b === hover);
        ctx.strokeStyle = on ? 'rgba(168,130,255,.9)' : hover ? 'rgba(255,255,255,.05)' : 'rgba(255,255,255,.14)';
        const [ax, ay] = toScreen(a), [bx, by] = toScreen(b); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      });
      const labels = [];
      N.forEach(d => {
        const [x, y] = toScreen(d), dim = hover && d !== hover && !hi.has(d), r = d.r * Math.max(.7, Math.min(cam.k, 1.6));
        ctx.globalAlpha = dim ? .18 : 1; ctx.fillStyle = d === hover ? '#a882ff' : d.c;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
        if (d === hover || (hi && hi.has(d)) || (!hover && (d.n.deg >= 4 || cam.k > 1.35))) labels.push([d, x, y + r + 14]);
      });
      /* etykiety: najpierw najważniejsze, bez nakładania się */
      ctx.textAlign = 'center'; const boxes = [];
      labels.sort((a, b) => (b[0] === hover) - (a[0] === hover) || b[0].n.deg - a[0].n.deg).forEach(([d, x, y]) => {
        const big = d === hover, t = d.n.name.length > 34 ? d.n.name.slice(0, 32) + '…' : d.n.name;
        ctx.font = `${big ? 600 : 400} ${big ? 15 : 12.5}px ${FONT}`;
        const w = ctx.measureText(t).width, bx = [x - w / 2 - 3, y - 12, x + w / 2 + 3, y + 4];
        if (!big && boxes.some(o => bx[0] < o[2] && bx[2] > o[0] && bx[1] < o[3] && bx[3] > o[1])) return;
        boxes.push(bx); ctx.globalAlpha = big ? 1 : .85; ctx.fillStyle = big ? '#fff' : '#d6d6d6'; ctx.fillText(t, x, y);
      });
      ctx.globalAlpha = 1;
    }
    function loop() {
      raf = 0;
      if (!cv || !cv.offsetParent) return;
      if (alpha > .004 || drag) tick();
      if (cam.auto) fit();
      draw();
      if (alpha > .004 || drag || cam.auto) raf = requestAnimationFrame(loop);
    }
    function size() { if (!cv) return; dpr = devicePixelRatio || 1; W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; }
    function pick(e) {
      const r = cv.getBoundingClientRect(), [wx, wy] = toWorld(e.clientX - r.left, e.clientY - r.top);
      let best = null, bd = 1e9; N.forEach(d => { const dd = Math.hypot(d.x - wx, d.y - wy); if (dd < bd) { bd = dd; best = d; } });
      return bd * cam.k < Math.max(10, best ? best.r * cam.k + 6 : 0) ? best : null;
    }
    const wake = () => { if (!raf) raf = requestAnimationFrame(loop); };
    return {
      mount(c) {
        cv = c; ctx = cv.getContext('2d'); size();
        for (let i = 0; i < 260; i++) tick();                 // układ gotowy od razu, potem tylko „oddycha”
        alpha = .5; cam.k = .6; for (let i = 0; i < 60; i++) fit(); new ResizeObserver(() => { size(); wake(); }).observe(cv);
        cv.addEventListener('mousemove', e => {
          if (drag) { const r = cv.getBoundingClientRect(); [drag.x, drag.y] = toWorld(e.clientX - r.left, e.clientY - r.top); moved = true; alpha = Math.max(alpha, .3); wake(); return; }
          if (panning) { cam.x -= (e.clientX - panning[0]) / cam.k; cam.y -= (e.clientY - panning[1]) / cam.k; panning = [e.clientX, e.clientY]; moved = true; wake(); return; }
          const h = pick(e); if (h !== hover) { hover = h; wake(); }
        });
        cv.addEventListener('mouseleave', () => { hover = null; wake(); });
        cv.addEventListener('mousedown', e => { if (e.button) return; moved = false; cam.auto = false; const p = pick(e); if (p) drag = p; else panning = [e.clientX, e.clientY]; });
        addEventListener('mouseup', e => { if (e.button) return; const d = drag; drag = null; panning = null; if (d && !moved) obOpen(d.n); });
        cv.addEventListener('wheel', e => {
          e.preventDefault(); cam.auto = false;
          const r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top, [wx, wy] = toWorld(sx, sy);
          cam.k = Math.max(.2, Math.min(5, cam.k * Math.exp(-e.deltaY * .0015)));
          cam.x = wx - (sx - W / 2) / cam.k; cam.y = wy - (sy - H / 2) / cam.k; wake();
        }, { passive: false });
        cv.addEventListener('dblclick', () => { cam.auto = true; wake(); });
      },
      /* przy pokazaniu grafu: lekki „oddech” układu i dopasowanie kadru */
      kick() { if (!cv) return; requestAnimationFrame(() => { size(); alpha = Math.max(alpha, .35); cam.auto = true; wake(); setTimeout(() => { cam.auto = false; }, 3500); }); },
    };
  })();

  /* ======================================================== autopilot */
  const frame = $('#site');
  frame.src = SITE;                                   // ładujemy od razu (w tle), żeby przejście było natychmiastowe
  frame.addEventListener('load', () => {
    if (scene !== 'demo') { frame.blur(); window.focus(); }   // strona w tle nie zabiera klawiatury planszy
    try {
      frame.contentWindow.addEventListener('keydown', e => {
        if (e.key === 'Backspace' || e.key === 'PageUp' || (e.ctrlKey && e.key === 'Home')) { e.preventDefault(); e.stopPropagation(); go('work'); window.focus(); }
      }, true);
    } catch (_) { /* inna domena (otwarte z pliku): brak skrótu powrotu */ }
  });
  /* koniec przejścia → po 4 s sam pokazuje końcowy kod QR strony (PREZ.qr z prezentacja.js) */
  const QR_AFTER = 4000, AP_MODE = new URLSearchParams(location.search).get('apmode') || 'pokaz';
  let qrWatch = null;
  function watchEnd() {
    clearInterval(qrWatch);
    let endAt = 0;
    qrWatch = setInterval(() => {
      if (scene !== 'demo') return clearInterval(qrWatch);
      let w = null; try { w = frame.contentWindow; } catch (_) { return; }
      const hud = w && w.document.getElementById('apHud');
      if (!endAt && hud && /koniec/.test(hud.textContent)) endAt = Date.now();
      if (endAt && Date.now() - endAt >= QR_AFTER) {
        clearInterval(qrWatch);
        try { w.PREZ && w.PREZ.qr(); hud.classList.remove('on'); } catch (_) {}
      }
    }, 300);
  }
  function autopilot(on) {
    if (on) watchEnd(); else clearInterval(qrWatch);
    let ap = null;
    try { ap = frame.contentWindow.AUTOPLAY; } catch (_) {}
    if (!on) { if (ap) ap.stop(); window.focus(); return; }
    frame.focus();
    try { frame.contentWindow.focus(); } catch (_) {}
    const note = $('#demoNote');
    if (ap) { note.hidden = true; ap.start(AP_MODE); }
    else {
      note.hidden = false;
      note.textContent = viaServer ? 'Strona jeszcze się ładuje… autopilot: Caps Lock + A'
        : 'Otwarte z pliku: autopilot działa tylko przez python3 show/serve.py. Ręcznie: przedni przycisk myszy / strzałka w prawo.';
      if (viaServer) {
        const t0 = Date.now(), iv = setInterval(() => {
          let a = null; try { a = frame.contentWindow.AUTOPLAY; } catch (_) {}
          if (a && scene === 'demo') { clearInterval(iv); note.hidden = true; a.start(AP_MODE); }
          if (Date.now() - t0 > 15000 || scene !== 'demo') clearInterval(iv);
        }, 300);
      } else setTimeout(() => { note.hidden = true; }, 6000);
    }
  }

  /* ======================================================== zegar 10 min
     Rusza przy pierwszym klawiszu / kliknięciu operatora, odlicza do 0:00, potem liczy nadwyżkę na czerwono.
     T = wyzeruj (ruszy znowu przy następnej akcji). */
  const LIMIT = 10 * 60, clock = $('#clock');
  let t0 = null;
  const clockStart = () => { if (t0 === null) t0 = Date.now(); };
  const mmss = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  function clockTick() {
    const el = t0 === null ? 0 : (Date.now() - t0) / 1000, left = LIMIT - el;
    clock.querySelector('b').textContent = left >= 0 ? mmss(Math.ceil(left)) : '+' + mmss(-left);
    clock.className = t0 === null ? 'idle' : left < 0 ? 'over' : left <= 60 ? 'crit' : left <= 120 ? 'warn' : '';
  }
  setInterval(clockTick, 250); clockTick();
  addEventListener('keydown', e => { if (e.key === 't' || e.key === 'T') { t0 = null; clockTick(); return; } clockStart(); }, true);
  addEventListener('mousedown', clockStart, true);
  frame.addEventListener('load', () => { try { frame.contentWindow.addEventListener('keydown', clockStart, true); frame.contentWindow.addEventListener('mousedown', clockStart, true); } catch (_) {} });

  /* ======================================================== start */
  if (/[?&]debug/.test(location.search)) addEventListener('error', e => {
    const d = document.createElement('pre'); d.style.cssText = 'position:fixed;z-index:99;left:8px;top:8px;background:#b3261e;color:#fff;padding:8px;font:12px monospace;max-width:90vw;white-space:pre-wrap';
    d.textContent = e.message + ' @ ' + e.filename + ':' + e.lineno; document.body.appendChild(d);
  });
  $('#openOb').addEventListener('click', openObsidian);
  ghRender();
  obRender();
  /* #work-gh, #work-ob, #work-ob/Nazwa notatki, #demo */
  const [h, sub] = decodeURIComponent(location.hash.slice(1)).split(/-(.*)/s);
  if (SCENES.includes(h) && h !== 'intro') {
    if (h === 'work' && sub) { const [p, n] = sub.split('/'); pane(p === 'ob' ? 'ob' : 'gh'); if (n) obOpen(byName.get(n.toLowerCase())); }
    go(h);
  }
})();
