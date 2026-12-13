/* Autopilot prezentacji (KRAS/HACK, pitch 10 min): strona sama przechodzi przez wszystkie funkcje w trybie prezentacji.
   Czas autopilota: ok. 6 min, zgrany ze skryptem pitchu (część demo 1:40–7:40, potem wdrożenie na ekranie Zakupy i QR).

   Start:  ?autoplay            – wersja na pokaz, ok. 6 min, kończy na „Wspólnych zakupach” (QR: strzałka w prawo / przedni przycisk)
           ?autoplay=petla      – wersja 6 min w kółko, z QR na końcu (stoisko, drugi ekran)
           ?autoplay=szybko     – skrót ok. 2,5 min z QR na końcu
           Caps Lock + A        – start wersji na pokaz na dowolnym ekranie
   W trakcie: P = pauza / wznów (np. pytanie z sali), N = następny etap, Esc = stop.
   Wymaga prezentacja.js (window.PREZ) i app.js. Dane demo są resetowane na starcie. */
(function () {
  'use strict';
  if (!window.PREZ) return;
  let run = 0, paused = false, pausedAt = 0, pausedTotal = 0, skip = false, running = false;
  const alive = id => id === run;
  /* czekanie z obsługą pauzy i pominięcia etapu */
  async function wait(ms) { let left = ms; while (left > 0) { await new Promise(r => setTimeout(r, Math.min(left, 100))); if (skip) return; if (!paused) left -= 100; } }
  async function holdWhilePaused() { while (paused) await new Promise(r => setTimeout(r, 100)); }

  const css = document.createElement('style');
  css.textContent = `
  #apCap{position:fixed;left:50%;bottom:58px;transform:translate(-50%,20px);z-index:2147483003;max-width:min(780px,92vw);
    background:rgba(15,40,29,.92);color:#fff;border-radius:16px;padding:12px 20px 14px;box-shadow:0 12px 40px rgba(0,0,0,.28);
    font:500 15px/1.4 system-ui,sans-serif;opacity:0;transition:opacity .35s,transform .35s;pointer-events:none;text-align:center}
  #apCap.on{opacity:1;transform:translate(-50%,0)}
  #apCap b{display:block;font-size:20px;font-weight:750;margin-bottom:2px;color:#bff0d3}
  #apBar{position:fixed;left:0;top:0;height:4px;z-index:2147483004;background:#3fbf7f;width:0;transition:width 1s linear;pointer-events:none}
  #apHud{position:fixed;right:14px;bottom:14px;z-index:2147483004;background:rgba(15,40,29,.78);color:#dff5e8;border-radius:12px;padding:6px 11px;
    font:600 12.5px system-ui,sans-serif;pointer-events:none;display:none;font-variant-numeric:tabular-nums}
  #apHud.on{display:block}#apHud.p{background:#b3261e;color:#fff}
  #apIntro{position:fixed;inset:0;z-index:2147483005;display:none;align-items:center;justify-content:center;flex-direction:column;gap:14px;text-align:center;
    background:linear-gradient(135deg,#1f6b4a,#0f3a27);color:#fff;font-family:system-ui,sans-serif}
  #apIntro.on{display:flex;animation:apIn .6s ease}
  #apIntro h1{font-size:clamp(34px,6vw,64px);margin:0;color:#fff;letter-spacing:-.5px}
  #apIntro p{font-size:clamp(16px,2.2vw,24px);margin:0;opacity:.9;max-width:900px}
  #apIntro .chips{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;max-width:900px;margin-top:10px}
  #apIntro .chips span{background:rgba(255,255,255,.14);border-radius:20px;padding:7px 14px;font-size:15px;opacity:0;animation:apChip .4s ease forwards}
  @media (min-width:761px){.msearch{display:none!important}}
  @keyframes apIn{from{opacity:0;transform:scale(1.03)}to{opacity:1;transform:none}}
  @keyframes apChip{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}`;
  document.head.appendChild(css);
  const cap = document.createElement('div'); cap.id = 'apCap';
  const bar = document.createElement('div'); bar.id = 'apBar';
  const hud = document.createElement('div'); hud.id = 'apHud';
  const intro = document.createElement('div'); intro.id = 'apIntro';
  document.body.append(cap, bar, hud, intro);

  function caption(title, text) { cap.innerHTML = `<b>${esc(title)}</b>${esc(text || '')}`; cap.classList.add('on'); }
  const hideCap = () => cap.classList.remove('on');
  const mmss = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

  /* czekaj, aż autouzupełnianie skończy pisać */
  async function idle(id, max = 25000) { const t0 = Date.now(); await wait(250); while (alive(id) && !skip && penBusy && Date.now() - t0 < max) await wait(120); }
  /* „pióro” = to samo co tylny przycisk myszy */
  async function press(id) { if (!alive(id) || skip) return; await holdWhilePaused(); if (typeof pen === 'function' || $('#modal').classList.contains('on') || $('[data-primary]:not([disabled])')) { penPress(); await idle(id); } }
  /* płynne przewinięcie w dół i z powrotem */
  async function tour(id, ms = 3200) {
    const max = document.documentElement.scrollHeight - innerHeight;
    if (max < 80) { await wait(Math.min(ms, 1500)); return; }
    const dur = Math.max(ms, 900 + max * 2.2); let el = 0, last = performance.now();
    while (alive(id) && !skip) {
      const now = performance.now(); if (!paused) el += now - last; last = now;
      const t = Math.min(1, el / dur), e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      scrollTo(0, max * e); if (t >= 1) break; await new Promise(r => requestAnimationFrame(r));
    }
    await wait(900); if (alive(id)) scrollTo({ top: 0, behavior: 'smooth' }); await wait(700);
  }
  /* czekaj na odpowiedź asystenta AI */
  async function aiWait(id, ms = 12000) {
    const t0 = Date.now(); await wait(1200);
    while (alive(id) && !skip && Date.now() - t0 < ms) { if (!$('.dots,.thinking,.typing,.spin,.loading,[data-busy]') && Date.now() - t0 > 3500) break; await wait(250); }
  }
  const scrollEl = sel => { const e = $(sel); if (e) e.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  const closeDrawer = () => { const d = $('#aiDrawer'); if (d) d.classList.remove('on'); };
  async function agentPaste(id, kind, text) {
    openAgentFor(kind); await wait(900); const inp = $('#aiIn'); if (!inp || !alive(id) || skip) return;
    await typeInto(inp, text, 11); await wait(500); $('#aiF').requestSubmit(); await aiWait(id, 15000); await wait(3000);
    const ok = [...document.querySelectorAll('#aiDrawer button')].reverse().find(b => /Zatwierdź/.test(b.textContent));
    if (ok && alive(id) && !skip) { ok.click(); await wait(2000); }
    closeDrawer();
  }
  async function go(id, href) {
    if (parseHash().path === href) return;
    if (href === '/panel') { location.hash = href; await wait(600); return; }
    await PREZ.next(); await wait(500); if (parseHash().path !== href) location.hash = href; await wait(400);
  }

  /* ---------- scenariusz: etapy z czasem (s) zgranym ze skryptem pitchu ---------- */
  /* [czas_s, etykieta, funkcja] – czas to budżet etapu; nadwyżka = ekran stoi, narrator mówi */
  const REG_HINTS = ['Dane z rejestru po NIP. Firma fikcyjna, konto nie trafia do żadnej bazy.', 'Realizacje: firma wrzuca plik z Excela, Agent czyta, co i dla kogo robiła.', 'Kompetencje firmy', 'Maszyny i ile mają wolnych mocy. Tej informacji dziś nie ma nigdzie.', 'Podsumowanie, zgoda i konto gotowe.'];
  const STAGES = [
    [50, 'Rejestracja w minutę', async id => {
      caption('Kraśnik Razem', 'Firmy w minutę pokazują, co mają wolne. Agent AI składa z nich łańcuchy dostaw.' + (window.A11Y && A11Y.kontakt.tel ? ' Kto woli, dzwoni: ' + A11Y.kontakt.tel + '.' : '')); await wait(5000);
      caption('Rejestracja w minutę', 'Wpisujesz NIP, a asystent uzupełnia resztę.'); await PREZ.next(); await wait(1500);
      for (let g = 0; alive(id) && !skip && !st.me && g < 30; g++) {
        await holdWhilePaused();
        if (parseHash().path !== '/rejestracja') { location.hash = '/rejestracja'; await wait(600); continue; }
        const step = reg ? reg.step : 0;
        caption('Rejestracja · krok ' + (step + 1) + ' z 5', REG_HINTS[step] || '');
        if (typeof pen === 'function') { await press(id); await wait(2600); continue; }
        const nb = $('#nextBtn:not([disabled])'); if (nb) { nb.click(); await wait(1500); continue; }
        await PREZ.next(); await wait(1000);
      }
      caption('Konto gotowe', 'Cała rejestracja zajmuje około minuty.');
    }],
    [32, 'Panel', async id => {
      await go(id, '/panel'); await wait(2500); caption('Panel firmy', 'Zaraz po rejestracji: zlecenia dopasowane do maszyn, wolnych mocy i odległości.'); await wait(4000); await tour(id, 11000);
    }],
    [40, 'Giełda zleceń', async id => {
      await go(id, '/gielda'); caption('Giełda zleceń', 'Każde zlecenie ma procent dopasowania i kilometry.'); await wait(4500);
      caption('Analiza AI', 'Agent wyjaśnia, dlaczego to zlecenie się opłaca i co trzeba zrobić.'); await press(id); await aiWait(id); await wait(9000); closeModal();
      const t = $$('a,button').find(b => /oferty firm/i.test(b.textContent));
      if (t && alive(id) && !skip) { caption('Oferty firm', 'Firma nie szuka, tylko mówi, co może dać innym, np. wolną linię rozlewniczą od stycznia.'); t.click(); await wait(2500); await tour(id, 6000); }
    }],
    [45, 'Nowe zapotrzebowanie', async id => {
      await go(id, '/zapotrzebowanie/nowe'); caption('Zapotrzebowanie z pomocą AI', 'Firma czegoś potrzebuje. Nie wypełnia długich formularzy.'); await wait(3500);
      caption('Asystent wypełnia formularz', 'Ilość, termin, częstotliwość dostaw, budżet.'); await press(id); await wait(4000);
      caption('Wysyłamy', 'Zapotrzebowanie trafia do „Moich zapotrzebowań”, a Agent szuka wykonawców w powiecie.'); await press(id); await wait(4000);
      caption('Agent złożył łańcuch dostaw', 'Rolnicy i przetwórnia z powiatu, trasy po drogach i brakująca maszyna. Pieniądze zostają w powiecie.'); await wait(4000); await tour(id, 9000);
    }],
    [15, 'Moje zapotrzebowania', async id => {
      await go(id, '/zapotrzebowania'); caption('Moje zapotrzebowania', 'Wszystkie potrzeby firmy w jednym miejscu, z wykonawcami znalezionymi przez Agenta.'); await wait(1500); await tour(id, 6000);
    }],
    [49, 'Gotowe rozwiązania', async id => {
      await go(id, '/rozwiazania'); caption('Gotowe rozwiązania', 'Gotowe łańcuchy współpracy: od pola i lasu, przez przetwórnię, do sklepu.'); await wait(5000); await tour(id, 5000);
      caption('Owoc z powiatu w słoiku i w bułce', 'Rolnicy, przetwórnia, piekarnia. Platforma sama dobiera konkretne firmy z sieci.'); await press(id); await wait(3000);
      caption('Wartość i kilometry', 'Ok. 48 tys. zł rocznie i ok. 380 km transportu mniej miesięcznie.'); await tour(id, 8000);
      caption('Analiza AI łańcucha', 'Jednym kliknięciem propozycja trafia do wszystkich firm z łańcucha.'); await press(id); await aiWait(id); await wait(6000); closeModal();
    }],
    [49, 'Brakujące ogniwa', async id => {
      await go(id, '/rozwoj'); caption('Brakujące ogniwa', 'Łańcuch się nie domyka, bo nikt w powiecie nie wykonuje jednego kroku pośrodku.'); await wait(4000);
      scrollEl('.rz-gap,.gap,[data-gap]'); await tour(id, 7000);
      caption('Przecieranie, mycie skrzynek, chłodnia, wywóz drewna', 'Gotowa lista nowych biznesów dla powiatu, policzona z danych.'); await wait(5000);
      caption('Asystent rozwoju', 'Podpowiada, czego firmie brakuje: jaka maszyna, jaki leasing, jakie uprawnienia.'); await press(id); await aiWait(id); await wait(8000); closeModal();
    }],
    [30, 'Baza kompetencji', async id => {
      await go(id, '/kompetencje'); caption('Baza kompetencji', 'Anonimowi specjaliści: spawacz, technolog, operator CNC. Firma może pożyczyć kompetencje.'); await wait(5000);
      caption('AI rozpisuje opis pracownika', 'Asystent sam usuwa imiona i telefony. Baza jest anonimowa.');
      await agentPaste(id, 'person', 'Marek, tel. 600 100 200, operator CNC, 11 lat w firmie. Programuje Fanuc i Heidenhain, czyta rysunek techniczny, pomiary 3D. Uprawnienia UDT na wózki i SEP do 1 kV. Od marca może brać zlecenia na pół etatu.');
    }],
    [25, 'Wspólne zakupy', async id => {
      await go(id, '/zakupy'); caption('Wspólne zakupy', 'Energia, palety, szkolenia BHP. Dwanaście firm kupuje prąd razem i oszczędza kilkanaście procent.'); await wait(4000);
      caption('Lista zakupów z notatki', 'Asystent dopisuje firmę do grup zakupowych albo zakłada nowe.');
      await agentPaste(id, 'group', 'palety EUR 200 szt. co miesiąc, folia stretch 40 rolek, prąd ok. 180 MWh rocznie, szkolenie BHP dla 12 osób');
    }],
    [25, 'Dostępność', async id => {
      if (!window.A11Y) { caption('Wdrożenie', 'Pilotaż: 3 miesiące, 20 firm z KCPiI, dwa łańcuchy: owocowy i drzewny.'); return; }
      const P = sel => document.querySelector('#a11yPanel ' + sel);
      caption('Dla każdego, także dla starszych', 'Przycisk „Dostępność”: większy tekst, wysoki kontrast, czytanie na głos.');
      A11Y.open(); await wait(2500);
      const big = P('[data-t="2"]'); if (big && alive(id) && !skip) { big.click(); await wait(2500); }
      const con = P('[data-k="contrast"]'); if (con && alive(id) && !skip) { caption('Wysoki kontrast', 'Dla osób słabowidzących. Ustawienia zostają zapamiętane na urządzeniu.'); con.click(); await wait(3000); }
      const rd = P('#a11ySay'); if (rd && alive(id) && !skip) { caption('Czytanie na głos', 'Strona sama przeczyta zlecenie albo formularz.'); rd.click(); await wait(5000); const sp = $('#a11yStop'); if (sp) sp.click(); await wait(500); }
      if (A11Y.kontakt.tel && alive(id) && !skip) {
        A11Y.open(); await wait(600); const tc = P('.telCard'); if (tc) tc.scrollIntoView({ behavior: 'smooth', block: 'center' });
        caption('Wolisz zadzwonić? ' + A11Y.kontakt.tel, 'Kto nie chce klikać, dzwoni. Konsultant założy konto i doda zapotrzebowanie za niego.'); await wait(5000);
      }
      const rs = P('#a11yReset') || (A11Y.open(), P('#a11yReset')); if (rs) { rs.click(); await wait(800); } A11Y.close();
      caption('Wdrożenie', 'Pilotaż: 3 miesiące, 20 firm z KCPiI, dwa łańcuchy: owocowy i drzewny.');
    }]
  ];
  const FEATURES = ['Rejestracja w minutę', 'Giełda zleceń', 'Analiza AI', 'Zapotrzebowania z AI', 'Gotowe łańcuchy', 'Brakujące ogniwa', 'Baza kompetencji', 'Wspólne zakupy', 'Dostępność i pomoc telefoniczna'];

  async function start(mode = 'pokaz') {
    const id = ++run; running = true; paused = false; pausedTotal = 0; skip = false;
    const quick = mode === 'szybko', total = STAGES.reduce((a, s) => a + s[0], 0);
    PREZ.on(true); closeModal(); closeDrawer(); const qr = $('#prezQR'); if (qr) qr.classList.remove('on');
    const t = st.ntfy; st = fresh(); st.ntfy = t; save(); reg = null; try { localStorage.removeItem('kr-dostepnosc'); window.A11Y && (A11Y.close(), ['text','contrast','space','font','links','focus','motion','clickread','slow'].forEach(k => A11Y.set(k, k === 'text' ? 0 : false))); } catch (e) {}
    location.hash = '/'; await wait(400);
    if (mode !== 'pokaz') {                                    // plansza tytułowa tylko w pętli / skrócie
      intro.innerHTML = `<h1>Kraśnik Razem</h1><p>Sieć współpracy firm z powiatu kraśnickiego. Agent AI składa z lokalnych firm łańcuchy dostaw.</p>
        <div class="chips">${FEATURES.map((f, i) => `<span style="animation-delay:${.5 + i * .18}s">${esc(f)}</span>`).join('')}</div>`;
      intro.classList.add('on'); await wait(4200); intro.classList.remove('on'); if (!alive(id)) return;
    }
    const t0 = Date.now(); let cum = 0;
    const elapsed = () => ((paused ? pausedAt : Date.now()) - t0 - pausedTotal) / 1000;
    const tick = setInterval(() => {
      if (!alive(id)) return clearInterval(tick);
      const e = elapsed();
      hud.textContent = (paused ? 'PAUZA · P = wznów · ' : '') + (quick ? mmss(e) : `${mmss(e)} / ${mmss(total)}`) + ' · ' + (hud.dataset.stage || '');
      hud.classList.toggle('p', paused); bar.style.width = quick ? '0' : Math.min(100, 100 * e / total).toFixed(1) + '%';
    }, 250);
    hud.classList.add('on');
    for (let i = 0; i < STAGES.length && alive(id); i++) {
      const [sec, label, act] = STAGES[i]; cum += sec; hud.dataset.stage = label; skip = false;
      try { await act(id); } catch (e) { console.warn('autoplay', label, e); }
      if (!quick) { const left = cum - elapsed(); if (left > 0) await wait(left * 1000); }   // ekran stoi, narrator mówi
      else await wait(600);
      if (skip) { skip = false; cum = Math.max(cum, elapsed()); }
    }
    if (!alive(id)) return;
    running = false; clearInterval(tick); bar.style.width = '100%'; hud.classList.remove('p'); hud.textContent = (quick ? '' : mmss(total) + ' / ' + mmss(total) + ' · ') + 'koniec · strzałka w prawo = kod QR';
    if (mode === 'pokaz') { await new Promise(r => setTimeout(r, 20000)); if (alive(id)) { hideCap(); hud.classList.remove('on'); clearInterval(tick); } return; }
    hideCap(); closeModal(); closeDrawer(); PREZ.qr(); await wait(10000); hud.classList.remove('on'); clearInterval(tick);
    if (mode === 'petla' && alive(id)) { $('#prezQR').classList.remove('on'); return start('petla'); }
  }
  function stop() { run++; running = false; paused = false; skip = false; hideCap(); intro.classList.remove('on'); hud.classList.remove('on'); bar.style.width = '0'; FAST = false; }
  function togglePause() { if (!running) return; paused = !paused; if (paused) pausedAt = Date.now(); else pausedTotal += Date.now() - pausedAt; }
  window.AUTOPLAY = { start, stop, pause: togglePause, next: () => { skip = true; } };

  addEventListener('keydown', e => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !running) return;
    const k = (e.key || '').toLowerCase();
    if (k === 'escape' && (running || intro.classList.contains('on'))) { stop(); return; }
    if (running && k === 'p') { e.preventDefault(); e.stopPropagation(); togglePause(); return; }
    if (running && k === 'n') { e.preventDefault(); e.stopPropagation(); skip = true; return; }
    if (k === 'a' && e.getModifierState && e.getModifierState('CapsLock') && !running) { e.preventDefault(); start('pokaz'); }
  }, true);
  const q = new URLSearchParams(location.search);
  if (q.has('autoplay')) setTimeout(() => start(q.get('autoplay') || 'pokaz'), 600);
})();
