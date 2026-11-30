import type { Metadata } from 'next';
import { Bell, Link2, ListChecks, Plane } from 'lucide-react';
import { setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/routing';

export const metadata: Metadata = {
    title: { absolute: 'Airport Transfer Flight Tracking — FlightAgent' },
    description: 'Guest flight tracking for airport transfer companies, chauffeurs and hosts: one arrivals board and a driver link for every pickup.',
};

const FEATURES = [
    {
        icon: ListChecks,
        title: 'One arrivals board',
        text: 'Today’s and tomorrow’s guest flights in arrival order, with colour-coded status, terminal and gate.',
    },
    {
        icon: Link2,
        title: 'A link for every driver',
        text: 'Send a read-only page with the arrival time, delay, terminal, guest name and pickup note. No app, no login.',
    },
    {
        icon: Bell,
        title: 'Delay and landing alerts',
        text: 'Flights are rechecked around arrival. Shifts of 15 minutes or more, cancellations, diversions and landings are emailed to you and marked on the board.',
    },
];

export default async function TransfersPage({ params }: { params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    setRequestLocale(locale);

    return (
        <div className="min-h-screen bg-slate-950 text-white">
            <header className="max-w-5xl mx-auto flex items-center justify-between px-6 py-5">
                <span className="flex items-center gap-2 font-bold">
                    <Plane size={18} className="text-sky-400" /> FlightAgent <span className="text-slate-400 font-medium">Transfers</span>
                </span>
                <Link href="/ops" className="text-sm font-medium text-slate-300 hover:text-white">Arrivals board</Link>
            </header>

            <main className="max-w-5xl mx-auto px-6 pb-24">
                <section className="py-16 sm:py-24 max-w-3xl">
                    <p className="text-sm font-semibold uppercase tracking-widest text-sky-400">
                        For airport transfer companies, chauffeurs and hosts
                    </p>
                    <h1 className="mt-4 text-4xl sm:text-5xl font-bold tracking-tight">
                        Stop paying drivers to wait at the airport — automatic delay &amp; landing alerts
                    </h1>
                    <p className="mt-6 text-lg text-slate-300">
                        Add a guest’s flight number, see when it is due, and give your driver one link with everything
                        needed for the pickup.
                    </p>
                    <Link
                        href="/ops"
                        className="mt-8 inline-block rounded-lg bg-sky-500 px-6 py-3 font-semibold text-slate-950 hover:bg-sky-400"
                    >
                        Open your arrivals board
                    </Link>
                </section>

                <section className="grid gap-5 sm:grid-cols-3">
                    {FEATURES.map(({ icon: Icon, title, text }) => (
                        <article key={title} className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
                            <Icon className="text-sky-400" size={22} />
                            <h2 className="mt-4 font-semibold">{title}</h2>
                            <p className="mt-2 text-sm text-slate-400">{text}</p>
                        </article>
                    ))}
                </section>
            </main>
        </div>
    );
}
