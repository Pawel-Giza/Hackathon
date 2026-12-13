# Sterowanie pokazem – Kraśnik Razem (KRAS/HACK 2026)

Start: `python3 show/serve.py` (albo „Kraśnik Razem – pokaz” w menu), potem **F11**. **H** pokazuje tę listę na ekranie.

## Kolejność

**F11** → dowolny klawisz (rusza zegar) → **→** GitHub (przewija się sam) → **→** vault → **→** autopilot → sam pokazuje kod QR strony.

## Przechodzenie po pokazie

| Klawisz | Co robi |
|---|---|
| **→**, Spacja, Enter, PgDn | Dalej: plansza → GitHub → vault → autopilot |
| **←**, Backspace, PgUp | Krok wstecz |
| **1** / **2** / **3** | Plansza / GitHub i vault / autopilot |
| **Tab** | Przełącz GitHub ⇄ vault |
| **G** | GitHub |
| **O** | Otwórz vault w aplikacji Obsidian |
| **F** | Pełny ekran (działa też F11) |
| **H** lub **?** | Pokaż / ukryj sterowanie na ekranie |
| **Esc** | Zamknij pomoc albo wróć z notatki do grafu |

## Mysz

- Przedni boczny przycisk: dalej.
- Tylny boczny przycisk: przełącz GitHub ⇄ vault.
- Klik albo kółko: zatrzymuje automatyczne przewijanie (przejmujesz ręcznie).

## GitHub i vault

| Klawisz | Co robi |
|---|---|
| **S** | Pauza / wznów powolnego przewijania (gdy stanęło, S zaczyna od nowa) |

GitHub stoi 3 s na górze, przewija się w dół i sam przechodzi do vaulta. Szybkość: `http://localhost:8080/show/?speed=70` (więcej = szybciej).

## Autopilot (6 min)

| Klawisz | Co robi |
|---|---|
| **P** | Pauza / wznów (np. na pytanie) |
| **N** | Następny etap |
| **Backspace** lub PgUp | Zatrzymaj autopilota i wróć do vaulta |
| Esc | Zatrzymaj autopilota, zostań na stronie |

Po końcu przejścia (6:00) po 4 s sam pokazuje się końcowy kod QR strony (krasnikrazem.colosorge.com) z „Dziękujemy!”.

## Zegar 10 min

- Rusza przy pierwszym klawiszu lub kliknięciu albo przy starcie autopilota.
- Żółty od 2:00, czerwony od 1:00, po czasie miga.
- **T** zeruje do 10:00 (naciśnij po próbie).
