// /transfers - landing page for airport-transfer companies, chauffeurs and
// hosts. Deliberately about drivers and guests only.

import { isMonitoringPublic } from '@/lib/flightData/monitoringAccess';
import type { Metadata } from 'next';
import Link from 'next/link';
import { setRequestLocale } from 'next-intl/server';
import { SITE_URL } from '@/lib/config/site';
import OpsTopBar from '@/components/ops/OpsTopBar';

export const metadata: Metadata = {
    title: 'Guest & driver flight tracking for airport transfers',
    description: isMonitoringPublic()
        ? 'Know when your guest really lands. A live arrivals board and a read-only link for your driver.'
        : 'An arrivals board for airport transfer companies and hosts. Not open to new users yet.',
    robots: { index: true, follow: true },
    // English only: /tr and /de show the same page.
    alternates: { canonical: `${SITE_URL}/transfers` },
};

const STEPS = [
    { n: '1', title: 'Add the guest’s flight', text: 'Flight number and date. We fetch the scheduled arrival, terminal and status.' },
    { n: '2', title: 'Send your driver the link', text: 'One tap copies a read-only page that works on any phone, with no app and no login.' },
    { n: '3', title: 'Leave when it makes sense', text: 'The driver sees the updated arrival time and how late or early the flight is.' },
];

const FOR = ['Airport transfer companies', 'Chauffeurs and private drivers', 'Boutique hotels', 'Airbnb and holiday-rental hosts'];

export default async function TransfersPage({ params }: { params: Promise<{ locale: string }> }) {
    setRequestLocale((await params).locale);
    return (
        <>
        <OpsTopBar active="transfers" />
        <main className="bg-white text-slate-900">
            <section className="mx-auto max-w-4xl px-5 pb-16 pt-16 text-center">
                <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">For transfer companies and hosts</p>
                <h1 className="mt-3 text-4xl font-extrabold leading-tight sm:text-5xl">
                    Stop paying drivers to wait at the airport
                </h1>
                <p className="mx-auto mt-5 max-w-2xl text-xl text-slate-600">
                    Automatic delay &amp; landing alerts for every guest you collect.
                </p>
                {isMonitoringPublic() ? (
                    <div className="mt-8">
                        <Link href="/ops" className="inline-block rounded-xl bg-slate-900 px-8 py-4 text-lg font-semibold text-white hover:bg-slate-800">
                            Open the arrivals board
                        </Link>
                    </div>
                ) : (
                    <div className="mt-8 space-y-4">
                        <p role="status" className="mx-auto max-w-xl rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
                            The arrivals board is not open to new users yet. It is limited to internal testing for now.
                        </p>
                        <Link href="/tools" className="inline-block rounded-xl bg-slate-900 px-8 py-4 text-lg font-semibold text-white hover:bg-slate-800">
                            Explore tools
                        </Link>
                        <p><Link href="/ops" className="text-sm text-slate-600 underline underline-offset-4">Internal testers: open the arrivals board</Link></p>
                    </div>
                )}
            </section>

            <section className="bg-slate-50 px-5 py-14">
                <div className="mx-auto grid max-w-4xl gap-6 sm:grid-cols-3">
                    {STEPS.map((s) => (
                        <div key={s.n} className="rounded-2xl bg-white p-6 shadow-sm">
                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 font-bold text-white">{s.n}</div>
                            <h2 className="mt-4 text-lg font-bold">{s.title}</h2>
                            <p className="mt-2 text-slate-600">{s.text}</p>
                        </div>
                    ))}
                </div>
            </section>

            <section className="mx-auto max-w-4xl px-5 py-14">
                <h2 className="text-2xl font-bold">Built for</h2>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                    {FOR.map((item) => (
                        <li key={item} className="rounded-xl border border-slate-200 p-4 font-medium">{item}</li>
                    ))}
                </ul>
                {isMonitoringPublic() && <div className="mt-10 text-center">
                    <Link href="/ops" className="inline-block rounded-xl bg-emerald-600 px-8 py-4 text-lg font-semibold text-white hover:bg-emerald-700">
                        Track your first guest flight
                    </Link>
                </div>}
            </section>
        </main>
        </>
    );
}
