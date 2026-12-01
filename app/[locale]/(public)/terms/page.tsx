import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { LegalPage, type LegalSection } from '@/components/legal/LegalPage';
import { Link } from '@/i18n/routing';
import { SITE_URL } from '@/lib/config/site';

export const metadata: Metadata = {
    title: 'Terms of Service',
    description: 'The rules for using FlightAgent, including what its estimates and guides are and are not.',
    // English only, so every locale prefix points at the bare URL.
    alternates: { canonical: `${SITE_URL}/terms` },
};

const SECTIONS: LegalSection[] = [
    {
        title: 'What FlightAgent does',
        body: [
            'FlightAgent offers flight monitoring and alerts, compensation guidance and claim letters, a delay and cancellation rescue assistant, connection and seat guides, and an arrivals board for transfer operators. We are not an airline, travel agent, insurer or law firm, and we are not affiliated with or endorsed by the airlines, airports or manufacturers we mention.',
        ],
    },
    {
        title: 'Not legal advice',
        body: [
            'Everything about EU261, UK261, Turkey’s SHY-Passenger rules, US Department of Transportation rules or any other passenger rights, including the rescue assistant, eligibility results, amounts, suggested wording and claim letters, is general information and not legal advice. It does not create a lawyer–client relationship. Eligibility depends on facts we may not know, airlines may dispute it (for example by citing extraordinary circumstances), and rules change. Check the official rules or ask a qualified adviser before relying on it. Compensation is never guaranteed.',
        ],
    },
    {
        title: 'Connection times and seat guides are estimates',
        items: [
            'Connection times are typical planning baselines prepared by FlightAgent. They are not official minimum connection times from airlines or airports and do not guarantee that you will make a connection.',
            'Seat maps, seat measurements and seat suggestions are non-official baselines compiled from third-party sources. The aircraft and configuration on your flight can differ or change. Check your airline’s seat map.',
        ],
    },
    {
        title: 'Flight data and alerts',
        body: [
            'Flight data comes from third parties and can be late, incomplete or wrong. Checks run at intervals, and emails or text messages can be delayed or not arrive. Do not rely on FlightAgent as your only source: confirm with the airline or airport, especially before travelling or sending a driver.',
        ],
    },
    {
        title: 'Your account and acceptable use',
        items: [
            'Give accurate information, keep your sign-in details and links secure, and tell us if you suspect misuse.',
            'Do not break the law, send unwanted messages, enter data you are not allowed to share, probe or disrupt the service, get around limits, or scrape or resell it without permission.',
            'We may limit, suspend or close access that breaks these terms or puts the service or others at risk.',
        ],
    },
    {
        title: 'Transfer operators',
        body: [
            'You are responsible for the guest and driver data you enter, for having permission to message the numbers and addresses you add, for who receives your driver links, and for your own pickup decisions.',
        ],
    },
    {
        title: 'Paid plans and partner links',
        body: [
            'Where paid plans are offered, the price and billing period are shown before you buy and payment is handled by Stripe. You can manage or cancel a subscription through the billing portal in your account. Statutory cancellation and refund rights are not affected.',
            'Some links to third parties, such as claim services, are affiliate links: we may earn a commission if you use them. Their services are governed by their own terms.',
        ],
    },
    {
        title: 'Availability and liability',
        body: [
            'The service is provided as is and as available, and features can change or stop. To the extent the law allows, we are not liable for indirect or consequential loss, or for missed flights or connections, lost compensation, extra travel costs or lost business arising from reliance on the service. Nothing in these terms limits liability or consumer rights that cannot legally be limited.',
        ],
    },
    {
        title: 'Changes',
        body: ['We may update these terms and will revise the date above. Continuing to use the service after a change means you accept the updated terms.'],
    },
];

export default async function TermsPage({ params }: { params: Promise<{ locale: string }> }) {
    setRequestLocale((await params).locale);
    return (
        <>
            <LegalPage
                title="Terms of Service"
                updated="1 December 2026"
                intro="These terms apply when you use www.flightagent.io. If you do not agree with them, please do not use the service."
                sections={SECTIONS}
            />
            <p className="mx-auto max-w-3xl px-4 pb-12 text-slate-700 md:px-6">
                How we handle personal data is described in the <Link href="/privacy" className="font-semibold text-sky-700 underline">Privacy Policy</Link>.
            </p>
        </>
    );
}
