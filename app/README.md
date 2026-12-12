# Kraśnik Razem: frontend

Cztery ekrany demo Eko-stacji PSZOK i programu lokalnych korzyści. Czysty HTML, CSS i JS: bez buildu,
bez zależności z internetu, więc działa na hackathonowym Wi-Fi albo w ogóle bez sieci.

| Adres | Ekran | Urządzenie w demo |
|---|---|---|
| `/` | **Karta mieszkańca**: QR karty, saldo, historia, nagrody, partnerzy. Sama pokazuje „+pkt ♻️” | telefony |
| `/#city` | **Panel miasta**: kg wg materiału, CO₂, zakupy lokalne, strumień na żywo | monitor 1 |
| `/#firm` | **Kasa partnera**: naliczanie punktów za zakup, wymiana nagród, giełda współpracy firm, reset demo | druga Yoga / tablet |
| `/kiosk.html` | **Kiosk Eko-stacji**: podgląd kamery, wynik AI, korekta materiału, „Zatwierdź” palcem | Yoga w trybie namiotu |

## Uruchomienie

```bash
cd app
python mock_server.py          # albo prawdziwy server.py z gałęzi backend
```
Serwer wypisze adresy dla telefonu, panelu, kasy i kiosku. Stacja łączy się tak samo jak dotąd:
`python station.py --server http://<IP>:8000 ...`.

**Plan awaryjny bez serwera:** dwuklik `index.html`. Wszystko działa w tej jednej przeglądarce (stan
w `localStorage`), a karty `index.html`, `index.html#city` i `index.html#firm` otwarte obok siebie
synchronizują się na żywo. Kiosk bez stacji przechodzi w **tryb ręczny**: kartę i materiał wybiera się palcem.

## Pliki

```
app/
  index.html          telefon + panel miasta + kasa (routing po #)
  kiosk.html          kiosk dotykowy stacji
  assets/app.css      system wizualny (wspólne tokeny, ciemny motyw dla monitora i kiosku)
  assets/api.js       klient API + ta sama logika offline w localStorage
  assets/app.js       widoki /, #city, #firm
  assets/kiosk.js     kiosk
  assets/seed.js      dane startowe (mieszkańcy, partnerzy, nagrody, materiały)
  assets/vendor/qrcode.js   generator QR (Kazuhiko Arase, MIT)
  mock_server.py      referencyjny serwer API (tylko stdlib)
  API.md              kontrakt API dla gałęzi backend
```

## Scenariusz demo (skrót)

1. Telefon Ani (`/`): 48 pkt. W kasie (`/#firm`) „Karta demo”, 10 zł → **+10 pkt** (×2 lokalnie). Telefon sam pokazuje „+10 pkt”.
2. Eko-stacja: QR do OV9281, butelka na blat, kiosk pokazuje „Plastik 87% · ~0,05 kg”.
3. „Zatwierdź” albo SPACJA: **telefon pokazuje „+5 pkt ♻️”**, a panel miasta dolicza kilogramy.
4. W kasie MOSiR Ania wymienia 50 pkt na basen.
5. Przed pitchem: „Reset demo” w kasie partnera.

## Uwagi
- Dane startowe zmieniasz w `assets/seed.js`. Zmień je też w przeglądarce trybu offline: „Reset demo”.
- Poziom recyklingu gminy (41,2%) to **dane przykładowe**; podmieńcie je na prawdziwe z raportu gminy.
- Dźwięk przy „+pkt” zadziała dopiero po pierwszym dotknięciu ekranu (ograniczenie przeglądarek).
