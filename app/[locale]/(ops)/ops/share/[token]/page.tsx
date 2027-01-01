// /ops/share/[token] - the driver's view. Public on purpose: no login, the
// unguessable token is the access. Shows only what lib/ops/shareView.ts lists.

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FlightDataAttribution } from '@/components/FlightDataAttribution';
import StatusBadge from '@/components/ops/StatusBadge';
import LocalTime from '@/components/ops/LocalTime';
import { prismaShareStore } from '@/lib/ops/store';
import { getShareView } from '@/lib/ops/shareView';
import { describeDelta } from '@/lib/ops/status';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
    title: 'Flight status',
    description: 'Live arrival status for your pickup.',
    // The link is the secret: keep it out of search results and Referer headers.
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
};

export default async function SharePage({ params }: { params: Promise<{ token: string }> }) {
    const { token } = await params;
    const view = await getShareView(prismaShareStore, token).catch((error) => {
        console.error('[ops share] lookup failed', error);
        return null;
    });
    if (!view) notFound();

    const delta = view.status === 'UNKNOWN' ? null : describeDelta(view.delayMinutes);
    const eta = view.estimatedArrival ?? view.scheduledArrival;
    const changed = view.estimatedArrival && view.scheduledArrival && view.estimatedArrival !== view.scheduledArrival;

    return (
        <main className="mx-auto flex min-h-screen max-w-md flex-col gap-5 bg-white px-5 py-8">
            <header>
                <p className="text-sm font-medium uppercase tracking-wide text-slate-500">Flight</p>
                <h1 className="text-3xl font-extrabold text-slate-900">{view.flightNumber}</h1>
                {view.origin && view.destination && <p className="text-slate-600">{view.origin} → {view.destination}</p>}
            </header>

            <div><StatusBadge status={view.status} large /></div>

            <section className="rounded-2xl bg-slate-50 p-5">
                <p className="text-sm text-slate-500">Expected arrival</p>
                <p className="text-5xl font-extrabold tabular-nums text-slate-900"><LocalTime iso={eta} /></p>
                {delta && <p className="mt-1 text-lg font-semibold text-slate-800">{delta}</p>}
                {changed && <p className="mt-1 text-sm text-slate-500">Scheduled <LocalTime iso={view.scheduledArrival} /></p>}
            </section>

            <dl className="grid grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 p-4"><dt className="text-sm text-slate-500">Terminal</dt><dd className="text-2xl font-bold text-slate-900">{view.terminal ?? '-'}</dd></div>
                <div className="rounded-xl border border-slate-200 p-4"><dt className="text-sm text-slate-500">Gate</dt><dd className="text-2xl font-bold text-slate-900">{view.gate ?? '-'}</dd></div>
            </dl>

            {view.guestName && (
                <section><p className="text-sm text-slate-500">Guest</p><p className="text-xl font-semibold text-slate-900">{view.guestName}</p></section>
            )}
            {view.pickupNote && (
                <section><p className="text-sm text-slate-500">Pickup note</p><p className="whitespace-pre-wrap text-lg text-slate-900">{view.pickupNote}</p></section>
            )}

            <footer className="mt-auto text-sm text-slate-500">
                {view.lastCheckedAt ? <>Last checked <LocalTime iso={view.lastCheckedAt} withDate /></> : 'Not verified with the airline schedule yet.'}
            </footer>
            <FlightDataAttribution className="text-xs text-slate-500" />
        </main>
    );
}
