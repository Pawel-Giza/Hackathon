# Kraśnik Razem: kontrakt API (frontend ↔ `app/server.py`)

Frontend (`index.html`, `kiosk.html`) i stacja (`station/station.py`) rozmawiają z serwerem tylko przez
te endpointy. `mock_server.py` jest referencyjną implementacją: backend może go wziąć za punkt wyjścia.
Wszystko to JSON w UTF-8, a błędy mają postać `{"error": "komunikat dla człowieka"}` z kodem 4xx.

Serwer serwuje też katalog `app/` jako pliki statyczne (`/`, `/kiosk.html`, `/assets/...`).

## Stan

### `GET /api/state`
Cały stan demo (jest mały). Frontend odpytuje go co 1 s i przerysowuje widok, gdy zmieni się `version`.

```jsonc
{
  "version": 17,                       // rośnie przy każdej zmianie
  "city": {
    "name": "Kraśnik", "recycling_rate": 41.2, "recycling_goal": 56,
    "co2_per_kg": { "Plastik": 1.5, ... },
    "kg": { "Plastik": 0.05, "Papier": 0, ... },   // suma kg z Eko-stacji
    "deposits": 1, "pts_issued": 15, "local_spend": 10.0, "redemptions": 0
  },
  "materials": [{ "name": "Plastik", "pts": 5, "color": "#E9B500", "bin": "żółty" }, ...],
  "residents": { "KR-0042-1187": { "card": "KR-0042-1187", "name": "Anna Kowalska", "points": 53 } },
  "partners":  [{ "id": "piekarnia", "name": "Piekarnia na Rynku", "category": "Piekarnia", "multiplier": 2, "icon": "🥖" }],
  "rewards":   [{ "id": "basen", "name": "Wejście na basen (1 h)", "cost": 50, "partner": "mosir" }],
  "board":     [{ "id": "b1", "firm": "…", "kind": "need" | "offer", "text": "…", "t": 1765555555.1 }],
  "events": [                          // najnowsze pierwsze, maks. 200
    { "id": "…", "t": 1765555555.1, "kind": "recycle" | "purchase" | "redeem" | "other",
      "card": "KR-0042-1187", "name": "Anna Kowalska", "text": "…", "pts": 5,
      "kg": 0.05, "material": "Plastik", "amount": null, "partner": null }
  ]
}
```

Dane startowe: `assets/seed.js` (JSON po `window.KR_SEED =`). Tego samego pliku używa tryb offline w przeglądarce.

## Punkty

### `POST /api/event`
Nalicza punkty. **Ten endpoint wywołuje `station.py`**, więc pola stacji muszą działać bez zmian.

| pole | typ | kto wysyła | uwagi |
|---|---|---|---|
| `card` | string | wszyscy | numer z QR karty; nieznana karta → 404 |
| `pts` | int | wszyscy | może być ujemne |
| `text` | string | wszyscy | opis do historii |
| `kg` | number | stacja | obecność `kg` lub `material` ⇒ `kind: "recycle"` |
| `material` | string | kiosk (tryb ręczny) | opcjonalne; stacja go nie wysyła, więc serwer wyciąga materiał z `text` („Eko-stacja PSZOK: **Plastik** 0.05 kg”) |
| `amount` | number | kasa partnera | zł; ⇒ `kind: "purchase"`, dolicza do `city.local_spend` |
| `partner` | string | kasa partnera | id partnera |

Odpowiedź: `{"ok": true, "points": <nowe saldo>}`. Stacja pokazuje `points` jako saldo.

### `POST /api/redeem` `{card, reward}`
Wymiana punktów na nagrodę. Za mało punktów → 400 `{"error": "Za mało punktów (12 / 50)"}`.

### `POST /api/board` `{firm, kind: "need"|"offer", text}`
Ogłoszenie na giełdzie współpracy firm (treść maks. 280 znaków).

### `POST /api/reset`
Przywraca dane startowe (przycisk „Reset demo” w kasie partnera). `version` dalej rośnie, więc otwarte ekrany się odświeżą.

## Eko-stacja ↔ kiosk

### `POST /api/station/status` (stacja → serwer, co ~0,3 s)
Treść: stan stacji z `station.py` (`stage`, `card`, `choice`, `manual`, `name`, `conf`, `vol`, `kg`, `pts`,
`object`, `depth`, `categories`, `msg`, `last`, `img` = miniatura JPEG w base64).
Odpowiedź: `{"cmds": [...]}`, czyli polecenia z kiosku zebrane od ostatniego zapytania (kolejka się opróżnia).

### `GET /api/station/status` (kiosk → serwer)
`{"status": <ostatni status albo null>, "age": <sekundy od ostatniego statusu albo null>}`.
Kiosk uznaje stację za połączoną, gdy `age < 3`; w przeciwnym razie przechodzi w tryb ręczny.

### `POST /api/station/cmd` (kiosk → serwer)
Jedno z: `{"cmd":"confirm"}`, `{"cmd":"choose","i":0..5}`, `{"cmd":"demo_card"}`, `{"cmd":"bg"}`, `{"cmd":"reset"}`.
To te same polecenia, które `station.py` obsługuje z klawiatury.
