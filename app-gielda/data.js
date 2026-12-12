// =====================================================================
//  DANE GIEŁDY: ten plik może edytować każdy (teksty, liczby, gospodarstwa).
//  Zachowaj przecinki i cudzysłowy. Gospodarstwa i firmy poniżej to PRZYKŁADY,
//  a nie prawdziwe podmioty. Położenia są przybliżone (środek gminy).
// =====================================================================

const DATA = {
  appName: "Kraśnik Razem: Giełda",
  slogan: "Zamówienie jednej firmy to przychód drugiej.",
  center: [50.93, 22.17],

  // Ceny i założenia (źródła w README)
  marginPerKg: 0.5, // marża skupu ok. 0,44–0,59 zł/kg (UOKiK, sezon 2023): zostaje u rolnika przy sprzedaży bezpośredniej (szacunek)

  products: {
    malina_p: { icon: "🍓", name: "Malina przemysłowa", price: 15.5 }, // 14,50–16,50 zł/kg, X 2026 (sad24.pl)
    malina_d: { icon: "🫐", name: "Malina deserowa", price: 20.0 },    // przykładowa cena
    porzeczka: { icon: "🍇", name: "Porzeczka", price: 4.0 },          // przykładowa cena
  },

  // Kupujący (przykłady)
  buyers: [
    { id: "b1", name: "Przetwórnia owoców (przykład)", place: "Strefa Inwestycji Kraśnik", lat: 50.912, lng: 22.255, pkd: "10.39" },
    { id: "b2", name: "Cukiernia (przykład)", place: "Kraśnik, ul. Lubelska", lat: 50.925, lng: 22.225, pkd: "10.71" },
    { id: "b3", name: "Chłodnia (przykład)", place: "Zakrzówek", lat: 50.947, lng: 22.380, pkd: "52.10" },
  ],

  // Gospodarstwa (przykłady). available = ile ton mogą sprzedać w sezonie
  farms: [
    { id: "g1", name: "Gospodarstwo Malinowe (przykład)", gmina: "Urzędów", lat: 50.995, lng: 22.145, ha: 4, available: 2.0, products: ["malina_p", "malina_d"], online: true },
    { id: "g2", name: "Sad Pod Lasem (przykład)", gmina: "Dzierzkowice", lat: 50.965, lng: 22.050, ha: 6, available: 3.0, products: ["malina_p", "porzeczka"], online: true },
    { id: "g3", name: "Gospodarstwo Rodzinne (przykład)", gmina: "Wilkołaz", lat: 51.017, lng: 22.340, ha: 2, available: 1.0, products: ["malina_p"], online: false },
    { id: "g4", name: "Plantacja na Wzgórzu (przykład)", gmina: "Szastarka", lat: 50.875, lng: 22.320, ha: 3, available: 1.5, products: ["malina_p", "malina_d"], online: true },
    { id: "g5", name: "Owoce z Doliny (przykład)", gmina: "Trzydnik Duży", lat: 50.860, lng: 22.150, ha: 5, available: 2.5, products: ["malina_p", "porzeczka"], online: false },
    { id: "g6", name: "Gospodarstwo Zielone (przykład)", gmina: "Gościeradów", lat: 50.870, lng: 22.000, ha: 3, available: 1.5, products: ["malina_p"], online: true },
    { id: "g7", name: "Jagodowy Zakątek (przykład)", gmina: "Annopol", lat: 50.885, lng: 21.860, ha: 7, available: 4.0, products: ["malina_p", "porzeczka"], online: true },
    { id: "g8", name: "Sad u Kowala (przykład)", gmina: "Zakrzówek", lat: 50.950, lng: 22.370, ha: 2, available: 1.0, products: ["malina_p", "malina_d"], online: true },
  ],

  // Inne firmy w katalogu (feed branżowy / "znajdź najbliżej"); branże = grupy PKD
  directory: [
    { name: "Transport chłodniczy (przykład)", branch: "TSL", pkd: "49.41", lat: 50.930, lng: 22.230, offer: "Przewóz owoców chłodnią, 1–5 t" },
    { name: "Hurtownia opakowań (przykład)", branch: "Handlowa", pkd: "46.76", lat: 50.920, lng: 22.210, offer: "Łubianki, skrzynki, palety" },
    { name: "Biuro rachunkowe (przykład)", branch: "Finansowo-prawna", pkd: "69.20", lat: 50.926, lng: 22.222, offer: "Umowy kontraktacji, faktury RR" },
    { name: "Serwis maszyn rolniczych (przykład)", branch: "Mechaniczno-motoryzacyjna", pkd: "33.12", lat: 50.940, lng: 22.200, offer: "Naprawa kombajnów do owoców" },
    { name: "Piekarnia (przykład)", branch: "Spożywcza", pkd: "10.71", lat: 50.928, lng: 22.218, offer: "Kupuje owoce do wypieków" },
  ],

  // Dane demonstracyjne na start panelu (nie są prawdziwe)
  cityStart: { firms: 18, farms: 27, meetings: 23, deals: 4, tons: 11.5, zl: 178250 },

  // Cele na rok 1 (szacunek na podstawie skali programów w Katowicach i Toruniu)
  targets: { firms: 40, meetings: 50, conversion: 0.10 },
};
