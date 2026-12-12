# Kraśnik Razem: sieć współpracy lokalnych firm

Jeden system: serwer z bazą danych i aplikacja w przeglądarce. Działa dla wszystkich branż. Firma pisze, czego potrzebuje, a lokalni wykonawcy odpowiadają.

## Uruchomienie
Wymaga Node.js 22.5 lub nowszego. Nie trzeba instalować żadnych pakietów.
```
node server.js          # strona główna: http://localhost:8080, aplikacja: http://localhost:8080/app
                        # telefon w tej samej sieci: adres wypisze się w konsoli
npm test                # test całego scenariusza: 84 sprawdzenia na osobnej bazie w pamięci
npm run seed            # wyczyść bazę i wczytaj dane z data/*.json
node scripts/import-csv.mjs firmy.csv   # dodaj firmy z pliku CSV
```

## Co robi system
| Część | Co tam jest |
|---|---|
| **Giełda potrzeb** | ogłoszenia „czego szukam” z filtrem branż i wyszukiwarką; odpowiedzi z ceną i terminem; wybór wykonawcy uzgadnia termin; potwierdzenie realizacji |
| **Dopasowanie** | przy każdym ogłoszeniu lista pasujących firm z tej branży: zweryfikowane i dobrze oceniane wyżej, bliższe wyżej |
| **Firmy** | wizytówka firmy: opis, oferta, branże, znaczek weryfikacji, oceny i opinie, wykonane zlecenia |
| **Wyszukiwanie w zwykłym języku** | „kto przewiezie towar chłodnią?” daje listę firm |
| **Oceny** | obie strony oceniają się wzajemnie, ale dopiero po zrealizowanym zleceniu |
| **Weryfikacja** | nowa firma jest niezweryfikowana, a znaczek nadaje tylko operator (KCPiI) |
| **Mój profil** | firma przejmuje i zatwierdza profil założony z danych publicznych; edytuje opis, ofertę, branże, „czego regularnie szukamy”, kontakt; włącza SMS; ustawia zasięg okazji (km); widzi kompletność profilu, okazje ze swoich branż, swoje ogłoszenia i odpowiedzi |
| **Telefon** | dolny pasek zakładek, okna wysuwane od dołu, przyciski „Zadzwoń” i „E-mail” na wizytówce; aplikację można dodać do ekranu głównego (PWA) |
| **Strona główna** (`/`) | krótko: problem (liczby ze źródłami), 4 kroki, łańcuch, podgląd aplikacji, dostępność; liczniki na żywo |
| **Rekomendacje** (Moja firma) | dopasowanie do firmy i działu (sprzedaż, zakupy, produkcja, logistyka, kadry, marketing, administracja); wynik 0–100 z rozpisaniem punktów |
| **Powiadomienia na żywo** | `/api/zdarzenia` (SSE): nowe pasujące ogłoszenie, oferta, wiadomość; baner, wibracja, dźwięk na telefonie |
| **Wymiana doświadczeń** (`#/wymiana`) | pytania i doświadczenia między firmami, odpowiedzi ze wskazaniem specjalisty, „pomocne”, lista „kto może pomóc” z wynikiem i uzasadnieniem; pytanie powiadamia firmy, które mają specjalistę z tej dziedziny |
| **Specjaliści** (`#/wymiana/specjalisci`, Moja firma) | osoby w firmach z umiejętnościami i poziomem (podstawowy, zaawansowany, ekspert), latami doświadczenia, „chętnie doradzi”; tylko imię i inicjał, za zgodą pracownika; panel KCPiI: baza kompetencji |
| **Wygląd** | pełna szerokość ekranu, tryb ciemny (przycisk „Ciemny”, domyślnie wg systemu), na telefonie dolny pasek 5 zakładek i „Więcej” |
| **Podgląd na telefonach** (`/telefon`) | dwa telefony obok siebie (np. Firma X i przewoźnik) do pokazania powiadomień na jednym ekranie; adres i QR do otwarcia na prawdziwym telefonie |
| **Regulamin** (`/regulamin`) | wersja robocza: zasady konta, ocen, RODO |
| **Prezentacja** (`/prezentacja`) | slajdy w przeglądarce: strzałki, N notatki, F pełny ekran; liczby na żywo z aplikacji; adres i QR na koniec |
| **Łańcuchy** (`#/lancuchy`) | produkt wymagający kilku firm: etapy (np. cięcie → nadruk → transport), każdy etap to osobne ogłoszenie dla innej branży; km do lokalnych wykonawców vs dostawca spoza powiatu (założenie w `data/zalozenia.json`) |
| **Oferty i rozmowa** | na każdą ofertę autor ogłoszenia może odpisać (cena, termin), widzą to tylko strony |
| **Filtry** | kategoria (kilka naraz), termin, pilne, rodzaj (pojedyncze / łańcuchy), odległość, zweryfikowani, bez ofert, sortowanie |
| **Opinie po usłudze** | po realizacji: gwiazdki, opinia, „w terminie?”; lista „Do ocenienia” w Mojej firmie; terminowość na wizytówce |
| **Dostępność** | A / A+ / A++, wysoki kontrast, obsługa klawiaturą; „Wolę kontakt telefoniczny” (oddzwonienie, SMS, e-mail, spotkanie); na wizytówce osobno „preferowany kontakt” i „dostępność dla klientów” (PJM, wózki, prosty język) |
| **Panel KCPiI** | liczba firm, potrzeb i współprac, podaż i popyt w każdej branży, **luki** (czego firmy szukają, a nikt w sieci nie oferuje), dziennik zdarzeń |

