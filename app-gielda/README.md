# Kraśnik Razem: Giełda zamówień (prototyp, wyzwanie 01)

Firma publikuje zapotrzebowanie, np. **5 t malin do 15 lipca**. System składa z kilku małych gospodarstw w okolicy jedną dostawę i wysyła im powiadomienia. Rolnicy zgłaszają, ile dostarczą. Firma przyjmuje zgłoszenia, obie strony potwierdzają umowę i odbiór, a panel miasta liczy, ile złotych zostało w powiecie.

Poprzednia wersja (karta mieszkańca) zostaje bez zmian w folderze `app/`.

## Trzy role
| Rola | Zakładki | Co pokazuje w pitchu |
|---|---|---|
| 🏭 **Firma** (kupujący) | Zamówienia · Nowe · Katalog | publikacja zamówienia, **proponowany zestaw dostawców** (agregacja), przyjmowanie zgłoszeń, potwierdzenie, katalog „najbliżej mnie” z kodami PKD |
| 🌱 **Rolnik** | W okolicy · Moje · Profil | powiadomienie o zamówieniu w promieniu X km, „Dostarczę 2 t” i kwota dla gospodarstwa, historia sprzedaży |
| 🏛️ **KCPiI / Miasto** | Panel · Mapa · Opiekun | zł zostające w powiecie, KPI z celami, mapa przepływów, **opiekun sieci**: gospodarstwa bez aplikacji i dodawanie nowych (kanał dotarcia: wizyta, LODR, LGD, Dni przedsiębiorczości, CEIDG/KRS) |

## Scenariusz demo (ok. 2 min)
1. **Firma → ➕ Nowe:** 5 t malin przemysłowych, 15,5 zł/kg, promień 25 km. Podgląd pokazuje, ile gospodarstw jest w okolicy. Kliknij **Opublikuj**.
2. **Proponowany zestaw:** 3 gospodarstwa pokryją 5 t. Jedno jest „bez aplikacji: zadzwoni opiekun KCPiI”. Kliknij **Wyślij zaproszenia**.
3. **Rolnik** (na drugim telefonie albo przełącz rolę): 🔔 zaproszenie, potem **Dostarczę**. Szybciej: u firmy przycisk **⚡ Demo: rolnicy odpowiadają**.
4. **Firma:** Przyjmij ×3 → **Potwierdź umowę** → **Odbiór zrealizowany** → „77 500 zł zostało w powiecie”.
5. **KCPiI → Panel i Mapa:** licznik złotych, wskaźnik umów do kontaktów, linie dostaw na mapie.

## Uruchomienie
- **Najprościej:** dwuklik `index.html` (mapa potrzebuje internetu).
- **Kilka urządzeń ze wspólnym stanem:** `python server.py` w tym folderze, potem:
  - firma: `http://<IP>:8000`
  - rolnik na telefonie: `http://<IP>:8000/#farm`
  - panel na monitorze: `http://<IP>:8000/#city`
- **Przed pitchem kliknij ↺**, żeby zresetować dane demo.

## Pliki
| Plik | Kto edytuje | Co tam jest |
|---|---|---|
| `data.js` | **każdy** | produkty i ceny, gospodarstwa, kupujący, katalog firm, liczby startowe panelu, cele KPI |
| `app.js` | programista | logika i widoki |
| `style.css` | grafik | kolory (góra pliku) |
| `server.py` | – | wspólny stan dla wielu urządzeń (tylko biblioteka standardowa Pythona) |

## Skąd liczby
- Cena domyślna malin przemysłowych **15,5 zł/kg**: skupy pod Kraśnikiem w X 2026 płaciły 14,50–16,50 zł/kg ([sad24.pl](https://www.sad24.pl/jagodowe/malin-jest-coraz-mniej-a-ceny-w-skupach-gwaltownie-spadaja-co-dzieje-sie-pod-krasnikiem-2693174)).
- „Marża, która nie poszła do pośrednika” **0,5 zł/kg** to szacunek. UOKiK podał marżę skupów 44–59 gr/kg w sezonie 2023 ([UOKiK](https://uokik.gov.pl/download.php?plik=27263)).
- Cele roku 1 (40 firm, 50 kontaktów, 10% umów) to szacunek na podstawie skali programów w Katowicach (52 firmy) i Toruniu (82 firmy).
- **Gospodarstwa, firmy i liczby startowe panelu to przykłady demonstracyjne**, a nie prawdziwe dane. Położenia to przybliżone środki gmin.
