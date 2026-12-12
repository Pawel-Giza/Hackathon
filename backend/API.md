# Kraśnik Razem: kontrakt API dla frontendu

Backend działa na laptopie z giełdą. Frontend (drugi komputer, i5) woła go przez Wi-Fi.

- **Adres bazowy:** `http://<IP-laptopa-z-backendem>:8080`. Serwer wypisuje IP przy starcie. Sprawdzenie: `GET /api/health`.
- **Format:** JSON, UTF-8. CORS otwarty (`*`), więc frontend może działać z dowolnego adresu, także z `file://`.
- **Kto wykonuje akcję:** nagłówek `X-Firm-Id: <id firmy>` (demo, bez haseł). Opiekun sieci z KCPiI: nagłówek `X-Role: opiekun`.
- **Błędy:** `{ "error": "opis po polsku" }` i kod `400` zła dana, `401` brak `X-Firm-Id`, `403` brak uprawnień, `404` nie ma, `409` zły stan (np. zamówienie zamknięte), `502` rejestr zewnętrzny nie odpowiada, `503` brak tokenu.
- **Dane demo:** firmy i gospodarstwa mają `demo: true` i „(przykład)” w nazwie. Nie są prawdziwe.

## Odświeżanie na żywo (kilka urządzeń)
`GET /api/stream` to Server-Sent Events. Po każdej zmianie przychodzi zdarzenie `change` z `{ entity, id }` (`entity`: `order`, `firm`, `post`, `all`). Frontend pobiera wtedy ponownie to, co pokazuje.
```js
const es = new EventSource(API + "/api/stream");
es.addEventListener("change", e => { const { entity, id } = JSON.parse(e.data); refresh(entity, id); });
```

## Identyfikatory startowe
| id | kto | rola w demo |
|---|---|---|
| `b1` | Przetwórnia owoców | kupujący, laptop firmy |
| `b2`, `b3` | Cukiernia, Chłodnia | kupujący |
| `g1`–`g8` | gospodarstwa | rolnik na telefonie (np. `g1`); `g3`, `g5` bez aplikacji (`online: false`), obsługuje je opiekun |
| `s1`–`s7` | firmy usługowe | katalog, feed, wyszukiwarka |

## Słowniki
`GET /api/meta` → `{ config, products, branze, orderStatuses, offerStatuses }`
- `products`: `{ malina_p: { name, unit: "t", priceUnit: "kg", factor: 1000, price: 15.5, branza } , ... }`
- `branze`: 21 pozycji `{ name, pkd: ["10","11"], new?: true }` (z „koncept rozszerzony”)
- `config`: `center` [lat,lng] dla mapy, `marginPerKg`, `feeRate`, `targets`, `baseline`

## Firmy
| Metoda | Ścieżka | Opis |
|---|---|---|
| GET | `/api/firms?type=&branza=&product=&q=&near=<id>&radius=` | lista; z `near` (albo `lat`+`lng`) dochodzi pole `km` i sortowanie od najbliższej |
| GET | `/api/firms/:id` | profil + `rating {avg,count}` + `deals` |
| POST | `/api/firms` | rejestracja: `{ type: "farm"|"buyer"|"service", name, lat, lng, gmina?, place?, nip?, regon?, krs?, pkd?[], branze?[], products?[], offer?, ha?, available?, online?, phone?, email? }` → 201 |
| PATCH | `/api/firms/:id` | zmiana profilu (sama firma przez `X-Firm-Id` albo opiekun); `verified` zmienia tylko opiekun |

Firma (obiekt): `id, type, name, place, gmina, lat, lng, nip, regon, krs, pkd[], branze[], products[], offer, ha, available (t), online, phone, email, verified, demo, created`.

## Zamówienia (giełda)
Statusy zamówienia: `open` → `negotiation` (pierwsze zgłoszenie) → `confirmed` (umowa) → `done` (odbiór); albo `cancelled`.
Statusy zgłoszenia: `invited` (zaproszony) → `offered` (zgłosił się) → `accepted` / `rejected`.

