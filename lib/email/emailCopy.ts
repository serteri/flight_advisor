// Wording of the monitoring emails that are not built from a flight change
// (those use lib/guardian/alertCopy.ts). One entry per language.

import type { AppLocale } from '@/lib/i18n/appLocale';

export type ClaimRuleType = 'COMPENSATION_CANCELLED' | 'COMPENSATION_DELAYED' | 'REFUND_AND_EXPENSES';

interface ClaimContent { preview: string; heading: string; alertTitle: string; alertBody: string; cta: string; support: string }

const en = {
    welcome: {
        subject: (f: string) => `Confirm alerts for flight ${f}`,
        preview: (f: string) => `Confirm alerts for your flight ${f}.`,
        heading: 'Confirm your flight alerts',
        before: 'Someone (hopefully you) asked us to monitor flight',
        after: "and email this address about delays and cancellations. Monitoring starts only after you confirm. If this wasn't you, ignore this email and nothing more will be sent.",
        cta: 'Confirm and start monitoring',
        fallback: "If the button doesn't work, copy and paste this link into your browser:",
    },
    claim: {
        badge: 'FlightAgent Alert',
        intro: 'We detected a significant status change for your booking. Our system is actively monitoring your flight and will keep you updated.',
        fallback: 'If the button does not work, copy this link into your browser:',
        subject: {
            COMPENSATION_CANCELLED: (f: string) => `Your flight ${f} was cancelled — check your rights`,
            COMPENSATION_DELAYED: (f: string) => `Major delay on flight ${f} — check your rights`,
            REFUND_AND_EXPENSES: (f: string) => `Flight ${f} disrupted — refund options available`,
        },
        defaultSubject: (f: string) => `Urgent: Flight ${f} disruption detected`,
        content: (f: string): Record<ClaimRuleType, ClaimContent> => ({
            COMPENSATION_CANCELLED: {
                preview: `Your flight ${f} has been cancelled — find out your rights.`,
                heading: `Your flight ${f} has been cancelled`,
                alertTitle: 'Cancellation Rights Detected',
                alertBody: `Flight ${f} appears to be cancelled. Depending on the airline and route, you may be entitled to a full refund or rebooking at no cost.`,
                cta: 'Check My Cancellation Rights',
                support: 'Acting early helps preserve your documents and options. We will keep monitoring and notify you of any updates.',
            },
            COMPENSATION_DELAYED: {
                preview: `Your flight ${f} is severely delayed — find out your options.`,
                heading: `Your flight ${f} has a major delay`,
                alertTitle: 'Significant Delay Detected (3h+)',
                alertBody: `Flight ${f} has been delayed by 3 hours or more at the arrival gate. You may be entitled to delay compensation under applicable regulations.`,
                cta: 'Check My Delay Rights',
                support: 'We are continuing to monitor your flight. If the delay is confirmed, your case file will be ready to submit.',
            },
            REFUND_AND_EXPENSES: {
                preview: `Your flight ${f} was disrupted — refund and expense options available.`,
                heading: `Your flight ${f} has been disrupted`,
                alertTitle: 'Refund & Expenses Process Available',
                alertBody: `Flight ${f} appears disrupted. For routes where EU261 does not apply, you may still be eligible for a ticket refund and reasonable out-of-pocket expense reimbursement.`,
                cta: 'Start My Refund Process',
                support: 'Keep all receipts for meals, accommodation or alternative transport. These may be claimable. We will keep monitoring your flight.',
            },
        }),
    },
    notFound: {
        subject: (f: string, d: string) => `We couldn't find flight ${f} on ${d}`,
        body: (f: string, d: string) => `We couldn't find flight ${f} on ${d} in our flight data, so we are not monitoring it and won't send alerts for it.`,
        check: 'Please check the flight number and date on your booking confirmation. If something was mistyped, you can add the flight again:',
    },
    quotaGap: {
        message: (f: string) => `We could not check ${f} because our flight-data limit was reached. Please check its status with the airline.`,
        subject: (f: string) => `We could not check ${f}: please confirm it with the airline`,
        title: (f: string) => `${f} could not be checked`,
        viewTrip: 'View trip details',
    },
};

export type EmailCopy = typeof en;

