// Test całego scenariusza na bazie w pamięci:  npm test
import http from "node:http";
import { open } from "../db.js";
import { createApp } from "../server.js";

const srv = http.createServer(createApp(open(":memory:"))).listen(0);
const base = `http://localhost:${srv.address().port}/api`;
let ok = 0, bad = 0;
const check = (name, cond) => { cond ? ok++ : bad++; console.log(`${cond ? "OK  " : "FAIL"} ${name}`); };
const call = async (path, body, as) => {
  const r = await fetch(base + path, { method: body ? "POST" : "GET", headers: { "content-type": "application/json", "x-firma": as || "" }, body: body && JSON.stringify(body) });
  return { status: r.status, data: await r.json() };
};

try {
  const meta = (await call("/meta")).data;
  const DRUK0 = (await call("/firmy/p-druk")).data.realizacje;
  check("20 branż wczytanych z data/branze.json", meta.branze.length === 20);
  const firmy = (await call("/firmy")).data;
  check("realne firmy z notatek są w sieci (Dotmedia, NABOR, FŁT)", ["dotmedia", "nabor", "flt"].every((id) => firmy.some((f) => f.id === id && f.realna)));
  check("przykładowe firmy oznaczone jako nierealne", firmy.some((f) => !f.realna));
  check("filtr branży: druk → Dotmedia", (await call("/firmy?branza=marketing")).data.some((f) => f.id === "dotmedia"));

  // Scenariusz: restauracja szuka druku menu
  const n = (await call("/potrzeby", { branza: "marketing", tytul: "Ulotki na otwarcie", ilosc: "500 szt.", termin: "2027-02-01" }, "p-rest")).data;
  check("publikacja potrzeby + powiadomienie branży", n.id && n.powiadomiono >= 2);
  const det = (await call(`/potrzeby/${n.id}`)).data;
  check("dopasowani wykonawcy z branży, bez autora", det.dopasowani.length >= 2 && det.dopasowani.every((d) => d.id !== "p-rest"));
  check("własne ogłoszenie: odpowiedź zablokowana (409)", (await call(`/potrzeby/${n.id}/odpowiedzi`, { wiadomosc: "x" }, "p-rest")).status === 409);
  check("odpowiedź wykonawcy", (await call(`/potrzeby/${n.id}/odpowiedzi`, { wiadomosc: "Zrobimy w 3 dni", cena: "600 zł", termin: "2027-01-20" }, "p-druk")).status === 200);
  await call(`/potrzeby/${n.id}/odpowiedzi`, { wiadomosc: "Też możemy" }, "dotmedia");
  const lista = (await call(`/potrzeby/${n.id}`)).data.lista;
  const odDruk = lista.find((o) => o.firmaId === "p-druk");
  check("2 odpowiedzi", lista.length === 2);
  check("obca firma nie wybiera wykonawcy (403)", (await call(`/odpowiedzi/${odDruk.id}/przyjmij`, {}, "p-druk")).status === 403);
  check("autor wybiera wykonawcę", (await call(`/odpowiedzi/${odDruk.id}/przyjmij`, {}, "p-rest")).status === 200);
  const agreed = (await call(`/potrzeby/${n.id}`)).data;
  check("status uzgodniona + uzgodniony termin", agreed.status === "uzgodniona" && agreed.uzgodnionyTermin === "2027-01-20");
  check("pozostałe odpowiedzi odrzucone", agreed.lista.find((o) => o.firmaId === "dotmedia").status === "odrzucona");
  check("ocena przed realizacją zablokowana (409)", (await call(`/potrzeby/${n.id}/ocena`, { gwiazdki: 5 }, "p-rest")).status === 409);
  check("potwierdzenie realizacji", (await call(`/potrzeby/${n.id}/zrealizowana`, {}, "p-rest")).status === 200);
  check("ocena wykonawcy", (await call(`/potrzeby/${n.id}/ocena`, { gwiazdki: 5, komentarz: "Szybko" }, "p-rest")).status === 200);
  check("ocena zwrotna dla zleceniodawcy", (await call(`/potrzeby/${n.id}/ocena`, { gwiazdki: 4 }, "p-druk")).status === 200);
  const druk = (await call("/firmy/p-druk")).data;
  check("wizytówka: opinia i licznik zleceń", druk.opinie.some((o) => o.komentarz === "Szybko") && druk.realizacje === DRUK0 + 1);

  // Rejestracja i weryfikacja
  const nowa = (await call("/firmy", { nazwa: "Test Sp. z o.o.", branze: ["it"], oferta: "Strony, Aplikacje" })).data;
  check("nowa firma niezweryfikowana", nowa.id && !nowa.zweryfikowana && nowa.oferta.length === 2);
  check("weryfikuje tylko KCPiI (403 dla firmy)", (await call(`/firmy/${nowa.id}/weryfikuj`, {}, "p-rest")).status === 403);
  check("KCPiI weryfikuje", (await call(`/firmy/${nowa.id}/weryfikuj`, {}, "kcpii")).data.zweryfikowana === true);

  // Wyszukiwanie i panel
  const s = (await call("/szukaj?q=" + encodeURIComponent("kto przewiezie towar chłodnią"))).data;
  check("szukaj w zwykłym języku → transport chłodniczy", s[0]?.id === "p-trans");
  const p = (await call("/panel")).data;
  check("panel: liczby i branże", p.firmy >= 26 && p.zrealizowane >= 6 && p.branze.length === 20);
  check("panel: luki (np. zdrowie bez dostawcy)", p.luki.some((l) => l.id === "zdrowie" && l.firmy === 0));
  check("nieznany adres → 404", (await call("/nie-ma")).status === 404);

  // Profil
  const flt0 = (await call("/firmy/flt")).data;
  check("realna firma: profil z danych publicznych, niezatwierdzony", !flt0.zatwierdzony && flt0.rejestr && flt0.braki.includes("zatwierdzenie profilu"));
  check("cudzego profilu nie można edytować (403)", (await call("/firmy/flt", { nazwa: "X", branze: ["it"] }, "p-rest")).status === 403);
  const upd = (await call("/firmy/flt", { nazwa: "FŁT-Kraśnik SA", branze: ["produkcja"], oferta: ["Łożyska toczne"], szukamy: ["Obróbka CNC", "Transport"], telefon: "81 000 00 00", sms: true, zasieg: 40 }, "flt")).data;
  check("edycja własnego profilu (szukamy, kontakt, SMS, zasięg)", upd.szukamy.length === 2 && upd.sms && upd.zasieg === 40 && upd.telefon);
  check("przejęcie i zatwierdzenie profilu", (await call("/firmy/flt/zatwierdz", {}, "flt")).data.zatwierdzony === true);
  const ok2 = (await call("/firmy/p-cnc/okazje")).data;
  check("okazje dla firmy z jej branży (CNC → kooperacja FŁT)", ok2.some((n) => n.id === "n-flt") && ok2.every((n) => n.firmaId !== "p-cnc"));
  const pub = (await call("/potrzeby", { branza: "rolnictwo", tytul: "Jabłka do szarlotki" }, "p-rest")).data;
  check("publikacja liczy powiadomienia SMS (gospodarstwa)", pub.sms >= 1);
  const page = async (u) => { const r = await fetch(base.replace("/api", "") + u); return { s: r.status, t: await r.text() }; };
  check("strona główna pod /", (await page("/")).t.includes("Zlecenia zostają w powiecie"));
  check("aplikacja pod /app", (await page("/app")).t.includes('id="as"'));
  check("zrealizowane zlecenia z ocenami", (await call("/zrealizowane")).data.filter((n) => n.komentarz).length >= 18);
  const meta2 = (await call("/meta")).data;
  check("formy działalności + infolinia (przykładowa)", meta2.formy.some((f) => f.id === "psa") && meta2.kontakt.przyklad === true);
  check("dziennik bez komunikatu technicznego „Wczytano”", !(await call("/panel")).data.dziennik.some((d) => d.tekst.startsWith("Wczytano")));
  check("domyślne konto Firma X", (await call("/firmy/firma-x")).data.nazwa.startsWith("Firma X"));
  const regon = (await call("/firmy/firma-x", { nazwa: "Firma X sp. z o.o.", branze: ["produkcja"], forma: "sp. z o.o.", regon: "000000000", adres: "ul. Przykładowa 1, 23-200 Kraśnik" }, "firma-x")).data;
  check("profil: forma, REGON, dokładny adres", regon.forma === "sp. z o.o." && regon.regon && regon.adres.includes("23-200"));
  check("lista firm z ostatnim komentarzem", (await call("/firmy")).data.some((f) => f.opinia?.komentarz));
  // v2.3
  const ch = (await call("/lancuchy", { tytul: "Tablice z nadrukiem", etapy: [{ branza: "produkcja", tytul: "Cięcie blachy" }, { branza: "marketing", tytul: "Nadruk" }, { branza: "tsl", tytul: "Dowóz" }] }, "firma-x")).data;
  check("łańcuch: 3 etapy jako osobne ogłoszenia z dopasowaniem", ch.etapy.length === 3 && ch.etapy.every((e) => e.lancuchId === ch.id) && ch.powiadomiono > 0);
  check("łańcuch: min. 2 etapy (400)", (await call("/lancuchy", { tytul: "X", etapy: [{ branza: "it", tytul: "A" }] }, "firma-x")).status === 400);
  const l1 = (await call("/lancuchy/l-1")).data;
  check("łańcuch: km do lokalnych wykonawców i porównanie", l1.transport.etapow >= 2 && l1.transport.kmGdybyZewnetrzni > l1.transport.kmLokalnie);
  const multi = (await call("/potrzeby", { kategorie: ["it", "marketing"], tytul: "Strona i ulotki", pilne: true }, "p-rest")).data;
  check("ogłoszenie w kilku kategoriach + pilne", multi.kategorie.length === 2 && multi.pilne);
  check("filtr po drugiej kategorii", (await call("/potrzeby?branza=marketing")).data.some((n) => n.id === multi.id));
  check("filtr: tylko pilne", (await call("/potrzeby?pilne=1")).data.every((n) => n.pilne));
  check("filtr: etapy łańcuchów", (await call("/potrzeby?typ=lancuch")).data.every((n) => n.lancuchId));
  const off = (await call(`/potrzeby/${multi.id}/odpowiedzi`, { wiadomosc: "Zrobię", cena: "1000 zł" }, "p-soft"));
  const offId = (await call(`/potrzeby/${multi.id}`)).data.lista[0].id;
  check("odpowiedź na ofertę (autor ogłoszenia)", (await call(`/odpowiedzi/${offId}/wiadomosci`, { tekst: "A taniej?" }, "p-rest")).status === 200);
  check("rozmowa tylko dla stron (403)", (await call(`/odpowiedzi/${offId}/wiadomosci`, { tekst: "x" }, "p-bud")).status === 403);
  check("rozmowa widoczna przy ofercie", (await call(`/potrzeby/${multi.id}`)).data.lista[0].rozmowa[0].tekst === "A taniej?");
  check("prośba o kontakt telefoniczny (osoby starsze)", (await call("/kontakt", { imie: "Jan", sposob: "telefon", telefon: "600" })).status === 200);
  check("kontakt e-mailem wymaga adresu (niesłyszący)", (await call("/kontakt", { imie: "Ala", sposob: "email" })).status === 400);
  check("panel widzi prośby o kontakt", (await call("/panel")).data.kontakty.some((k) => k.imie === "Jan"));
  check("terminowość na wizytówce", (await call("/firmy/p-serwis")).data.terminowosc?.n >= 1);
  check("kontakt realnej firmy ze źródłem (LGD)", (await call("/firmy/lgd")).data.email === "biuro@lgdkrasnik.pl");
  // v2.4: rekomendacje, powiadomienia, strony
  const rs = (await call("/firmy/p-cnc/rekomendacje?dzial=sprzedaz")).data;
  check("rekomendacje sprzedaży: ogłoszenia z uzasadnieniem", rs.wyniki.length > 0 && rs.wyniki.every((r) => r.typ === "ogloszenie" && r.powody.length && r.wynik <= 100));
  const kup = (await call("/firmy")).data.find((f) => f.szukamy.length && f.id !== "firma-x").id;
  const rz = (await call(`/firmy/${kup}/rekomendacje?dzial=zakupy`)).data;
  check("rekomendacje zakupów wg „czego szukacie”", rz.wyniki.length > 0 && rz.wyniki.every((r) => r.typ === "firma"));
  const rl = (await call("/firmy/firma-x/rekomendacje?dzial=logistyka")).data;
  check("rekomendacje logistyki: tylko firmy TSL", rl.wyniki.length > 0 && rl.wyniki[0].powody.some((p) => p.includes("Transport")));
  check("rekomendacje: posortowane malejąco", rs.wyniki.every((r, i, a) => !i || a[i - 1].wynik >= r.wynik));
  check("nieznany dział → 400", (await call("/firmy/firma-x/rekomendacje?dzial=xyz")).status === 400);
  // powiadomienie na żywo (SSE)
  const evs = []; const ctrl = new AbortController();
  const sse = await fetch(base + "/zdarzenia?firma=p-trans", { signal: ctrl.signal });
  const rd = sse.body.getReader(); const pump = (async () => { try { for (;;) { const { value, done } = await rd.read(); if (done) break; evs.push(new TextDecoder().decode(value)); } } catch {} })();
  await call("/potrzeby", { kategorie: ["tsl"], tytul: "Kurs na żywo" }, "firma-x");
  await new Promise((r) => setTimeout(r, 200)); ctrl.abort(); await pump;
  check("powiadomienie na żywo do pasującej firmy", evs.join("").includes("Kurs na żywo"));
  const page2 = async (u) => (await fetch(base.replace("/api", "") + u)).text();
  check("regulamin pod /regulamin", (await page2("/regulamin")).includes("RODO"));
  check("prezentacja pod /prezentacja", (await page2("/prezentacja")).includes("Demo na żywo"));
  check("strona główna bez emotek", !/[\u{1F300}-\u{1FAFF}]/u.test(await page2("/")));
  // v2.5: specjaliści i wymiana doświadczeń
  const sp = (await call("/specjalisci")).data;
  check("specjaliści z umiejętnościami i poziomem", sp.length >= 10 && sp.every((x) => x.umiejetnosci.length && x.umiejetnosci.every((u) => [1, 2, 3].includes(u.poziom) && u.opis)));
  check("specjaliści tylko w firmach przykładowych", sp.every((x) => !firmy.find((f) => f.id === x.firmaId)?.realna));
  check("szukanie specjalisty po umiejętności (spawanie)", (await call("/specjalisci?q=spawanie")).data.some((x) => x.id === "s-2"));
  check("filtr: chętni do konsultacji", (await call("/specjalisci?konsultacje=1")).data.every((x) => x.konsultacje));
  check("baza kompetencji: zliczone umiejętności", (await call("/umiejetnosci")).data.find((u) => u.nazwa === "Spawanie MIG/MAG")?.osoby === 2);
  check("specjalista bez zgody pracownika → 400", (await call("/specjalisci", { imie: "Ola W.", dziedzina: "it", umiejetnosci: "Excel: 2" }, "p-hurt")).status === 400);
  const ns = (await call("/specjalisci", { imie: "Ola W.", stanowisko: "Magazynierka", dziedzina: "handel", umiejetnosci: "Obsługa wózka widłowego: 3\nWMS", lata: 5, zgoda: true }, "p-hurt")).data;
  check("dodanie specjalisty: umiejętności z tekstu, poziom domyślny 2", ns.umiejetnosci.length === 2 && ns.umiejetnosci[0].poziom === 3 && ns.umiejetnosci[1].poziom === 2);
  check("edycja cudzego specjalisty → 403", (await call(`/specjalisci/${ns.id}`, { imie: "X" }, "p-druk")).status === 403);
  check("wizytówka pokazuje specjalistów", (await call("/firmy/p-hurt")).data.specjalisci.some((x) => x.id === ns.id));
  check("usunięcie specjalisty przez firmę", (await call(`/specjalisci/${ns.id}/usun`, {}, "p-hurt")).status === 200 && !(await call("/firmy/p-hurt")).data.specjalisci.length);
  const wym = (await call("/wymiana")).data;
  check("wątki wymiany z liczbą porad", wym.length >= 4 && wym.find((t) => t.id === "t-1").porady === 2);
  check("filtr wymiany: tylko doświadczenia", (await call("/wymiana?rodzaj=doswiadczenie")).data.every((t) => t.rodzaj === "doswiadczenie"));
  const t1 = (await call("/wymiana/t-1")).data;
  check("wątek: porady ze specjalistą i polecani z uzasadnieniem", t1.porady[0].specjalista?.id === "s-6" && t1.polecani.length && t1.polecani[0].powody.length && t1.polecani.every((x) => x.firmaId !== "p-piek"));
  const evs2 = []; const ctrl2 = new AbortController();
  const sse2 = await fetch(base + "/zdarzenia?firma=p-trans", { signal: ctrl2.signal });
  const rd2 = sse2.body.getReader(); const pump2 = (async () => { try { for (;;) { const { value, done } = await rd2.read(); if (done) break; evs2.push(new TextDecoder().decode(value)); } } catch {} })();
  const nt = (await call("/wymiana", { rodzaj: "pytanie", dziedzina: "tsl", tytul: "Transport chłodniczy owoców – jak planować trasy?", tresc: "Szukamy rady przy planowaniu tras w sezonie." }, "p-warzywa")).data;
  await new Promise((r) => setTimeout(r, 200)); ctrl2.abort(); await pump2;
  check("pytanie powiadamia firmę ze specjalistą (na żywo)", nt.powiadomiono >= 1 && evs2.join("").includes("Transport chłodniczy owoców"));
  check("odpowiedź ze wskazaniem cudzego specjalisty → 403", (await call(`/wymiana/${nt.id}/porady`, { tresc: "x", specjalistaId: "s-6" }, "p-trans")).status === 403);
  check("odpowiedź specjalisty w wątku", (await call(`/wymiana/${nt.id}/porady`, { tresc: "Najpierw najdalsze gospodarstwa.", specjalistaId: "s-7" }, "p-trans")).status === 200);
  const pid = (await call(`/wymiana/${nt.id}`)).data.porady[0].id;
  check("własnej porady nie można ocenić", (await call(`/porady/${pid}/pomocna`, {}, "p-trans")).status === 409);
  const pom = (await call(`/porady/${pid}/pomocna`, {}, "p-warzywa")).data;
  check("„pomocne” działa i można je cofnąć", pom.pomocne === 1 && pom.moja && (await call(`/porady/${pid}/pomocna`, {}, "p-warzywa")).data.pomocne === 0);
  const pan = (await call("/panel")).data;
  check("panel: baza kompetencji i liczba wątków", pan.specjalisci >= 14 && pan.watki >= 5 && pan.kompetencje.length);
  check("podgląd na telefonach pod /telefon", (await page2("/telefon")).includes("Dwa telefony obok siebie"));
  check("manifest PWA", (await page("/manifest.webmanifest")).t.includes("start_url"));
} catch (e) { bad++; console.error(e); }
srv.close();
console.log(`\n${ok} OK, ${bad} FAIL`);
process.exit(bad ? 1 : 0);