| Metoda | Ścieżka | Kto (`X-Firm-Id`) | Opis |
|---|---|---|---|
| GET | `/api/orders?status=open,negotiation&buyerId=` | – | lista zamówień (szczegóły jak niżej) |
| GET | `/api/orders?forFirm=g1` | – | **widok rolnika**: zamówienia pasujące do jego produktów w promieniu + te, w których już bierze udział; każde ma `myOffer` |
| POST | `/api/orders` | kupujący | nowe zamówienie. Produkt: `{ product: "malina_p", qty: 5, price?: 15.5, deadline?: "2027-07-15", radius?: 25, requirements?, pickup?, transport? }`. Zlecenie usługowe: `{ title, branza, qty, unit, price }`. Od razu powiadamia pasujące firmy w promieniu. Zwraca szczegóły + `notified` |
| GET | `/api/orders/:id?as=<firmId>` | – | szczegóły (z `as` dochodzi `myOffer`) |
| GET | `/api/orders/:id/suggest` | – | proponowany zestaw dostawców |
| POST | `/api/orders/:id/invite` | kupujący | zaprasza zestaw z `suggest` (albo `{ firmIds: [...] }`) |
| POST | `/api/orders/:id/offers` | dostawca | `{ qty }`: „dostarczę 2 t”; nie więcej niż `available` |
| POST | `/api/offers/:offerId/accept` | kupujący | przyjmij zgłoszenie |
| POST | `/api/offers/:offerId/reject` | kupujący | odrzuć |
| POST | `/api/orders/:id/confirm` | kupujący | umowa z przyjętymi (może być częściowa); zmniejsza `available` gospodarstw |
| POST | `/api/orders/:id/done` | kupujący | odbiór zrealizowany |
| POST | `/api/orders/:id/cancel` | kupujący / opiekun | anuluj |
| POST | `/api/orders/:id/ratings` | strona umowy | `{ toId, stars: 1–5, comment? }`, tylko po `done` |
| POST | `/api/demo/orders/:id/respond` | – | **przycisk demo**: wszyscy zaproszeni zgłaszają się z proponowaną ilością |

Szczegóły zamówienia (obiekt):
```json
{
  "id": "o1a2b3c4", "buyerId": "b1", "product": "malina_p", "title": "Malina przemysłowa", "branza": "Rolno-hodowlano-leśna",
  "qty": 5, "unit": "t", "price": 15.5, "deadline": "2027-07-15", "radius": 25, "status": "negotiation",
  "buyer": { "id": "b1", "name": "…", "place": "…", "lat": 50.912, "lng": 22.255 },
  "productInfo": { "key": "malina_p", "name": "…", "unit": "t", "priceUnit": "kg", "factor": 1000, "price": 15.5 },
  "offers": [ { "id": "x…", "firmId": "g4", "name": "…", "gmina": "Szastarka", "online": true, "km": 6.1, "qty": 1.5, "status": "offered", "value": 23250 } ],
  "totals": { "invited": 0, "offered": 1.5, "accepted": 3, "covered": 4.5, "value": 46500, "fee": 465, "extraForSuppliers": 1035 },
  "suggestion": { "set": [ { "firmId": "g1", "name": "…", "gmina": "Urzędów", "km": 12, "qty": 0.5, "online": true } ], "missing": 0, "candidates": 6 },
  "myOffer": null
}
```
- `totals.value`: zł za przyjętą ilość (= ile zostaje w powiecie).
- `totals.extraForSuppliers`: ile więcej dostają rolnicy niż przez skup (marża skupu 0,5 zł/kg minus prowizja 1%).
- `suggestion` jest tylko dla `open` / `negotiation`. `online: false` = „zadzwoni opiekun KCPiI”.

## Powiadomienia i opiekun sieci
| Metoda | Ścieżka | Opis |
|---|---|---|
| GET | `/api/notifications?firmId=g1` | `{ unread, items: [{ id, orderId, channel: "app"|"sms"|"opiekun", text, read, created }] }` |
| POST | `/api/notifications/:id/read` | oznacz jako przeczytane |
| GET | `/api/caretaker/tasks` | lista telefonów do wykonania: gospodarstwa bez aplikacji (`name, gmina, phone, orderId, text`) |
| POST | `/api/caretaker/tasks/:id/done` | `X-Role: opiekun`; `{ qty? }`: opiekun wpisuje zgłoszenie w imieniu gospodarstwa |