const tr: EmailCopy = {
    welcome: {
        subject: (f) => `${f} uçuşu için bildirimleri onaylayın`,
        preview: (f) => `${f} uçuşunuz için bildirimleri onaylayın.`,
        heading: 'Uçuş bildirimlerinizi onaylayın',
        before: 'Birisi (umarız siz) bizden şu uçuşu izlememizi istedi:',
        after: 've gecikme ile iptalleri bu adrese bildirmemizi istedi. İzleme ancak onayınızdan sonra başlar. Bu isteği siz yapmadıysanız bu e-postayı yok sayın; başka e-posta gönderilmeyecek.',
        cta: 'Onayla ve izlemeyi başlat',
        fallback: 'Düğme çalışmazsa bu bağlantıyı tarayıcınıza yapıştırın:',
    },
    claim: {
        badge: 'FlightAgent Uyarısı',
        intro: 'Rezervasyonunuzda önemli bir durum değişikliği tespit ettik. Uçuşunuzu izlemeye devam ediyor ve sizi bilgilendireceğiz.',
        fallback: 'Düğme çalışmazsa bu bağlantıyı tarayıcınıza kopyalayın:',
        subject: {
            COMPENSATION_CANCELLED: (f) => `${f} uçuşunuz iptal edildi — haklarınızı kontrol edin`,
            COMPENSATION_DELAYED: (f) => `${f} uçuşunda büyük gecikme — haklarınızı kontrol edin`,
            REFUND_AND_EXPENSES: (f) => `${f} uçuşu aksadı — iade seçenekleri var`,
        },
        defaultSubject: (f) => `Acil: ${f} uçuşunda aksaklık tespit edildi`,
        content: (f) => ({
            COMPENSATION_CANCELLED: {
                preview: `${f} uçuşunuz iptal edildi — haklarınızı öğrenin.`,
                heading: `${f} uçuşunuz iptal edildi`,
                alertTitle: 'İptal haklarınız olabilir',
                alertBody: `${f} uçuşu iptal edilmiş görünüyor. Havayoluna ve güzergâha göre tam iade veya ücretsiz yeniden rezervasyon hakkınız olabilir.`,
                cta: 'İptal haklarımı kontrol et',
                support: 'Erken davranmak belgelerinizi ve seçeneklerinizi korumanıza yardımcı olur. İzlemeye devam edip gelişmeleri bildireceğiz.',
            },
            COMPENSATION_DELAYED: {
                preview: `${f} uçuşunuzda ciddi gecikme var — seçeneklerinizi öğrenin.`,
                heading: `${f} uçuşunuzda büyük gecikme var`,
                alertTitle: 'Önemli gecikme tespit edildi (3 saat+)',
                alertBody: `${f} uçuşu varış kapısında 3 saat veya daha fazla gecikti. Geçerli mevzuata göre gecikme tazminatı hakkınız olabilir.`,
                cta: 'Gecikme haklarımı kontrol et',
                support: 'Uçuşunuzu izlemeye devam ediyoruz. Gecikme kesinleşirse başvuru dosyanız hazır olacak.',
            },
            REFUND_AND_EXPENSES: {
                preview: `${f} uçuşunuz aksadı — iade ve masraf seçenekleri var.`,
                heading: `${f} uçuşunuzda aksaklık var`,
                alertTitle: 'İade ve masraf süreci mevcut',
                alertBody: `${f} uçuşu aksamış görünüyor. EU261'in uygulanmadığı güzergâhlarda da bilet iadesi ve makul masrafların karşılanmasını talep edebilirsiniz.`,
                cta: 'İade sürecimi başlat',
                support: 'Yemek, konaklama veya alternatif ulaşım fişlerini saklayın; talep edilebilir. Uçuşunuzu izlemeye devam edeceğiz.',
            },
        }),
    },
    notFound: {
        subject: (f, d) => `${d} tarihli ${f} uçuşunu bulamadık`,
        body: (f, d) => `${d} tarihli ${f} uçuşunu uçuş verilerimizde bulamadık; bu nedenle izlemiyoruz ve bildirim göndermeyeceğiz.`,
        check: 'Lütfen rezervasyon onayınızdaki uçuş numarasını ve tarihi kontrol edin. Yanlış yazıldıysa uçuşu yeniden ekleyebilirsiniz:',
    },
    quotaGap: {
        message: (f) => `Uçuş verisi sınırımız dolduğu için ${f} uçuşunu kontrol edemedik. Lütfen durumunu havayolundan kontrol edin.`,
        subject: (f) => `${f} uçuşunu kontrol edemedik: lütfen havayolundan doğrulayın`,
        title: (f) => `${f} kontrol edilemedi`,
        viewTrip: 'Seyahat ayrıntılarını aç',
    },
};

