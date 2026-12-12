# Kraśnik Razem: backend

Backend giełdy współpracy lokalnych firm (KRAS/HACK 2026, wyzwanie 01). Node.js 22.5+ bez żadnych pakietów, baza SQLite wbudowana w Node (`data/gielda.db`).

## Uruchomienie
```
node server.js          # port 8080
node server.js 9000     # inny port
npm test                # test całego scenariusza demo (24 sprawdzenia, osobna baza w pamięci)
```
Przy starcie serwer wypisuje adres dla frontendu, np. `http://192.168.1.23:8080`. Ten adres wpisuje zespół frontendu.

## Drugi komputer (frontend) nie łączy się?
1. Oba komputery w tej samej sieci Wi-Fi (sieć hackathonu może blokować ruch między urządzeniami; wtedy hotspot z telefonu).
2. Zapora Windows: przy pierwszym starcie zezwól Node.js na sieć prywatną. Albo raz, w PowerShell jako administrator:
   `New-NetFirewallRule -DisplayName "Krasnik API 8080" -Direction Inbound -Protocol TCP -LocalPort 8080 -Action Allow`
3. Test z drugiego komputera: `http://<IP>:8080/api/health` w przeglądarce.

## Pliki
| Plik | Co tam jest |
|---|---|
| `server.js` | wszystkie endpointy, agregacja dostawców, powiadomienia, panel miasta, SSE |
| `db.js` | schemat bazy, produkty, 21 branż, założenia (marża, prowizja, cele), dane demo |
| `API.md` | **kontrakt dla frontendu** |
| `smoke.mjs` | test scenariusza demo |

## Założenia i źródła
- Cena malin przemysłowych 15,5 zł/kg (skupy pod Kraśnikiem, X 2026, sad24.pl); marża skupu ok. 0,5 zł/kg (UOKiK, 0,44–0,59 zł/kg, sezon 2023); prowizja 1% (propozycja).
- Firmy, gospodarstwa i liczby startowe panelu (`baseline`) to **dane demonstracyjne**.
- Uprawnienia są uproszczone na demo (nagłówek `X-Firm-Id`, bez haseł). Przed prawdziwym wdrożeniem: logowanie, RODO, regulamin.
