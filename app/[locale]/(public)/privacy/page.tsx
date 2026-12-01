import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { LegalPage, type LegalSection } from '@/components/legal/LegalPage';
import { SITE_URL } from '@/lib/config/site';

export const metadata: Metadata = {
    title: 'Privacy Policy',
    description: 'What data FlightAgent processes, why, which service providers handle it, and your choices.',
    // English only, so every locale prefix points at the bare URL.
    alternates: { canonical: `${SITE_URL}/privacy` },
};

// Keep in step with the code: a new processor, stored field or browser storage
// key belongs here.
const SECTIONS: LegalSection[] = [
    {
        title: 'Data we process',
        items: [
            'Account: your email address; if you sign in with Google, also your name, profile picture and the sign-in tokens Google issues to us; if your account has a password, only a hash of it. Plan and subscription status, and any notification settings or phone number you add.',
            'Flight tracking: flight numbers, dates, routes, schedules and status, plus any booking reference, ticket price, cabin, seat or passenger name you add, booking text you submit for reading, and the alerts we generate and send.',
            'Tracking without signing in: the email address you enter, your consent and confirmation, and a keyed hash of your IP address (not the address itself) to limit abuse.',
            'Transfer board (/ops): flight number and date, and the optional guest name, driver name, driver phone number, pickup note and alert email that the operator types in.',
            'Compensation claims: where claim submission is available, your name, email, signature, consent and any document you upload. Submitting claims with documents may be switched off.',
            'Technical data: server logs (which can include IP addresses and the email address a message was sent to), usage counters, and search and interaction records used to run and improve the service.',
        ],
    },
    {
        title: 'Why we use it',
        body: [
            'To provide what you ask for (sign-in, flight monitoring, alerts, the transfer board, billing), to protect the service against abuse and runaway costs, to measure and improve it, and to meet legal obligations. Where the law requires a legal basis, these are performing our agreement with you, your consent (for analytics cookies and flight emails you opt in to), our legitimate interest in running a secure service, and legal obligation.',
            'We do not sell personal data.',
        ],
    },
    {
        title: 'Service providers',
        body: ['We share data with these providers only as far as their job needs it:'],
        items: [
            'Vercel: website hosting and server logs.',
            'Neon: our database.',
            'Resend or Mailjet, whichever is configured: sending email (recipient address and message content).',
            'Twilio: sending SMS (phone number and message content), for example flight alerts to a driver.',
            'Upstash QStash: scheduling flight checks (internal record identifiers and check times).',
            'AeroDataBox, accessed through RapidAPI: flight data (flight numbers, dates and airports).',
            'Google: sign-in with Google, and Google Analytics 4 (see below).',
            'Stripe: payments and subscription management if you buy a paid plan. Card details go to Stripe; we do not store them.',
        ],
    },
    {
        title: 'International transfers',
        body: ['These providers may process data in countries other than yours, including outside the EEA and the UK.'],
    },
    {
        title: 'Analytics, cookies and browser storage',
        items: [
            'Sign-in cookies keep you logged in. They are required for signed-in features.',
            'Google Analytics 4 loads with analytics and advertising storage denied. Until you press "Accept Analytics" it sets no analytics cookies, but Google can still receive limited cookieless signals such as the page address and browser details. We also send Google a few server-side usage events about flight monitoring, with a random identifier and without your name, email or phone number.',
            'Driver links and the sign-in confirmation page are excluded from page analytics.',
            'Your browser’s local storage keeps your analytics choice, your rescue-page answers and checklist, dismissed messages, recent selections and a test-variant letter. You can clear it in your browser settings.',
        ],
    },
    {
        title: 'Driver links',
        body: [
            'A driver link shows the flight details, guest name and pickup note to anyone who has the link, without signing in. It does not show the driver’s name or phone number or the operator’s account. It stops working 48 hours after the flight is due, or when the flight is removed. Share it only with people who need it.',
        ],
    },
    {
        title: 'Operators who enter other people’s data',
        body: [
            'If you add guest or driver details to the transfer board, you are responsible for being allowed to do so, for telling those people, and for having permission to send them messages. Enter only what the pickup needs.',
        ],
    },
    {
        title: 'Retention and deletion',
        body: [
            'We keep account, trip and transfer-board data until you delete it, delete your account, or ask us to delete it. You can remove trips and guest flights in the app, and delete your account in the dashboard settings. Some records can remain after that, such as logs, usage counters, records no longer linked to your account, backups, and data our providers or the law require to be kept.',
        ],
    },
    {
        title: 'Your rights',
        body: [
            'Depending on where you live, you can ask to access, correct, delete or export your data, object to or restrict how it is used, and withdraw consent. Contact us using the address below. You can also complain to your data protection authority.',
        ],
    },
    {
        title: 'Changes',
        body: ['We will update this page when our practices change and revise the date above.'],
    },
];

export default async function PrivacyPage({ params }: { params: Promise<{ locale: string }> }) {
    setRequestLocale((await params).locale);
    return (
        <LegalPage
            title="Privacy Policy"
            updated="1 December 2026"
            intro="This policy explains what personal data FlightAgent (we, us) processes when you use www.flightagent.io, and the choices you have."
            sections={SECTIONS}
        />
    );
}
