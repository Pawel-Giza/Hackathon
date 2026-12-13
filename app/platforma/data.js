/* Dane startowe platformy. Firmy oznaczone demo:true to przykłady do pokazu. */
window.SEED = {
  /* rejestr (zastępuje zapytanie do CEIDG/GUS w wersji demo) */
  registry: {
    "7120000000": { name:"WITABO", pkd:"10.39.Z", pkdName:"Przetwarzanie i konserwowanie owoców", regon:"000000000", addr:"ul. Przemysłowa 00, 23-200 Kraśnik", owner:"Jan Kowalski", contact:"biuro@witabo.example · 81 000 00 00", since:2009 }
  },

  /* firmy w sieci */
  firms: {
    witabo: { id:"witabo", name:"WITABO", kind:"przetwórnia", town:"Kraśnik", lat:50.936, lon:22.236, rating:4.9, reviews:23, registered:true, nip:"7120000000", since:2009,
      about:"Przetwórnia owoców z Kraśnika. Dżemy, soki, nadzienia i mrożonki, także pod marką klienta.",
      competences:["Przetwórstwo owoców","HACCP","IFS Food","Pasteryzacja","Mrożenie IQF","Produkcja pod marką klienta","Etykietowanie","Technolog żywności (2 os.)"],
      machines:[
        {name:"Kocioł warzelny próżniowy 500 l", note:"dżemy, konfitury, nadzienia", caps:["warzenie"], free:40},
        {name:"Linia rozlewnicza do słoików", note:"do 1 200 szt./h", caps:["rozlew-sloiki","etykietowanie"], free:55},
        {name:"Pasteryzator tunelowy", note:"słoiki 200–900 ml", caps:["pasteryzacja"], free:35},
        {name:"Mroźnia składowa", note:"60 palet, −24°C", caps:["mrozenie","skladowanie"], free:33}
      ],
      noTake:"zleceń poniżej 2 000 zł, mięsa i ryb",
      history:[
        {date:"03.2026", client:"Hurtownia, Lublin", what:"Dżem truskawkowy 280 g", qty:"6 000 szt.", value:41400},
        {date:"06.2026", client:"Piekarnia, Kraśnik", what:"Nadzienie wiśniowe", qty:"1,2 t", value:16800},
        {date:"08.2026", client:"Sieć sklepów", what:"Sok malinowy NFC", qty:"4 500 l", value:29250},
        {date:"10.2026", client:"Restauracja", what:"Mrożenie IQF malin", qty:"3 t", value:12600}
      ],
      opinions:[
        {who:"Hurtownia, Lublin", stars:5, text:"Słoiki z naszą etykietą, dostawa co do dnia."},
        {who:"Piekarnia, Kraśnik", stars:5, text:"Nadzienie powtarzalne w każdej partii. Polecamy."},
        {who:"Restauracja, Kraśnik", stars:4, text:"Dobra jakość, raz przesunięty odbiór o dzień."}
      ]},
    annopol: { id:"annopol", demo:true, name:"Zakład Owocowy Nadwiślański", kind:"przetwórnia", town:"Annopol", lat:50.886, lon:21.857, rating:4.5, reviews:9, registered:true, since:2001,
      about:"Przetwórnia soków i koncentratów.", competences:["Przetwórstwo owoców","HACCP"],
      machines:[{name:"Kocioł warzelny 1 000 l",caps:["warzenie"],free:5},{name:"Linia butelkowa",caps:["rozlew-butelki"],free:20}],
      history:[], opinions:[] },
    sklep: { id:"sklep", demo:true, nip:"7120000001", name:"Sklep Pod Basztą", kind:"sklep", town:"Kraśnik", lat:50.924, lon:22.219, rating:4.8, reviews:31, registered:true, since:1998,
      about:"Sklep spożywczy z lokalnymi produktami.", competences:["Handel detaliczny"], machines:[], history:[], opinions:[{who:"Piekarnia, Kraśnik",stars:5,text:"Płacą w terminie."}] },
    maliny: { id:"maliny", demo:true, name:"Grupa producentów malin", kind:"rolnik", town:"Gościeradów", lat:50.873, lon:21.999, rating:4.7, reviews:12, registered:true,
      about:"2 gospodarstwa, maliny jesienne.", stock:[{product:"maliny", t:6.0, price:9.0, unsold:false}] },
    p1: { id:"p1", demo:true, name:"Gospodarstwo sadownicze", kind:"rolnik", town:"Urzędów", lat:50.990, lon:22.143, rating:4.6, reviews:4, registered:true, stock:[{product:"porzeczka", t:2.1, price:3.5, unsold:true}] },
    p2: { id:"p2", demo:true, name:"Gospodarstwo rolne", kind:"rolnik", town:"Dzierzkowice", lat:50.966, lon:22.067, rating:4.4, reviews:2, registered:true, stock:[{product:"porzeczka", t:1.9, price:3.4, unsold:true}] },
    p3: { id:"p3", demo:true, name:"Gospodarstwo owocowe", kind:"rolnik", town:"Wilkołaz", lat:51.006, lon:22.346, rating:4.8, reviews:6, registered:true, stock:[{product:"porzeczka", t:2.4, price:3.5, unsold:true}] },
    lesne: { id:"lesne", demo:true, name:"Usługi Leśne Bór", kind:"usługi leśne", town:"Polichna", lat:50.866, lon:22.252, rating:4.8, reviews:17, registered:true, since:2010,
      about:"Ścinka i zrywka drewna dla nadleśnictw i właścicieli prywatnych lasów. 6 pilarzy, 2 ciągniki zrywkowe.", competences:["Ścinka drewna","Zrywka","Pozyskanie drewna z lasów prywatnych","Uprawnienia pilarza (6 os.)"],
      machines:[{name:"Ciągnik zrywkowy z wciągarką",caps:["zrywka"],free:40},{name:"Pilarki i sprzęt do ścinki",caps:["scinka"],free:45}],
      history:[{y:"2026",t:"Zrywka 1 800 m³ dla nadleśnictwa"},{y:"2025",t:"Pozyskanie drewna z 30 lasów prywatnych w gminie Szastarka"}],
      opinions:[{who:"Nadleśnictwo",stars:5,text:"Teren zostawiony w porządku, terminy dotrzymane."},{who:"Tartak, Annopol",stars:5,text:"Dobre kłody, dokumenty zawsze kompletne."}] },
    lesne2: { id:"lesne2", demo:true, name:"Zakład Usług Leśnych Nadwiślański", kind:"usługi leśne", town:"Annopol", lat:50.889, lon:21.862, rating:4.3, reviews:6, registered:true,
      about:"Ścinka drewna.", machines:[{name:"Pilarki",caps:["scinka"],free:10}], history:[], opinions:[] },
    las1: { id:"las1", demo:true, name:"Las prywatny (4 ha)", kind:"las", town:"Trzydnik Duży", lat:50.848, lon:22.142, rating:4.6, reviews:2, registered:true, about:"Sosna 70–80 lat, do cięcia zgodnie z uproszczonym planem urządzenia lasu.", stock:[{product:"drewno sosnowe", t:170, price:210, unsold:true}] },
    las2: { id:"las2", demo:true, name:"Wspólnota leśna", kind:"las", town:"Gościeradów", lat:50.862, lon:22.012, rating:4.7, reviews:5, registered:true, about:"Wspólnota 11 właścicieli, sosna i modrzew.", stock:[{product:"drewno sosnowe", t:140, price:215, unsold:true}] },
    las3: { id:"las3", demo:true, name:"Las prywatny (3 ha)", kind:"las", town:"Szastarka", lat:50.842, lon:22.310, rating:4.5, reviews:1, registered:true, about:"Sosna, dojazd drogą gruntową.", stock:[{product:"drewno sosnowe", t:160, price:220, unsold:true}] },
    las4: { id:"las4", demo:true, name:"Las prywatny (5 ha)", kind:"las", town:"Zakrzówek", lat:50.955, lon:22.380, rating:4.4, reviews:2, registered:true, about:"Sosna po trzebieży.", stock:[{product:"drewno sosnowe", t:190, price:205, unsold:true}] },
    p4: { id:"p4", demo:true, name:"Gospodarstwo rodzinne", kind:"rolnik", town:"Zakrzówek", lat:50.947, lon:22.375, rating:4.5, reviews:3, registered:true, stock:[{product:"porzeczka", t:1.8, price:3.6, unsold:true}] }
  },


  /* firmy losowane przy rejestracji (przycisk pióra). Wszystkie przykładowe. */
  pool: [
    { nip:"7124444444", pick:true, reg:{ name:"Delikatesy Jagódka", pkd:"47.11.Z", pkdName:"Sprzedaż detaliczna z przewagą żywności", regon:"000000004", addr:"ul. Lubelska 00, 23-200 Kraśnik", owner:"Anna Lis", contact:"sklep@jagodka.example · 81 000 00 04", since:2011 },
      firm:{ kind:"sklep", town:"Kraśnik", lat:50.929, lon:22.207, about:"Sklep spożywczy z półką „produkty z Kraśnika”. Dżemy, soki, pieczywo i nabiał od lokalnych dostawców.", noTake:"produktów bez etykiety i daty ważności" },
      competences:["Sprzedaż detaliczna","Półka produktów lokalnych","Kasa fiskalna online","Sklep internetowy z odbiorem","Dostawa do klienta","Sprzedawca (6 os.)"],
      machines:[
        {name:"Komora chłodnicza", note:"8 m³, 2–6°C", caps:["skladowanie"], free:30},
        {name:"Samochód dostawczy z chłodnią", note:"do 1 t", caps:["transport"], free:45},
        {name:"Powierzchnia sprzedaży", note:"240 m², 2 półki lokalne", caps:["sprzedaz"], free:20}],
      rows:[["02.2026","Piekarnia, Kraśnik","Pieczywo codziennie","9 000 szt.","13 500"],["04.2026","Przetwórnia, Kraśnik","Dżemy 280 g","1 200 szt.","9 600"],["07.2026","Gospodarstwo, Urzędów","Truskawki","800 kg","8 800"],["10.2026","Mleczarnia","Sery lokalne","600 kg","21 000"]] },
    { nip:"7125555555", pick:true, reg:{ name:"Tartak Drewpal", pkd:"16.24.Z", pkdName:"Produkcja opakowań drewnianych (palety, skrzynki)", regon:"000000005", addr:"Dzierzkowice 00, 23-251 Dzierzkowice", owner:"Tomasz Wójcik", contact:"biuro@drewpal.example · 81 000 00 05", since:2004 },
      firm:{ kind:"tartak", town:"Dzierzkowice", lat:50.964, lon:22.072, about:"Tartak z lasów lubelskich. Robimy palety EUR, skrzynki na owoce i warzywa, a na zlecenie tniemy i suszymy drewno.", noTake:"pojedynczych desek i drewna opałowego" },
      competences:["Palety EUR (licencja EPAL)","Skrzynki na owoce i warzywa","Fumigacja i suszenie IPPC","Cięcie drewna na wymiar","Suszarnia komorowa","Operator wózka UDT (3 os.)"],
      machines:[
        {name:"Linia do palet", note:"do 600 palet / dzień", caps:["palety"], free:35},
        {name:"Gwoździarka do skrzynek", note:"do 1 500 skrzynek / dzień", caps:["skrzynki"], free:50},
        {name:"Suszarnia komorowa", note:"60 m³ drewna", caps:["suszenie"], free:30},
        {name:"Trak taśmowy", note:"kłody do 60 cm", caps:["ciecie-drewna"], free:25}],
      rows:[["02.2026","Przetwórnia, Kraśnik","Palety EUR","1 200 szt.","62 400"],["05.2026","Grupa producentów, Gościeradów","Skrzynki na maliny 2 kg","4 000 szt.","22 000"],["07.2026","Sad, Urzędów","Skrzynie na jabłka 300 kg","150 szt.","27 000"],["10.2026","Stolarnia, Wilkołaz","Suszenie drewna dębowego","40 m³","9 600"]] },
    { nip:"7126666666", pick:true, reg:{ name:"Sklep Spożywczy Kłos", pkd:"47.11.Z", pkdName:"Sprzedaż detaliczna z przewagą żywności", regon:"000000006", addr:"Zakrzówek 00, 23-213 Zakrzówek", owner:"Maria Kowalczyk", contact:"klos@sklep.example · 81 000 00 06", since:1999 },
      firm:{ kind:"sklep", town:"Zakrzówek", lat:50.949, lon:22.372, about:"Wiejski sklep spożywczy. Sprzedajemy produkty od sąsiadów z gminy.", noTake:"towaru bez faktury" },
      competences:["Sprzedaż detaliczna","Produkty od rolników","Kasa fiskalna online","Sprzedawca (3 os.)"],
      machines:[
        {name:"Lada chłodnicza", note:"3 m", caps:["skladowanie"], free:20},
        {name:"Magazyn", note:"40 m²", caps:["skladowanie"], free:35}],
      rows:[["03.2026","Gospodarstwo, Zakrzówek","Jaja","6 000 szt.","4 200"],["06.2026","Piekarnia, Kraśnik","Pieczywo","7 000 szt.","9 800"],["09.2026","Przetwórnia, Kraśnik","Soki 1 l","900 szt.","6 300"]] },
    { nip:"7121111111", reg:{ name:"Metal-Tech Kraśnik", pkd:"25.62.Z", pkdName:"Obróbka mechaniczna elementów metalowych", regon:"000000001", addr:"ul. Fabryczna 00, 23-204 Kraśnik", owner:"Adam Nowak", contact:"biuro@metaltech.example · 81 000 00 01", since:2012 },
      firm:{ kind:"zakład metalowy", town:"Kraśnik", lat:50.912, lon:22.245, about:"Obróbka CNC, spawanie i malowanie proszkowe. Podwykonawca dla przemysłu maszynowego.", noTake:"pojedynczych sztuk poniżej 500 zł" },
      competences:["Obróbka CNC","Programowanie CNC (Fanuc, Heidenhain)","Spawanie TIG/MIG","Malowanie proszkowe","Pomiary 3D","Rysunek techniczny","ISO 9001","Operator CNC (4 os.)"],
      machines:[
        {name:"Frezarka 5-osiowa CNC", note:"stół 800 × 600 mm", caps:["cnc"], free:30},
        {name:"Tokarka CNC z osią C", note:"Ø do 350 mm", caps:["cnc"], free:45},
        {name:"Kabina malowania proszkowego", note:"detale do 3 m, piec 200°C", caps:["malowanie"], free:50},
        {name:"Prasa krawędziowa 160 t", note:"gięcie blach do 3 m", caps:["giecie"], free:20}],
      rows:[["02.2026","Producent maszyn, Kraśnik","Wałki napędowe","120 szt.","18 400"],["05.2026","Zakład, Lublin","Obudowy stalowe malowane","300 szt.","26 700"],["07.2026","Firma rolnicza","Wsporniki do przyczep","80 szt.","9 600"],["09.2026","Producent, Stalowa Wola","Detale frezowane 5-osiowo","45 szt.","22 300"],["11.2026","Ślusarnia, Kraśnik","Malowanie bram","14 szt.","5 900"]] },
    { nip:"7122222222", reg:{ name:"Piekarnia Pod Lipami", pkd:"10.71.Z", pkdName:"Produkcja pieczywa i wyrobów ciastkarskich", regon:"000000002", addr:"ul. Lubelska 00, 23-200 Kraśnik", owner:"Ewa Wiśniewska", contact:"zamowienia@podlipami.example · 81 000 00 02", since:1994 },
      firm:{ kind:"piekarnia", town:"Kraśnik", lat:50.927, lon:22.214, about:"Rodzinna piekarnia i cukiernia. Pieczywo na zakwasie, ciasta, catering dla szkół.", noTake:"zamówień poniżej 300 zł" },
      competences:["Wypiek pieczywa","Cukiernictwo","HACCP","Pieczywo na zakwasie","Catering dla szkół","Transport chłodniczy","Mistrz piekarski (2 os.)"],
      machines:[
        {name:"Piec wsadowy 10-półkowy", note:"do 800 bułek/h", caps:["wypiek"], free:25},
        {name:"Piec obrotowy", note:"ciasta i drożdżówki", caps:["wypiek"], free:35},
        {name:"Komora chłodnicza", note:"12 m³", caps:["skladowanie"], free:40}],
      rows:[["01.2026","Szkoła Podstawowa","Bułki na drugie śniadanie","18 000 szt.","12 600"],["04.2026","Sklep, Kraśnik","Chleb na zakwasie","2 400 szt.","14 400"],["06.2026","Wesele","Tort i ciasta","1 komplet","4 800"],["09.2026","Przedszkole","Drożdżówki","6 000 szt.","9 000"]] },
    { nip:"7123333333", reg:{ name:"Stolarnia Drewbud", pkd:"31.09.Z", pkdName:"Produkcja pozostałych mebli", regon:"000000003", addr:"Wilkołaz 00, 23-212 Wilkołaz", owner:"Piotr Zieliński", contact:"biuro@drewbud.example · 81 000 00 03", since:2006 },
      firm:{ kind:"stolarnia", town:"Wilkołaz", lat:51.004, lon:22.341, about:"Meble na wymiar dla firm, szkół i biur. Własna frezarka CNC do drewna.", noTake:"pojedynczych napraw" },
      competences:["Meble na wymiar","Frezowanie CNC drewna","Lakiernictwo","Montaż u klienta","Projektowanie 3D","Stolarz (5 os.)"],
      machines:[
        {name:"Ploter CNC do drewna", note:"2 100 × 3 100 mm", caps:["cnc-drewno"], free:40},
        {name:"Okleiniarka krawędzi", note:"do 1 000 mb/dzień", caps:["stolarka"], free:55},
        {name:"Kabina lakiernicza", note:"lakiery wodne", caps:["lakierowanie"], free:30}],
      rows:[["03.2026","Szkoła, Kraśnik","Szafki do szatni","60 szt.","27 000"],["06.2026","Biuro rachunkowe","Zabudowa biura","1 komplet","18 500"],["08.2026","Gabinet","Meble recepcyjne","1 komplet","11 200"],["10.2026","Urząd Gminy","Regały archiwalne","24 szt.","9 800"]] }
  ],

  /* giełda zleceń */
  offers: [
    {id:"o1", trips:2, vehicle:"dostawczy", title:"Przecier malinowy 1,5 t dla piekarni", by:"Piekarnia, Kraśnik", town:"Kraśnik", lat:50.928, lon:22.210, needs:["warzenie"], budget:19500, due:"20.01.2027", days:4, margin:3900, clientRating:4.7, clientJobs:12, cat:"Spożywcza",
      why:["Kocioł warzelny ma w styczniu {free_warzenie}% wolnych mocy, więc zlecenie zapełni przestój.","Nie potrzebujesz nowych maszyn ani ludzi. Robiłeś już nadzienie wiśniowe dla piekarni.","Zleceniodawca płaci w terminie (12 zleceń, 4,7★). Odbiera sam."]},
    {id:"o2", trips:2, vehicle:"ciężarówka", title:"Przechowanie 12 palet truskawek w mroźni", by:"Gospodarstwo, Urzędów", town:"Urzędów", lat:50.990, lon:22.143, needs:["skladowanie"], budget:7200, due:"01–03.2027", days:60, margin:4100, clientRating:4.6, clientJobs:3, cat:"Spożywcza",
      why:["Mroźnia ma 20 wolnych palet.","Stały przychód przez 3 miesiące bez dodatkowej pracy.","Gospodarstwo jest 9 km od Ciebie."]},
    {id:"o3", trips:2, vehicle:"dostawczy", title:"Etykietowanie 5 000 słoików miodu", by:"Pasieka, Wilkołaz", town:"Wilkołaz", lat:51.006, lon:22.346, needs:["etykietowanie"], budget:2600, due:"luty 2027", days:1, margin:1300, clientRating:4.9, clientJobs:5, cat:"Spożywcza",
      why:["Linia słoików ma 55% wolnych mocy.","Jeden dzień pracy.","Wartość tuż powyżej Twojego progu 2 000 zł."]},
    {id:"o4", trips:2, vehicle:"dostawczy", title:"Malowanie proszkowe 400 elementów", by:"Zakład ślusarski, Kraśnik", town:"Kraśnik", lat:50.920, lon:22.230, needs:["malowanie"], budget:14000, due:"15.02.2027", days:6, margin:4200, clientRating:4.6, clientJobs:9, cat:"Metalowa",
      why:["Kabina malowania ma połowę mocy wolną.","Detale mieszczą się w kabinie bez podziału.","Zakład jest 1 km od Ciebie."]},
    {id:"o5", trips:2, vehicle:"dostawczy", title:"Frezowanie CNC 5-osiowe, 60 detali", by:"Producent maszyn, Kraśnik", town:"Kraśnik", lat:50.915, lon:22.240, needs:["cnc"], budget:22000, due:"marzec 2027", days:8, margin:7100, clientRating:4.8, clientJobs:21, cat:"Metalowa",
      why:["Frezarka 5-osiowa ma 30% wolnych mocy.","Robiłeś podobne detale dla producenta ze Stalowej Woli.","Stały klient z Kraśnika, 21 zleceń na platformie."]},
    {id:"o7", trips:100, vehicle:"dostawczy", title:"Bułki dla 2 szkół, dostawa codzienna", by:"Szkoła Podstawowa, Kraśnik", town:"Kraśnik", lat:50.921, lon:22.226, needs:["wypiek"], budget:24000, due:"luty–czerwiec 2027", days:100, margin:6200, clientRating:4.8, clientJobs:7, cat:"Spożywcza",
      why:["Piec wsadowy ma rano wolne moce.","Stały odbiorca na 5 miesięcy, płatność miesięczna.","Szkoła jest 1 km od piekarni."]},
    {id:"o8", trips:3, vehicle:"dostawczy", title:"12 biurek i szafy do biura KCPiI", by:"KCPiI Kraśnik", town:"Kraśnik", lat:50.926, lon:22.222, needs:["cnc-drewno","stolarka"], budget:31000, due:"marzec 2027", days:12, margin:8900, clientRating:4.9, clientJobs:15, cat:"Usługi",
      why:["Ploter CNC ma 40% wolnych mocy.","Robiłeś już zabudowę biura.","Zleceniodawca publiczny, płaci w terminie."]},
    {id:"o9", trips:3, vehicle:"ciężarówka", title:"Spawanie konstrukcji wiaty, 2 t stali", by:"Gospodarstwo, Zakrzówek", town:"Zakrzówek", lat:50.947, lon:22.375, needs:["cnc","malowanie"], budget:16500, due:"kwiecień 2027", days:5, margin:4700, clientRating:4.5, clientJobs:2, cat:"Metalowa",
      why:["Kabina malowania ma 50% wolnych mocy.","Cięcie i malowanie w jednym miejscu.","Klient z powiatu, 15 km."]},
    {id:"o10", trips:12, vehicle:"ciężarówka", title:"Transport chłodniczy 20 palet tygodniowo do Lublina", by:"Sad owocowy, Urzędów", town:"Urzędów", lat:50.990, lon:22.143, needs:["transport"], budget:18000, due:"marzec–maj 2027", days:12, margin:5200, clientRating:4.7, clientJobs:6, cat:"Usługi",
      why:["Samochody chłodnie mają 40% wolnych kursów.","Wracasz z Lublina pusty, więc ten kurs to czysty zysk.","Sad jest kilkanaście km od Twojej bazy."]},
    {id:"o11", trips:2, vehicle:"ciężarówka", title:"Skrzynki na maliny 2 kg, 3 000 szt. przed sezonem", by:"Grupa producentów malin, Gościeradów", town:"Gościeradów", lat:50.873, lon:21.999, needs:["skrzynki"], budget:16500, due:"do 15.06.2027", days:3, margin:4600, clientRating:4.7, clientJobs:12, cat:"Usługi",
      why:["Gwoździarka ma 50% wolnych mocy w maju.","Robiłeś już skrzynki dla tej grupy, więc wzór jest gotowy.","Maliny z tych skrzynek pojadą do WITABO na dżem: zlecenie wspiera lokalny łańcuch."]},
    {id:"o12", trips:5, vehicle:"ciężarówka", title:"Palety EUR 200 szt. co miesiąc dla przetwórni", by:"WITABO, Kraśnik", town:"Kraśnik", lat:50.936, lon:22.236, needs:["palety"], budget:12400, due:"luty–czerwiec 2027", days:10, margin:3100, clientRating:4.9, clientJobs:14, cat:"Usługi",
      why:["Stały odbiorca na 5 miesięcy: WITABO wysyła dżem do sklepów na paletach.","Linia do palet ma 35% wolnych mocy.","Przetwórnia jest kilkanaście km od tartaku."]},
    {id:"o6", title:"Wspólny zakup energii, grupa 12 firm", by:"KCPiI Kraśnik", town:"Kraśnik", lat:50.926, lon:22.222, needs:[], budget:0, due:"do 31.01.2027", days:0, cat:"Usługi", group:true}
  ],

  /* katalog maszyn, których może brakować do kontraktu */
  machineCatalog: {
    przecieranie: { name:"Przecieraczka do porzeczki z podgrzewaczem", price:62000, leaseMonths:36, lease:1900, leadWeeks:6,
      uses:["dżemy kwaśne","przecier do jogurtów","soki i nektary","sosy do mięs","nadzienia dla piekarni","przecier dla innych przetwórni"], extraMarginYear:40000 },
    "wywoz-drewna": { name:"Przyczepa leśna z żurawiem (HDS)", price:118000, leaseMonths:36, lease:3200, leadWeeks:5,
      uses:["wywóz drewna z małych lasów prywatnych","dostawy kłód dla tartaków","porządkowanie lasów gminnych","transport słupów i kamienia","usuwanie wiatrołomów"], extraMarginYear:48000 }
  },

  /* przykładowe wpisy do autouzupełniania (przycisk pióra) */
  /* profile dopasowania: teksty i stawki dla różnych łańcuchów (wartości szacunkowe) */
  profiles: {
    dzem: { procPlural:"przetwórnie", procAlt:"Inne przetwórnie, które sprawdziliśmy", supScan:"Szukam surowca u lokalnych rolników", supMany:"gospodarstwa", supFrom:"rolników",
      labour:["Praca i energia",1.7], transportRate:4.7, altLabel:"Hurtownia", km0:380, altPrice:9.1, buyerBen:"lokalny produkt taniej niż z hurtowni", defaultBudget:8.5,
      missWhy:"Porzeczka da dżemowi naturalnie kwaśny smak bez kwasku cytrynowego.", extraTxt:"Nowe produkty z porzeczki", newLine:"Nowa linia produktów z porzeczki",
      unsoldBen:"Rolnicy z porzeczką", unsoldWhat:"niesprzedanej porzeczki", unsoldPrice:3.5,
      risk:["Słabszy zbiór malin","Zapas w mroźni przetwórni i drugi dostawca w rezerwie."] },
    drewno: { procPlural:"firmy leśne", procAlt:"Inne firmy leśne, które sprawdziliśmy", supScan:"Szukam drewna u właścicieli lasów w powiecie", supMany:"lasy", supFrom:"lasów",
      labour:["Ścinka, zrywka, paliwo",52], transportRate:11, altLabel:"Drewno spoza powiatu", km0:140, altPrice:365, buyerBen:"drewno bliżej i taniej niż z przetargów spoza powiatu", defaultBudget:330,
      missWhy:"Przyczepa z żurawiem wywiezie drewno z małych lasów prywatnych, do których nie wjedzie duży transport.", extraTxt:"Wywóz drewna dla innych tartaków i gmin", newLine:"Nowa usługa: wywóz drewna z lasów prywatnych",
      unsoldBen:"Właściciele małych lasów", unsoldWhat:"drewna, którego nikt nie odbierał", unsoldPrice:212,
      risk:["Roztopy i nieprzejezdne drogi leśne","Zrywka przy zamarzniętym gruncie i 2 tygodnie zapasu na placu tartaku."] }
  },

  demo: {
    nip:"7120000000",
    realizations:[
      ["03.2026","Hurtownia, Lublin","Dżem truskawkowy 280 g","6 000 szt.","41 400"],
      ["06.2026","Piekarnia, Kraśnik","Nadzienie wiśniowe","1,2 t","16 800"],
      ["08.2026","Sieć sklepów","Sok malinowy NFC","4 500 l","29 250"],
      ["10.2026","Restauracja","Mrożenie IQF malin","3 t","12 600"],
      ["11.2026","Sklep, Kraśnik","Konfitura wiśniowa","1 800 szt.","11 700"]
    ],
    needWood:{ title:"Drewno sosnowe z lasów w powiecie, 600 m³", desc:"Szukamy dostaw kłód sosnowych (dłużyce) z lasów prywatnych w powiecie kraśnickim, ze ścinką, zrywką i wywozem na nasz plac. Stałe dostawy przez 4 miesiące.",
      qty:"600", unit:"m³", offersBy:"2026-12-20", from:"2027-01-11", to:"2027-04-30", dur:4, freq:"2.17", budget:"330", logistics:"Dostawa na plac tartaku, rozładunek dźwigiem", ai:"Drewno z lasów w powiecie, najkrótszy wywóz, dokumenty pochodzenia drewna.", flex:3 },
    need:{ title:"Stały kontrakt: kwaśny dżem malinowy", desc:"Szukamy lokalnego producenta kwaśnego dżemu malinowego w słoikach 280 g, pod naszą etykietą. Chcemy stałych dostaw przez kilka miesięcy.",
      qty:"10 000", unit:"szt.", offersBy:"2027-01-10", from:"2027-02-01", to:"2027-06-30", dur:5, freq:"1", budget:"8,50", logistics:"Dostawa do sklepu, 2 000 szt. co miesiąc", ai:"Owoce z powiatu, jak najkrótszy łańcuch, bez kwasku cytrynowego.", flex:2 }
  }
};
