# Tryb pokazu (finał KRAS/HACK)

Jedno okno przeglądarki, bez Alt+Tab:

1. **Plansza**: Kraśnik Razem + misja w jednym zdaniu.
2. **Kod ⇄ Wiedza**: repo z GitHuba (wszystkie gałęzie, pliki, commity) i vault Obsidiana (drzewo, notatki, graf). Przełączasz klawiszem **Tab**.
3. **Autopilot 6 min**: żywa strona krasnikrazem.colosorge.com w trybie prezentacji, `autoplay.js` startuje sam.

## Start

```
python3 show/serve.py
```

Otwiera `http://localhost:8080`. Wystarczy sam Python 3, bez instalowania pakietów. Przy starcie skrypt robi `git fetch` i odświeża migawkę repo, więc slajd z kodem pokazuje najnowsze commity.
Potem **F11** (pełny ekran przeglądarki). Przy F11 klawisz Esc nie wychodzi z pełnego ekranu, więc w autopilocie Esc działa jako „stop”.

## Sterowanie

| Klawisz | Co robi |
|---|---|
| `→` `Spacja` `PgDn` · przedni boczny przycisk myszy | dalej |
| `←` `PgUp` | wstecz |
| `Tab` · tylny boczny przycisk myszy | GitHub ⇄ Obsidian |
| `G` / `O` | GitHub / otwórz prawdziwą aplikację Obsidian (vault `hackathon-krasnik`) |
| `T` | zegar 10 min od nowa (u góry na środku; rusza przy pierwszym klawiszu, żółty od 2:00, czerwony od 1:00, po czasie miga) |
| `S` | powolne przewijanie kodu i vaulta: pauza / wznów (klik albo kółko myszy zatrzymuje) |
| `1` `2` `3` | plansza / kod i wiedza / autopilot |
| `H` | ściąga na ekranie |
| w autopilocie: `P` `N` `Esc` | pauza / następny etap / stop |
| w autopilocie: `Backspace` `PgUp` | powrót do kodu i wiedzy |

W Obsidianie: klik w kropkę na grafie otwiera notatkę, kółko myszy przybliża, przeciąganie przesuwa, dwuklik dopasowuje kadr. `Esc` wraca z notatki do grafu.
Gotowe adresy: `/show/#work-ob/Sprzęt i architektura demo`, `/show/#work-gh`, `/show/#demo`.

## Jak to działa

`serve.py` to proxy: strona idzie z krasnikrazem.colosorge.com, a serwer dokłada do niej `autoplay.js` i `dostepnosc.js` (najnowsze wersje z folderu „platforma” na Dysku) i przekierowuje `/api` do serwera AI (adres tunelu bierze z `config.js` strony). Dzięki temu autopilota nie trzeba wgrywać na serwer strony, a slajdy i strona są w tym samym oknie. Każdy pobrany plik ląduje w `show/.cache`, więc po jednym przebiegu pokaz działa też bez internetu (asystent AI odpowiada wtedy regułami).

## Vault Obsidiana (poza gitem)

Repo jest **publiczne**, a vault zawiera notatki o osobach (także o jury), dlatego `show/vault/` i `show/data/` są w `.gitignore`.
Vault leży w `~/Dokumenty/Obsidian/hackathon-krasnik` (kopia folderu `hackathon-krasnik` z Dysku, bez notatek o jury), a `show/vault` to dowiązanie do niego. Ten sam vault otwiera klawisz **O** w aplikacji Obsidian.
Na ekranie **nie pokazujemy folderu `02 Osoby`**, a numery telefonów, e-maile i hasła są zamaskowane (lista `HIDE` i `REDACT` w `build_data.py`).

## Plan 10 minut

| Czas | Ekran | Operator |
|---|---|---|
| 0:00–1:00 | plansza: problem + rozwiązanie w jednym zdaniu | pierwszy klawisz włącza zegar |
| 1:00–2:30 | kod (GitHub) przewija się sam, potem sam przechodzi do vaulta | nic; `S` pauza, klik = przejmuję |
| 2:30–8:30 | `→` autopilot 6:00 na żywej stronie | `P` pauza na pytanie, `N` dalej |
| 8:30–9:30 | wdrożenie, koszty, wpływ (ekran Zakupy stoi) | nic |
| 9:30–10:00 | `→` kod QR, dziękujemy | |

## Przed wejściem

- `python3 show/serve.py`, potem jedna pełna próba (rozgrzewa `.cache` i sprawdza tunel AI)
- F11, kursor poza ekran, plansza 1
- Mysz z bocznymi przyciskami: przedni = dalej, tylny = GitHub/Obsidian