Funkcje odpowiadają temu, czego oczekiwały firmy w rozmowach: wizytówka i prestiż, weryfikacja i pewność wykonania, ocena po usłudze, opinie innych przedsiębiorców, uzgadnianie terminów.

## Dane: wszystko w plikach, bez zmian w kodzie
| Plik | Zawartość |
|---|---|
| `data/branze.json` | 20 branż z ikoną i działami PKD. **Nową branżę dodajesz tutaj.** |
| `data/firmy.json` | **realne podmioty** z notatek zespołu (`03 Firmy i instytucje`): Dotmedia, PPW NABOR, FŁT-Kraśnik, Mesko, Ekoland, farma wiatrowa, KCPiI, KIG, LGD. Mają etykietę „dane publiczne” i pole `zrodlo`. |
| `data/przyklady.json` | **przykładowe** firmy, ogłoszenia, odpowiedzi i zrealizowane zlecenia z ocenami. W aplikacji każdy taki wpis ma etykietę „przykład”. |

Prawdziwe firmy nie odpowiadają na ogłoszenia i nie dostają ocen, bo tego nie robiły. Jedyne ogłoszenie przy realnej firmie (FŁT, kooperacja) jest oznaczone jako przykład i ma link do źródła (Bankier: FŁT przenosi produkcję części komponentów do dostawców zewnętrznych).

### Import CSV (np. wyniki scrapingu albo eksport z CEIDG)
Separator `;` lub `,`, pierwszy wiersz to nagłówki:
```
nazwa;branza;oferta;miejscowosc;adres;nip;www;opis;lat;lng;zrodlo
Firma X;tsl|handel;Transport do 24 t|Magazyn;Urzędów;;1234567890;;;;;scraping 12.12
```
`branza` to identyfikator albo nazwa z `data/branze.json` (kilka branż rozdzielasz `|`). Wiersze z nieznaną branżą są pomijane, a skrypt je wypisuje.

## Demo w 2 minuty
**Dwa telefony (powiadomienie na żywo):** telefon 1 `http://<IP>:8080/app?jako=firma-x`, telefon 2 `http://<IP>:8080/app?jako=p-trans`. Na telefonie 1 dodaj ogłoszenie w kategorii „Transport i logistyka”, a telefon 2 od razu pokazuje baner. Adres IP podaje ostatni slajd `/prezentacja`.

Adres `/app?jako=flt` otwiera aplikację od razu jako wybrana firma, np. FŁT: zakładka „Mój profil” pokazuje przejęcie profilu z danych publicznych.

1. **Giełda potrzeb.** Na górze wybierz „Działasz jako: Restauracja Pod Ratuszem”, kliknij „+ Dodaj potrzebę”, wybierz branżę „Marketing, media i druk”. Aplikacja od razu pokazuje pasujących wykonawców.
2. Przełącz się na „Drukarnia Etykieta” i odpowiedz z ceną i terminem.
3. Wróć jako restauracja: „Wybierz” (termin uzgodniony), potem „Potwierdź realizację” i ocena 5★. Opinia pojawia się na wizytówce drukarni.
4. **Firmy:** zapytaj „kto przewiezie towar chłodnią?”.
5. **Panel KCPiI:** liczby, branże i **luka**: firmy szukają usług medycyny pracy, a w sieci nikt ich nie oferuje.

## Pliki
`server.js` (API i serwowanie aplikacji) · `db.js` (schemat bazy) · `scripts/seed.mjs` · `scripts/import-csv.mjs` · `scripts/test.mjs` · `public/` (aplikacja: `index.html`, `app.js`, `style.css`)

Logowanie jest uproszczone na demo: wybór firmy z listy (nagłówek `X-Firma`). Przed wdrożeniem trzeba dodać prawdziwe logowanie, RODO i regulamin.
