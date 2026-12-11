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
            'Compensation claims: where claim submission is available, your name, email, signature, consent, any document you upload and, for a claim package, your bank account number (IBAN). Submitting claims with documents may be switched off.',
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
        title: 'Automated Decision-Making & AI Transparency (Australian Privacy Principles 1.7–1.9)',
        body: [
            'Parts of FlightAgent are run by computer programs. They follow fixed, written rules rather than artificial intelligence or machine learning. No live feature uses AI to assess you or your flights.',
        ],
        subsections: [
            {
                title: 'Kinds of personal information used',
                items: [
                    'Contact and account details: email address, name, phone number, notification settings, a push notification token if one is registered, and plan or subscription status.',
                    'Flight and booking details: flight numbers, dates, airports, schedules, delay and cancellation status, passenger name, booking reference and booking text you submit.',
                    'Transfer board details: flight number and date, driver phone number and alert email, and the guest name, driver name and pickup note shown in messages or driver links.',
                    'Abuse and usage limits: email address, a keyed hash of your IP address and usage counts.',
                ],
            },
            {
                title: 'Decisions made solely by computer programs',
                body: ['No person reviews these before they take effect:'],
                items: [
                    'Flight alerts: whether to message you, and how. We email about cancellations, about arrival delays when they pass 15, 30, 60, 120, 180 or 240 minutes, and about gate or terminal changes within 6 hours of departure. SMS is used only for critical changes, if we hold your phone number.',
                    'Transfer board alerts: an email, and an SMS to the driver where a number was entered, when a flight is cancelled, diverted or landed, or its delay moves by 15 minutes or more.',
                    'Compensation follow-up: when the screening below indicates you may have a claim, we create a pending claim record and email you. We do not file a claim with an airline automatically.',
                    'Claim documents: a claim letter or claim package is produced only if the same screening says you are likely eligible.',
                    'Stopping or skipping monitoring: if the flight-data provider reports that a flight does not exist close to departure, monitoring stops and we email you. Checks can be skipped when our flight-data allowance runs low.',
                    'Limits: plan limits and anti-abuse limits can refuse a request or hold back a message.',
                ],
            },
            {
                title: 'Decisions substantially assisted by computer programs',
                body: ['These give you a result to act on. All are rule-based, not AI:'],
                items: [
                    'EU261 / UK261 compensation screening: uses your route, airline, scheduled times and delay or cancellation to show “likely eligible”, “not eligible” or “needs information”, with an estimated amount and reasons. It cannot assess every circumstance and is not legal advice. A “not eligible” result does not remove any legal right.',
                    'Disruption guidance and playbooks, including the rescue page: general steps based on the type of disruption, your route or airline and the answers you choose.',
                    'Connection risk and seat suggestions: calculated from the layover or seat preferences you select. They do not use your account details.',
                    'Booking text reading: picks flight details out of text you submit and can start monitoring that trip. Check the details, as it can misread them.',
                ],
            },
            {
                title: 'Third-party AI and automation providers',
                body: [
                    'We do not send your personal information to any third-party AI model. Our code contains an unused connector for Google’s Gemini AI; no live feature calls it. We will update this page before any AI feature handles personal information.',
                    'The automation described above relies on providers listed under “Service providers”, including AeroDataBox (flight data), Upstash QStash (timing of checks), Resend or Mailjet (email), Twilio (SMS), and Vercel and Neon (running the programs and storing data). The eligibility and alert rules are our own.',
                ],
            },
            {
                title: 'Human review and questions',
                body: [
                    'If you think an automated result is wrong, or want to know how it was reached, contact us using the address in the Contact section below. Include the flight number, date and what you disagree with. A person will review it, explain the main factors and correct our records where needed. This does not affect your right to claim from the airline or to complain to a regulator; in Australia, privacy complaints can be made to the Office of the Australian Information Commissioner.',
                ],
            },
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
            updated="12 December 2026"
            intro="This policy explains what personal data FlightAgent (we, us) processes when you use www.flightagent.io, and the choices you have."
            sections={SECTIONS}
        />
    );
}