const de: EmailCopy = {
    welcome: {
        subject: (f) => `Benachrichtigungen für Flug ${f} bestätigen`,
        preview: (f) => `Bestätigen Sie die Benachrichtigungen für Ihren Flug ${f}.`,
        heading: 'Flugbenachrichtigungen bestätigen',
        before: 'Jemand (hoffentlich Sie) hat uns gebeten, folgenden Flug zu überwachen:',
        after: 'und diese Adresse über Verspätungen und Annullierungen zu informieren. Die Überwachung beginnt erst nach Ihrer Bestätigung. Falls Sie das nicht waren, ignorieren Sie diese E-Mail; es wird nichts weiter gesendet.',
        cta: 'Bestätigen und Überwachung starten',
        fallback: 'Falls die Schaltfläche nicht funktioniert, kopieren Sie diesen Link in Ihren Browser:',
    },
    claim: {
        badge: 'FlightAgent-Hinweis',
        intro: 'Wir haben eine wesentliche Statusänderung Ihrer Buchung erkannt. Wir überwachen Ihren Flug weiter und halten Sie auf dem Laufenden.',
        fallback: 'Falls die Schaltfläche nicht funktioniert, kopieren Sie diesen Link in Ihren Browser:',
        subject: {
            COMPENSATION_CANCELLED: (f) => `Ihr Flug ${f} wurde annulliert — prüfen Sie Ihre Rechte`,
            COMPENSATION_DELAYED: (f) => `Große Verspätung bei Flug ${f} — prüfen Sie Ihre Rechte`,
            REFUND_AND_EXPENSES: (f) => `Flug ${f} gestört — Erstattung möglich`,
        },
        defaultSubject: (f) => `Dringend: Störung bei Flug ${f} erkannt`,
        content: (f) => ({
            COMPENSATION_CANCELLED: {
                preview: `Ihr Flug ${f} wurde annulliert — erfahren Sie Ihre Rechte.`,
                heading: `Ihr Flug ${f} wurde annulliert`,
                alertTitle: 'Mögliche Ansprüche bei Annullierung',
                alertBody: `Flug ${f} scheint annulliert zu sein. Je nach Fluggesellschaft und Strecke haben Sie möglicherweise Anspruch auf volle Erstattung oder kostenlose Umbuchung.`,
                cta: 'Meine Rechte prüfen',
                support: 'Frühes Handeln hilft, Unterlagen und Optionen zu sichern. Wir überwachen weiter und informieren Sie über Neuigkeiten.',
            },
            COMPENSATION_DELAYED: {
                preview: `Ihr Flug ${f} ist stark verspätet — erfahren Sie Ihre Möglichkeiten.`,
                heading: `Ihr Flug ${f} hat eine große Verspätung`,
                alertTitle: 'Erhebliche Verspätung erkannt (3 Std.+)',
                alertBody: `Flug ${f} ist am Ankunftsgate um 3 Stunden oder mehr verspätet. Möglicherweise steht Ihnen nach den geltenden Vorschriften eine Entschädigung zu.`,
                cta: 'Meine Rechte bei Verspätung prüfen',
                support: 'Wir überwachen Ihren Flug weiter. Wird die Verspätung bestätigt, liegt Ihre Akte zur Einreichung bereit.',
            },
            REFUND_AND_EXPENSES: {
                preview: `Ihr Flug ${f} war gestört — Erstattung und Auslagen prüfen.`,
                heading: `Ihr Flug ${f} ist gestört`,
                alertTitle: 'Erstattung und Auslagen möglich',
                alertBody: `Flug ${f} scheint gestört zu sein. Auch wenn EU261 nicht gilt, können Ihnen Ticketerstattung und angemessene Auslagen zustehen.`,
                cta: 'Erstattung starten',
                support: 'Bewahren Sie Belege für Verpflegung, Unterkunft oder Ersatzbeförderung auf. Wir überwachen Ihren Flug weiter.',
            },
        }),
    },
    notFound: {
        subject: (f, d) => `Flug ${f} am ${d} nicht gefunden`,
        body: (f, d) => `Wir haben Flug ${f} am ${d} in unseren Flugdaten nicht gefunden. Wir überwachen ihn daher nicht und senden dafür keine Benachrichtigungen.`,
        check: 'Bitte prüfen Sie Flugnummer und Datum auf Ihrer Buchungsbestätigung. Bei einem Tippfehler können Sie den Flug erneut hinzufügen:',
    },
    quotaGap: {
        message: (f) => `Wir konnten ${f} nicht prüfen, weil unser Kontingent für Flugdaten erreicht war. Bitte prüfen Sie den Status bei der Fluggesellschaft.`,
        subject: (f) => `${f} konnte nicht geprüft werden: bitte bei der Fluggesellschaft bestätigen`,
        title: (f) => `${f} nicht geprüft`,
        viewTrip: 'Reisedetails ansehen',
    },
};

const COPY: Record<AppLocale, EmailCopy> = { en, tr, de };
export const emailCopy = (locale: AppLocale = 'en'): EmailCopy => COPY[locale] ?? en;