SMS są tylko zapisywane (`channel: "sms"`), bramka SMS nie jest podłączona.

## Feed branżowy i wydarzenia
| Metoda | Ścieżka | Opis |
|---|---|---|
| GET | `/api/feed?branze=Spożywcza,TSL` | otwarte zamówienia (`kind: "order"`) + wpisy (`info`, `question`, `event`), od najnowszych |
| POST | `/api/posts` | `{ branza, kind: "info"|"question", text }` z `X-Firm-Id`; `kind: "event"` + `date` tylko z `X-Role: opiekun` |
| GET | `/api/events` | wydarzenia KCPiI |

## Panel miasta (tylko dane zbiorcze, bez transakcji konkretnych firm)
`GET /api/stats` →
```json
{
  "total": { "zl": 265750, "tons": 17, "deals": 6, "contacts": 28, "firms": 28, "farms": 35, "conversion": 0.21 },
  "live":  { "zl": 87500, "tons": 5.5, "deals": 2, "contacts": 5, "extraForSuppliers": 1725, "avgKm": 8.9, "openOrders": 0, "firms": 10, "farms": 8 },
  "baseline": { "…": "dane demonstracyjne startu panelu" },
  "targets": { "firms": 40, "contacts": 50, "conversion": 0.1 },
  "progress": { "firms": 1.58, "contacts": 0.56, "conversion": 2.1 },
  "byProduct": [ { "name": "Malina przemysłowa", "value": 77500 } ],
  "flows": [ { "from": "Szastarka", "to": "Kraśnik", "fromLat": 50.875, "fromLng": 22.32, "toLat": 50.912, "toLng": 22.255, "qty": 1.5, "value": 23250 } ],
  "log": [ { "text": "Zrealizowano: 77 500 zł zostało w powiecie", "created": "2026-12-12 13:29:59" } ]
}
```
`total` = `live` + `baseline`. Na slajdzie pokazuj `total`, ale oznacz, że część to dane demonstracyjne. `flows` służy do rysowania linii dostaw na mapie (agregacja po gminach).

## Agent AI (reguły, bez modelu językowego)
| Metoda | Ścieżka | Opis |
|---|---|---|
| GET | `/api/ai/search?q=kto przewiezie maliny chłodnią&near=b1` | wyszukiwanie w języku naturalnym: `[{ id, name, type, offer, gmina, branze, score, km }]` |
| GET | `/api/ai/gaps` | luki w łańcuchach dostaw: zamówienia bez pełnego pokrycia + branże bez żadnej firmy |

## Rejestry publiczne
| Metoda | Ścieżka | Opis |
|---|---|---|
| GET | `/api/registry/krs/:krs` | **działa na prawdziwym API KRS** (Ministerstwo Sprawiedliwości): `{ name, nip, regon, address, pkdMain[], pkdOther[] }`. Do autouzupełnienia formularza rejestracji |
| GET | `/api/registry/ceidg?nip=` | CEIDG (JDG) wymaga tokenu `CEIDG_TOKEN`; bez niego zwraca 503 |

## Administracja
`POST /api/admin/reset` z `X-Role: opiekun`: przywraca dane demo. **Kliknąć przed pitchem.**

## Scenariusz demo (kolejność wywołań)
1. Firma (`X-Firm-Id: b1`): `POST /api/orders` `{ product: "malina_p", qty: 5, radius: 25, deadline: "2027-07-15" }`
2. `POST /api/orders/:id/invite` (zestaw 4 gospodarstw, jedno przez opiekuna)
3. Rolnik na telefonie (`g1`): `GET /api/orders?forFirm=g1`, potem `POST /api/orders/:id/offers` `{ qty }`. Albo przycisk demo: `POST /api/demo/orders/:id/respond`
4. Firma: `POST /api/offers/:offerId/accept` dla każdego zgłoszenia, potem `confirm`, potem `done` → `totals.value` = 77 500 zł
5. Monitor z panelem miasta: `GET /api/stats` (odświeżany przez `/api/stream`)
