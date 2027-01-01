// lib/connections/hubGuides.ts
//
// Deeper guides for the four hubs we prioritise. Each fact repeats what the
// airport's own website said on HUB_FACTS_CHECKED; nothing here comes from
// third-party guides, and anything the airport does not state is left out.
// The layover answers are FlightAgent estimates from the checker itself.

import { assessConnection, type ConnectionResult, type TicketType } from '@/lib/connections/engine';

export const HUB_FACTS_CHECKED = '2027-01-02';

type Locale = 'en' | 'tr' | 'de';
type Text = Record<Locale, string>;

export interface HubFact { text: Text; href: string }

const IST_SECURITY = 'https://www.istairport.com/en/flights/airport-guides/transfer-passenger-guide/services/other-services/security-and-baggage-restrictions';
const DXB = 'https://www.dubaiairports.ae/information/transfers';
const SIN_TRANSIT = 'https://www.changiairport.com/au/en/fly/transit-guide.html';
const SIN_TOUR = 'https://www.changiairport.com/au/en/experience/tours/free-singapore-tour.html';
const DOH = 'https://www.dohahamadairport.com/airport-guide/at-the-airport/transfers';

export const HUB_FACTS: Readonly<Record<string, readonly HubFact[]>> = {
    IST: [
        {
            href: IST_SECURITY,
            text: {
                en: 'Transfer passengers flying out of Istanbul Airport, and their baggage, are scanned at security checkpoints.',
                tr: 'İstanbul Havalimanı’ndan devam eden aktarma yolcuları ve bagajları güvenlik kontrol noktalarında taranır.',
                de: 'Umsteigende, die ab dem Flughafen Istanbul weiterfliegen, und ihr Gepäck werden an Sicherheitskontrollen durchleuchtet.',
            },
        },
    ],
    DXB: [
        {
            href: DXB,
            text: {
                en: 'On separate tickets, if you need no visa or hold a Dubai visa, you clear passport control, collect your bags and check in again. Without a Dubai visa and needing your bags moved, you can ask Marhaba Services at the transfer desk; there is a fee.',
                tr: 'Ayrı biletlerde, vizeye ihtiyacınız yoksa veya Dubai vizeniz varsa pasaport kontrolünden geçip bagajınızı alır ve yeniden check-in yaparsınız. Dubai vizeniz yoksa ve bagajınızın aktarılması gerekiyorsa transfer masasındaki Marhaba Services’e başvurabilirsiniz; hizmet ücretlidir.',
                de: 'Bei getrennten Tickets gilt: Wenn Sie kein Visum brauchen oder ein Dubai-Visum haben, gehen Sie durch die Passkontrolle, holen Ihr Gepäck ab und checken neu ein. Ohne Dubai-Visum können Sie für den Gepäcktransfer am Transferschalter Marhaba Services ansprechen; der Service kostet Gebühren.',
            },
        },
        {
            href: DXB,
            text: {
                en: 'Some gate areas are reached by airport train: Terminal 1’s D gates, and Terminal 3’s A gates.',
                tr: 'Bazı kapı alanlarına havalimanı treniyle gidilir: Terminal 1’in D kapıları ve Terminal 3’ün A kapıları.',
                de: 'Einige Gate-Bereiche erreicht man mit der Flughafenbahn: die D-Gates in Terminal 1 und die A-Gates in Terminal 3.',
            },
        },
    ],
    SIN: [
        {
            href: SIN_TRANSIT,
            text: {
                en: 'Changi’s transit guide requires both flights in the same booking, with checked bags tagged through to the final destination.',
                tr: 'Changi transit rehberi, iki uçuşun aynı rezervasyonda olmasını ve kayıtlı bagajın son varış noktasına etiketlenmesini şart koşar.',
                de: 'Der Transit-Leitfaden von Changi setzt voraus, dass beide Flüge in derselben Buchung sind und das Aufgabegepäck bis zum Endziel durchgecheckt ist.',
            },
        },
        {
            href: SIN_TRANSIT,
            text: {
                en: 'Transit passengers go through security screening before going to the gate of the onward flight.',
                tr: 'Transit yolcular devam uçuşunun kapısına gitmeden önce güvenlik kontrolünden geçer.',
                de: 'Transitreisende durchlaufen eine Sicherheitskontrolle, bevor sie zum Gate des Weiterflugs gehen.',
            },
        },
        {
            href: SIN_TOUR,
            text: {
                en: 'The Free Singapore Tour is for transit passengers with 5.5 to 24 hours between flights who have not cleared arrival immigration and have bags checked through. Register at least 90 minutes before the tour; some nationalities need a visa.',
                tr: 'Ücretsiz Singapur turu, uçuşları arasında 5,5–24 saat olan, varışta pasaport kontrolünden geçmemiş ve bagajı son noktaya etiketlenmiş transit yolcular içindir. Turdan en az 90 dakika önce kaydolun; bazı uyrukların vize alması gerekir.',
                de: 'Die kostenlose Singapur-Tour richtet sich an Transitreisende mit 5,5 bis 24 Stunden Aufenthalt, die noch nicht eingereist sind und deren Gepäck durchgecheckt ist. Anmeldung mindestens 90 Minuten vor der Tour; manche Nationalitäten brauchen ein Visum.',
            },
        },
    ],
    DOH: [
        {
            href: DOH,
            text: {
                en: 'Arrivals, transfers and departures are all in one terminal building. Boarding gates close 20 minutes before departure.',
                tr: 'Varış, aktarma ve gidiş tek terminal binasındadır. Biniş kapıları kalkıştan 20 dakika önce kapanır.',
                de: 'Ankunft, Umsteigen und Abflug liegen in einem Terminalgebäude. Die Gates schließen 20 Minuten vor Abflug.',
            },
        },
        {
            href: DOH,
            text: {
                en: 'You do not need a transit visa if you stay in the airport. Check visa rules before leaving it.',
                tr: 'Havalimanından çıkmıyorsanız transit vizesi gerekmez. Çıkacaksanız vize kurallarını kontrol edin.',
                de: 'Wenn Sie im Flughafen bleiben, brauchen Sie kein Transitvisum. Prüfen Sie die Visaregeln, bevor Sie ihn verlassen.',
            },
        },
        {
            href: DOH,
            text: {
                en: 'The airport’s page lists transit tours run by Discover Qatar for transit times of 6 hours or more, and an airport art tour for 4 hours.',
                tr: 'Havalimanının sayfası, 6 saat ve üzeri aktarmalar için Discover Qatar’ın transit turlarını, 4 saatlik aktarmalar için de havalimanı sanat turunu listeliyor.',
                de: 'Die Flughafenseite nennt Transit-Touren von Discover Qatar ab 6 Stunden Aufenthalt und eine Kunstführung im Flughafen bei 4 Stunden.',
            },
        },
    ],
};

