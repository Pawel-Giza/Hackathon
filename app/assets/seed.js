/* Dane startowe demo. Jedno źródło dla przeglądarki (tryb offline) i mock_server.py. Musi zostać poprawnym JSON-em po "window.KR_SEED = ". */
window.KR_SEED = {
  "city": {
    "name": "Kraśnik",
    "recycling_rate": 41.2,
    "recycling_goal": 56,
    "co2_per_kg": { "Plastik": 1.5, "Papier": 0.9, "Szkło": 0.3, "Metal": 9.0, "Elektroodpad": 2.0, "Tekstylia": 3.6 }
  },
  "materials": [
    { "name": "Plastik",      "pts": 5,  "color": "#E9B500", "bin": "żółty" },
    { "name": "Papier",       "pts": 3,  "color": "#2F6FDB", "bin": "niebieski" },
    { "name": "Szkło",        "pts": 5,  "color": "#1E9E5A", "bin": "zielony" },
    { "name": "Metal",        "pts": 8,  "color": "#7C8A99", "bin": "żółty" },
    { "name": "Elektroodpad", "pts": 20, "color": "#D9473F", "bin": "PSZOK" },
    { "name": "Tekstylia",    "pts": 10, "color": "#9A5BD6", "bin": "PSZOK" }
  ],
  "residents": {
    "KR-0042-1187": { "card": "KR-0042-1187", "name": "Anna Kowalska", "points": 48 },
    "KR-0042-2210": { "card": "KR-0042-2210", "name": "Jan Nowak", "points": 12 },
    "KR-0042-3305": { "card": "KR-0042-3305", "name": "Zofia Wiśniewska", "points": 130 }
  },
  "partners": [
    { "id": "piekarnia", "name": "Piekarnia na Rynku",      "category": "Piekarnia",  "multiplier": 2, "icon": "🥖" },
    { "id": "kawiarnia", "name": "Kawiarnia Fabryczna",     "category": "Kawiarnia",  "multiplier": 2, "icon": "☕" },
    { "id": "mosir",     "name": "MOSiR Kraśnik – basen",   "category": "Sport",      "multiplier": 1, "icon": "🏊" },
    { "id": "rower",     "name": "Serwis Rowerowy Szprycha", "category": "Usługi",    "multiplier": 2, "icon": "🚲" }
  ],
  "rewards": [
    { "id": "basen",   "name": "Wejście na basen (1 h)",  "cost": 50,  "partner": "mosir" },
    { "id": "kawa",    "name": "Kawa do wyboru",          "cost": 25,  "partner": "kawiarnia" },
    { "id": "chleb",   "name": "Bochenek chleba",         "cost": 20,  "partner": "piekarnia" },
    { "id": "przeglad","name": "Przegląd roweru −50%",    "cost": 80,  "partner": "rower" }
  ],
  "board": [
    { "id": "b1", "firm": "Piekarnia na Rynku",       "kind": "need",  "text": "Szukamy lokalnego dostawcy jaj i mąki żytniej, ok. 200 kg/tydz.", "t": 0 },
    { "id": "b2", "firm": "Kawiarnia Fabryczna",      "kind": "offer", "text": "Wolna sala na 20 osób w poniedziałki – na spotkania firm, szkolenia.", "t": 0 },
    { "id": "b3", "firm": "Serwis Rowerowy Szprycha", "kind": "need",  "text": "Wspólne stoisko na Dniach Kraśnika – szukamy 2–3 firm do podziału kosztów.", "t": 0 }
  ]
};
