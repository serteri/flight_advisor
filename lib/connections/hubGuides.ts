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
                en: 'Transfer passengers and their bags are scanned at security checkpoints.',
                tr: 'Aktarma yolcuları ve bagajları güvenlik kontrol noktalarında taranır.',
                de: 'Umsteigende und ihr Gepäck werden an Sicherheitskontrollen durchleuchtet.',
            },
        },
    ],
    DXB: [
        {
            href: DXB,
            text: {
                en: 'On separate tickets you need to clear passport control, collect your bags and check in again. Without a Dubai visa, ask Marhaba Services at the transfer desk about their paid baggage transfer.',
                tr: 'Ayrı biletlerde pasaport kontrolünden geçmeniz, bagajınızı alıp yeniden check-in yapmanız gerekir. Dubai vizeniz yoksa transfer masasındaki Marhaba Services’e ücretli bagaj aktarımını sorun.',
                de: 'Bei getrennten Tickets müssen Sie durch die Passkontrolle, Ihr Gepäck abholen und neu einchecken. Ohne Dubai-Visum fragen Sie am Transferschalter bei Marhaba Services nach dem kostenpflichtigen Gepäcktransfer.',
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
                en: 'Transit passengers go through security screening before going to the gate of the onward flight.',
                tr: 'Transit yolcular devam uçuşunun kapısına gitmeden önce güvenlik kontrolünden geçer.',
                de: 'Transitreisende durchlaufen eine Sicherheitskontrolle, bevor sie zum Gate des Weiterflugs gehen.',
            },
        },
        {
            href: SIN_TOUR,
            text: {
                en: 'The Free Singapore Tour is for travellers with a layover of 5.5 to 24 hours. Conditions apply, including not having cleared arrival immigration.',
                tr: 'Ücretsiz Singapur turu, aktarması 5,5 ile 24 saat arasında olan yolcular içindir. Varışta pasaport kontrolünden geçmemiş olmak gibi koşullar vardır.',
                de: 'Die kostenlose Singapur-Tour gilt für Reisende mit 5,5 bis 24 Stunden Aufenthalt. Es gibt Bedingungen, etwa dass Sie noch nicht eingereist sind.',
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
                en: 'The airport lists transit tours for layovers of 6 hours or more.',
                tr: 'Havalimanı, 6 saat ve üzeri aktarmalar için transit turları listeliyor.',
                de: 'Der Flughafen nennt Transit-Touren für Aufenthalte ab 6 Stunden.',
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
        de: `Reichen ${n} Minuten zum Umsteigen: ${airportName}?`,
    }[l];
    const answer = {
        en: `Between two international flights on one ticket we estimate you need about ${one.requiredMinutes} minutes, so ${n} minutes is ${VERDICT[one.riskLevel].en}. On separate tickets with a checked bag we estimate ${self.requiredMinutes} minutes, so it is ${VERDICT[self.riskLevel].en}. These are our planning estimates, not the airline’s minimum connection time.`,
        tr: `Tek biletle iki dış hat uçuşu arasında yaklaşık ${one.requiredMinutes} dakika gerektiğini tahmin ediyoruz; ${n} dakika ${VERDICT[one.riskLevel].tr}. Ayrı biletlerle ve kayıtlı bagajla tahminimiz ${self.requiredMinutes} dakika; bu durumda ${n} dakika ${VERDICT[self.riskLevel].tr}. Bunlar planlama tahminlerimizdir, havayolunun asgari aktarma süresi değildir.`,
        de: `Zwischen zwei internationalen Flügen auf einem Ticket schätzen wir etwa ${one.requiredMinutes} Minuten; ${n} Minuten sind damit ${VERDICT[one.riskLevel].de}. Mit getrennten Tickets und Aufgabegepäck schätzen wir ${self.requiredMinutes} Minuten; dann sind sie ${VERDICT[self.riskLevel].de}. Das sind unsere Planungsschätzungen, nicht die Mindestumsteigezeit der Airline.`,
    }[l];
    return { question, answer };
}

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