export const EXAMPLE_LAYOVER = 90;

export function exampleLayover(iata: string, ticketType: TicketType): ConnectionResult {
    return assessConnection({
        airportCode: iata,
        layoverMinutes: EXAMPLE_LAYOVER,
        transferType: 'INT_TO_INT',
        ticketType,
        terminalChange: 'UNKNOWN',
        hasCheckedBag: true,
    });
}

const VERDICT: Record<ConnectionResult['riskLevel'], Text> = {
    LOW: { en: 'comfortable', tr: 'rahat', de: 'komfortabel' },
    MODERATE: { en: 'workable but tight', tr: 'mümkün ama sıkışık', de: 'machbar, aber knapp' },
    HIGH: { en: 'risky', tr: 'riskli', de: 'riskant' },
    CRITICAL: { en: 'very unlikely to work', tr: 'büyük olasılıkla yetersiz', de: 'sehr wahrscheinlich zu knapp' },
};

export interface HubAnswer { question: string; answer: string }

/** "Is 90 minutes enough?", answered with the same numbers the checker shows. */
export function hubAnswer(iata: string, airportName: string, locale: string): HubAnswer {
    const l: Locale = locale === 'tr' || locale === 'de' ? locale : 'en';
    const one = exampleLayover(iata, 'SINGLE_TICKET');
    const self = exampleLayover(iata, 'SELF_TRANSFER');
    const n = EXAMPLE_LAYOVER;
    const question = {
        en: `Is ${n} minutes enough to connect at ${airportName}?`,
        tr: `${airportName} aktarması için ${n} dakika yeterli mi?`,
        de: `Reichen ${n} Minuten zum Umsteigen (${airportName})?`,
    }[l];
    const answer = {
        en: `Between two international flights on one ticket we estimate you need about ${one.requiredMinutes} minutes, so ${n} minutes is ${VERDICT[one.riskLevel].en}. On separate tickets with a checked bag we estimate ${self.requiredMinutes} minutes, so it is ${VERDICT[self.riskLevel].en}. These are our planning estimates, not the airline’s minimum connection time.`,
        tr: `Tek biletle iki dış hat uçuşu arasında yaklaşık ${one.requiredMinutes} dakika gerektiğini tahmin ediyoruz; ${n} dakika ${VERDICT[one.riskLevel].tr}. Ayrı biletlerle ve kayıtlı bagajla tahminimiz ${self.requiredMinutes} dakika; bu durumda ${n} dakika ${VERDICT[self.riskLevel].tr}. Bunlar planlama tahminlerimizdir, havayolunun asgari aktarma süresi değildir.`,
        de: `Zwischen zwei internationalen Flügen auf einem Ticket schätzen wir etwa ${one.requiredMinutes} Minuten; ${n} Minuten sind damit ${VERDICT[one.riskLevel].de}. Mit getrennten Tickets und Aufgabegepäck schätzen wir ${self.requiredMinutes} Minuten; dann sind sie ${VERDICT[self.riskLevel].de}. Das sind unsere Planungsschätzungen, nicht die Mindestumsteigezeit der Airline.`,
    }[l];
    return { question, answer };
}

