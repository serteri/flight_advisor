// Seat maps: English (the key), Turkish, German.

type Row = [english: string, tr: string, de: string];

/** "about 18 in" — approximate widths and pitches. */
const about = (size: string): Row => [`about ${size} in`, `yaklaşık ${size.replace('.', ',')} inç`, `ca. ${size.replace('.', ',')} Zoll`];
const exact = (size: string): Row => [`${size} in`, `${size.replace('.', ',')} inç`, `${size.replace('.', ',')} Zoll`];
/** "349-seat 2-class" and the named variants. */
const variant = (seats: number, classes: number, extra = '', extraTr = extra, extraDe = extra): Row => [
    `${seats}-seat ${classes}-class${extra ? ` (${extra})` : ''}`,
    `${seats} koltuk, ${classes} sınıf${extraTr ? ` (${extraTr})` : ''}`,
    `${seats} Sitze, ${classes} Klassen${extraDe ? ` (${extraDe})` : ''}`,
];
const bed = (name: string): Row => [`${name} lie-flat bed`, `${name} tam yatan koltuk`, `${name}: komplett flaches Bett`];

export const SEATS_TEXT: Row[] = [
    ['Airline seat maps: every row and seat', 'Uçak koltuk planları: her sıra, her koltuk', 'Sitzpläne: jede Reihe, jeder Sitz'],
    ['Row-by-row seat maps for Turkish Airlines, Emirates, Qantas, Singapore Airlines and Lufthansa long-haul aircraft, with seats to pick and avoid.', 'Turkish Airlines, Emirates, Qantas, Singapore Airlines ve Lufthansa uzun menzilli uçakları için sıra sıra koltuk planları; seçilecek ve kaçınılacak koltuklar.', 'Reihe-für-Reihe-Sitzpläne der Langstreckenflugzeuge von Turkish Airlines, Emirates, Qantas, Singapore Airlines und Lufthansa mit guten und schlechten Plätzen.'],
    ['Which seat should you pick?', 'Hangi koltuğu seçmelisiniz?', 'Welchen Sitz sollten Sie wählen?'],
    ['Row-by-row maps of specific airline cabins, with every seat. Free, no sign-in.', 'Belirli havayolu kabinlerinin her koltuğu gösteren sıra sıra planları. Ücretsiz, giriş gerekmez.', 'Reihe-für-Reihe-Pläne bestimmter Kabinen mit jedem Sitz. Kostenlos, ohne Anmeldung.'],
    ['{airline} {aircraft} seat map ({n} seats)', '{airline} {aircraft} koltuk planı ({n} koltuk)', 'Sitzplan {airline} {aircraft} ({n} Sitze)'],
    ['Row-by-row seat map of the {airline} {aircraft}, {variant}: every seat, exits, lavatories and which seats to pick or avoid.', '{airline} {aircraft} sıra sıra koltuk planı, {variant}: tüm koltuklar, çıkışlar, tuvaletler ve seçilecek ya da kaçınılacak yerler.', 'Reihe-für-Reihe-Sitzplan {airline} {aircraft}, {variant}: alle Sitze, Ausgänge, Toiletten sowie gute und schlechte Plätze.'],
    ['← All seat maps', '← Tüm koltuk planları', '← Alle Sitzpläne'],
    ['{airline} {aircraft} seat map', '{airline} {aircraft} koltuk planı', 'Sitzplan {airline} {aircraft}'],
    ['All', 'Tümü', 'Alle'],
    ['Airline', 'Havayolu', 'Airline'],
    ['Aircraft', 'Uçak', 'Flugzeug'],
    ['No seat map for that combination yet.', 'Bu seçim için henüz koltuk planı yok.', 'Für diese Kombination gibt es noch keinen Sitzplan.'],
    ['{n} seats', '{n} koltuk', '{n} Sitze'],
    ['Cabin', 'Kabin', 'Kabine'],
    ['Seats', 'Koltuk', 'Sitze'],
    ['Layout', 'Dizilim', 'Anordnung'],
    ['Pitch (approx.)', 'Diz mesafesi (yaklaşık)', 'Sitzabstand (ca.)'],
    ['Width', 'Genişlik', 'Breite'],
    ['Width (approx.)', 'Genişlik (yaklaşık)', 'Breite (ca.)'],
    ['Seat widths from the official {airline} page', 'Koltuk genişlikleri resmî {airline} sayfasından alınmıştır', 'Sitzbreiten von der offiziellen Seite von {airline}'],
    ['Checked {date}. Layout and pitch are not yet checked against the airline.', '{date} tarihinde kontrol edildi. Dizilim ve diz mesafesi henüz havayoluyla karşılaştırılmadı.', 'Geprüft am {date}. Anordnung und Sitzabstand sind noch nicht mit der Airline abgeglichen.'],
    ['This map has not yet been checked against {airline}.', 'Bu plan henüz {airline} bilgileriyle karşılaştırılmadı.', 'Dieser Plan ist noch nicht mit {airline} abgeglichen.'],
    ['FlightAgent is not affiliated with {airline}.', 'FlightAgent’ın {airline} ile bir bağlantısı yoktur.', 'FlightAgent steht in keiner Verbindung zu {airline}.'],
    ["Unofficial cabin reference maps. Pitch, width, and seat notes are approximate and, unless a source is shown, have not been checked against the airline. Airlines change configurations and swap aircraft—always verify on your airline's official seat map before selecting or paying for a seat.", 'Resmî olmayan kabin başvuru planlarıdır. Diz mesafesi, genişlik ve koltuk notları yaklaşıktır ve kaynak gösterilmedikçe havayoluyla karşılaştırılmamıştır. Havayolları dizilim ve uçak değiştirebilir; koltuk seçmeden veya ödemeden önce havayolunuzun resmî koltuk planından doğrulayın.', 'Inoffizielle Kabinenpläne. Sitzabstand, Breite und Hinweise sind Näherungswerte und, sofern keine Quelle angegeben ist, nicht mit der Airline abgeglichen. Airlines ändern Konfigurationen und tauschen Flugzeuge — prüfen Sie vor der Sitzwahl oder Zahlung immer den offiziellen Sitzplan.'],

    // Map view
    ['Seat {id}', '{id} numaralı koltuk', 'Sitz {id}'],
    ['Exit', 'Çıkış', 'Ausgang'],
    ['Lavatory', 'Tuvalet', 'Toilette'],
    ['Galley', 'Mutfak', 'Bordküche'],
    ['Over the wing', 'Kanat üstü', 'Über dem Flügel'],
    ['Highlight seats by priority', 'Önceliğe göre koltukları vurgula', 'Sitze nach Priorität hervorheben'],
    ['{n} seats match.', '{n} koltuk uyuyor.', '{n} passende Sitze.'],
    ['Extra legroom / good pick', 'Geniş diz mesafesi / iyi seçim', 'Mehr Beinfreiheit / gute Wahl'],
    ['Bulkhead or limited recline', 'Bölme arkası veya kısıtlı yatma', 'Trennwandplatz oder eingeschränkt verstellbar'],
    ['Next to a lavatory', 'Tuvalet yanı', 'Neben einer Toilette'],
    ['Wing', 'Kanat', 'Flügel'],
    ['Front · Cockpit', 'Ön · Kokpit', 'Vorn · Cockpit'],
    ['Hover or tap a seat to inspect it.', 'İncelemek için bir koltuğun üzerine gelin veya dokunun.', 'Fahren Sie über einen Sitz oder tippen Sie ihn an.'],
    ['Close', 'Kapat', 'Schließen'],
    ['pitch {pitch}', 'diz mesafesi: {pitch}', 'Sitzabstand: {pitch}'],
    ['width {width}', 'genişlik: {width}', 'Breite: {width}'],
    ['Window seat.', 'Pencere kenarı.', 'Fensterplatz.'],
    ['One of a two-seat block.', 'İkili koltuk bloğunda.', 'Teil eines Zweierblocks.'],
    ['Over the wing: usually steadier, with a partly blocked view.', 'Kanat üstü: genellikle daha az sallanır, manzara kısmen kapalıdır.', 'Über dem Flügel: meist ruhiger, Sicht teilweise verdeckt.'],
    ['A standard seat: nothing special flagged.', 'Standart koltuk: özel bir not yok.', 'Ein Standardsitz ohne Besonderheiten.'],

    // Cabins and flags
    ['First', 'First', 'First'],
    ['Business', 'Business', 'Business'],
    ['Premium Economy', 'Premium Ekonomi', 'Premium Economy'],
    ['Economy', 'Ekonomi', 'Economy'],
    ['Exit row / extra legroom', 'Acil çıkış sırası / geniş diz mesafesi', 'Notausgangsreihe / mehr Beinfreiheit'],
    ['Bulkhead', 'Bölme arkası', 'Trennwandplatz'],
    ['Limited recline', 'Kısıtlı yatma', 'Eingeschränkt verstellbar'],
    ['No window', 'Penceresiz', 'Ohne Fenster'],
    ['Bassinet position', 'Bebek sepeti yeri', 'Babybettchen-Platz'],
    ['Good pick', 'İyi seçim', 'Gute Wahl'],
    ['Think twice', 'İki kez düşünün', 'Lieber überlegen'],

    // Priorities
    ['Extra legroom', 'Geniş diz mesafesi', 'Beinfreiheit'],
    ['Exit and bulkhead seats give more room, but bags go overhead for take-off, armrests are often fixed, doors can be draughty and bulkheads often take bassinets.', 'Çıkış ve bölme arkası koltuklar daha ferahtır; ancak kalkışta çantalar üst dolaba konur, kolçaklar çoğu zaman sabittir, kapı yanı esintili olabilir ve bölme arkasına sık sık bebek sepeti takılır.', 'Notausgang- und Trennwandplätze bieten mehr Raum, doch beim Start muss Gepäck nach oben, Armlehnen sind oft fest, an Türen kann es ziehen und an Trennwänden hängen häufig Babybettchen.'],
    ['Quiet sleep', 'Sakin uyku', 'Ruhiger Schlaf'],
    ['Window seats away from lavatories, galleys and bassinets. You will need to climb past neighbours to get up.', 'Tuvalet, mutfak ve bebek sepetlerinden uzak pencere koltukları. Kalkmak için yanınızdakilerin önünden geçmeniz gerekir.', 'Fensterplätze abseits von Toiletten, Küchen und Babybettchen. Zum Aufstehen müssen Sie an den Nachbarn vorbei.'],
    ['Two seats together', 'Yan yana iki koltuk', 'Zwei Plätze zusammen'],
    ['Blocks of exactly two seats. In premium cabins a divider may separate them; at the back of the aircraft service is later and motion is stronger.', 'Tam iki kişilik bloklar. Üst sınıflarda arada bölme olabilir; uçağın arkasında servis daha geç gelir ve sarsıntı daha çoktur.', 'Blöcke mit genau zwei Sitzen. In Premiumkabinen kann eine Trennwand dazwischen sein; hinten kommt der Service später und es wackelt mehr.'],
    ['Fast exit', 'Hızlı iniş', 'Schnell aussteigen'],
    ['Aisle seats in the first rows of each cabin. Front cabins usually leave first; which door is used varies by airport.', 'Her kabinin ilk sıralarındaki koridor koltukları. Öndeki kabinler genellikle önce iner; kullanılan kapı havalimanına göre değişir.', 'Gangplätze in den ersten Reihen jeder Kabine. Vordere Kabinen steigen meist zuerst aus; welche Tür genutzt wird, hängt vom Flughafen ab.'],
    ['Window view', 'Pencere manzarası', 'Aussicht'],
    ['The outermost seats on each side. Over the wing the view is partly blocked, and a few window seats on real aircraft have poorly aligned windows.', 'İki yanda en dıştaki koltuklar. Kanat üstünde manzara kısmen kapalıdır; gerçek uçaklarda bazı koltuklarda pencere tam hizalı değildir.', 'Die äußersten Sitze jeder Seite. Über dem Flügel ist die Sicht teils verdeckt, und manche Fenster sitzen ungünstig.'],

    // Seat notes
    ['At a door: extra legroom. Exit seats usually have no under-seat storage for take-off and landing, fixed armrests, a colder draught and eligibility rules.', 'Kapı yanı: geniş diz mesafesi. Çıkış koltuklarında kalkış ve inişte genellikle koltuk altı eşya konamaz; kolçaklar sabittir, soğuk esinti olur ve oturma koşulları vardır.', 'An einer Tür: mehr Beinfreiheit. Bei Start und Landung meist kein Stauraum unter dem Sitz, feste Armlehnen, Zugluft und Anforderungen an Passagiere.'],
    ['First row behind a wall: no seat reclines into you, but bags go overhead for take-off and the tray is usually in the armrest.', 'Bölmenin arkasındaki ilk sıra: önünüzde yatan koltuk yoktur; ancak kalkışta çantalar üst dolaba konur ve masa genellikle kolçaktadır.', 'Erste Reihe hinter einer Wand: niemand lehnt sich zu Ihnen zurück, aber Gepäck muss beim Start nach oben und der Tisch steckt meist in der Armlehne.'],
    ['Backs onto a wall, galley or lavatory: recline may be limited.', 'Arkası duvar, mutfak veya tuvalet: koltuk yatışı kısıtlı olabilir.', 'Rücken an Wand, Küche oder Toilette: Lehne eventuell eingeschränkt.'],
    ['No window at this seat.', 'Bu koltukta pencere yok.', 'Kein Fenster an diesem Platz.'],
    ['Bassinet position: you may sit next to an infant.', 'Bebek sepeti yeri: yanınızda bebek olabilir.', 'Babybettchen-Platz: Neben Ihnen sitzt eventuell ein Baby.'],
    ['A good pick on this aircraft.', 'Bu uçakta iyi bir seçim.', 'Auf diesem Flugzeug eine gute Wahl.'],
    ['Next to a lavatory: expect queues, light and noise.', 'Tuvalet yanı: kuyruk, ışık ve gürültü bekleyin.', 'Neben einer Toilette: Schlangen, Licht und Lärm.'],
    ['Two-seat block by the window where the fuselage narrows: no third neighbour.', 'Gövdenin daraldığı yerde pencere kenarında ikili blok: üçüncü bir yolcu yok.', 'Zweierblock am Fenster, wo sich der Rumpf verjüngt: kein dritter Nachbar.'],
    ['Window seat with no seat directly ahead (the row in front has no seat here): extra legroom.', 'Önünde koltuk olmayan pencere koltuğu (ön sırada bu yerde koltuk yok): geniş diz mesafesi.', 'Fensterplatz ohne Sitz davor (die Reihe davor endet hier): mehr Beinfreiheit.'],
    ['Backs onto the lavatories: little recline and queue traffic.', 'Arkası tuvaletler: az yatar, kuyruk kalabalığı olur.', 'Rücken an den Toiletten: kaum verstellbar, Warteschlange.'],
    ['Behind the door: extra legroom and no seat directly ahead.', 'Kapının arkası: geniş diz mesafesi, önünüzde koltuk yok.', 'Hinter der Tür: mehr Beinfreiheit und kein Sitz davor.'],
    ['Behind the door: extra legroom, but the tray table folds out of the armrest.', 'Kapının arkası: geniş diz mesafesi, ancak masa kolçaktan açılır.', 'Hinter der Tür: mehr Beinfreiheit, aber der Tisch kommt aus der Armlehne.'],
    ['At the door: extra legroom, though the door can intrude on the window seats.', 'Kapı yanı: geniş diz mesafesi; kapı çıkıntısı pencere koltuklarını daraltabilir.', 'An der Tür: mehr Beinfreiheit, allerdings kann die Tür in die Fensterplätze ragen.'],
    ['Last row before the lavatories: little recline and queue traffic.', 'Tuvaletlerden önceki son sıra: az yatar, kuyruk kalabalığı olur.', 'Letzte Reihe vor den Toiletten: kaum verstellbar, Warteschlange.'],
    ['Last row, next to the rear galley and lavatories.', 'Son sıra; arka mutfak ve tuvaletlerin yanında.', 'Letzte Reihe neben hinterer Küche und Toiletten.'],
    ['Last row, next to the rear galley and lavatory.', 'Son sıra; arka mutfak ve tuvaletin yanında.', 'Letzte Reihe neben hinterer Küche und Toilette.'],
    ['Next to the rear lavatories.', 'Arka tuvaletlerin yanında.', 'Neben den hinteren Toiletten.'],
    ['Next to the mid-cabin lavatories.', 'Kabin ortasındaki tuvaletlerin yanında.', 'Neben den Toiletten in der Kabinenmitte.'],

    // Cabin specifications
    about('17'), about('17.5'), about('18'), about('18.5'), about('18–19'), about('19'), about('19.5'), about('20'), about('21'), about('22'), about('28'),
    about('31'), about('32'), about('33'), about('34'), about('38'), about('40'), about('42'), about('60'),
    exact('17.2'), exact('22.8'), exact('23–24'), exact('31–32'), exact('32–34'),
    ['31–32 in (about 35 in in Main Cabin Extra)', '31–32 inç (Main Cabin Extra’da yaklaşık 35 inç)', '31–32 Zoll (ca. 35 Zoll in Main Cabin Extra)'],
    ['about 60 in, angled-flat', 'yaklaşık 60 inç, eğimli yatak', 'ca. 60 Zoll, schräg-flach'],
    ['lie-flat bed', 'tam yatan koltuk', 'komplett flaches Bett'],
    ['lie-flat suite', 'tam yatan süit', 'Suite mit flachem Bett'],
    ['Delta One lie-flat suite', 'Delta One tam yatan süit', 'Delta One: Suite mit flachem Bett'],
    ['private suite', 'özel süit', 'private Suite'],
    ['suite', 'süit', 'Suite'],
    bed('Qsuite'), bed('Club Suite'), bed('Polaris'), bed('Flagship Business'), bed('Signature Class'), bed('Business Studio'),

    variant(236, 3), variant(239, 4), variant(246, 3, 'international', 'uluslararası', 'international'),
    variant(253, 3), variant(275, 3), variant(280, 3), variant(293, 3), variant(300, 2), variant(324, 3), variant(349, 2), variant(354, 3),
    ['253-seat long-haul 3-class', '253 koltuk, uzun menzil, 3 sınıf', '253 Sitze, Langstrecke, 3 Klassen'],
    variant(257, 3, 'Polaris'), variant(285, 3, 'Flagship Business'), variant(298, 3, 'Signature Class'), variant(306, 3, 'Delta One suites', 'Delta One süitleri', 'Delta-One-Suiten'),
    variant(327, 2, 'Qsuite'), variant(331, 3, 'Club Suite'), variant(371, 2, 'Business Studios'),
];