export const NO_OFFICIAL_MINIMUM: Text = {
    en: 'We found no official minimum connection time on this airport’s website. Your airline sets it for your booking.',
    tr: 'Bu havalimanının sitesinde resmî bir asgari aktarma süresi bulamadık. Bu süreyi rezervasyonunuz için havayolunuz belirler.',
    de: 'Auf der Website dieses Flughafens haben wir keine offizielle Mindestumsteigezeit gefunden. Ihre Airline legt sie für Ihre Buchung fest.',
};

/** Same booking versus self-transfer, shown on every airport guide. */
export const TICKET_GUIDE: Record<Locale, { heading: string; items: Array<{ title: string; body: string }> }> = {
    en: {
        heading: 'One booking or a self-transfer?',
        items: [
            { title: 'One booking (same ticket)', body: 'Bags are usually tagged to your final destination, though some countries make you collect them at the first airport of entry. If the first flight is late and you miss the next one, the airline is usually responsible for rebooking you.' },
            { title: 'Self-transfer (separate tickets)', body: 'You may have to pass immigration, collect your bags, check in again and pass security before the second airline’s deadline. You may need a visa to do that. If you miss the second flight, that airline normally owes you nothing.' },
        ],
    },
    tr: {
        heading: 'Tek rezervasyon mu, kendi aktarmanız mı?',
        items: [
            { title: 'Tek rezervasyon (aynı bilet)', body: 'Bagaj genellikle son varış noktasına etiketlenir; ancak bazı ülkelerde ilk giriş havalimanında bagajınızı almanız gerekir. İlk uçuş geciktiği için sonrakini kaçırırsanız, sizi yeniden yerleştirmek genellikle havayolunun sorumluluğudur.' },
            { title: 'Kendi aktarmanız (ayrı biletler)', body: 'İkinci havayolunun son saatinden önce pasaport kontrolünden geçmeniz, bagajınızı almanız, yeniden check-in yapmanız ve güvenlikten geçmeniz gerekebilir. Bunun için vize gerekebilir. İkinci uçuşu kaçırırsanız o havayolunun genellikle bir yükümlülüğü yoktur.' },
        ],
    },
    de: {
        heading: 'Eine Buchung oder Selbsttransfer?',
        items: [
            { title: 'Eine Buchung (ein Ticket)', body: 'Das Gepäck wird meist bis zum Endziel durchgecheckt; in manchen Ländern müssen Sie es jedoch am ersten Flughafen nach der Einreise abholen. Verpassen Sie wegen Verspätung den Anschluss, muss in der Regel die Airline umbuchen.' },
            { title: 'Selbsttransfer (getrennte Tickets)', body: 'Eventuell müssen Sie einreisen, Ihr Gepäck abholen, neu einchecken und erneut durch die Sicherheitskontrolle, bevor die Frist der zweiten Airline abläuft. Dafür kann ein Visum nötig sein. Verpassen Sie den zweiten Flug, schuldet diese Airline meist nichts.' },
        ],
    },
};

export const HUB_HEADING: Text = {
    en: 'What the airport says',
    tr: 'Havalimanının açıkladıkları',
    de: 'Das sagt der Flughafen',
};

export const HUB_CHECKED: Text = {
    en: 'Summarised from the airport’s website, checked {date}. Rules change: confirm before you travel.',
    tr: 'Havalimanının sitesinden özetlenmiştir; {date} tarihinde kontrol edildi. Kurallar değişebilir: yolculuktan önce doğrulayın.',
    de: 'Von der Website des Flughafens zusammengefasst, geprüft am {date}. Regeln ändern sich: Bitte vor der Reise bestätigen.',
};

export const HUB_SOURCE: Text = { en: 'Source', tr: 'Kaynak', de: 'Quelle' };
