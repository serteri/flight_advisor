import { setRequestLocale } from 'next-intl/server';
import { ConnectionCalculator } from '@/components/connections/ConnectionCalculator';
import { HubGrid } from '@/components/connections/HubGrid';
import { connectionsMetadata } from '@/lib/connections/seo';

export const metadata = connectionsMetadata(
    '/connections',
    'Connection Risk Checker: is your layover long enough?',
    'Check a layover for free: time needed, step-by-step breakdown and risk level for protected and self-transfer connections at major hubs.',
);

export default async function ConnectionsPage({ params }: { params: Promise<{ locale: string }> }) {
    setRequestLocale((await params).locale);
    return (
        <div className="mx-auto max-w-6xl space-y-10 px-4 py-10">
            <header>
                <h1 className="text-4xl font-extrabold text-slate-900">Is your layover long enough?</h1>
                <p className="mt-3 max-w-2xl text-lg text-slate-600">
                    See how much time your connection is likely to need, where it goes, and what to check before you fly. Free, no sign-in.
                </p>
            </header>
            <ConnectionCalculator />
            <section>
                <h2 className="mb-4 text-2xl font-bold text-slate-900">Hub airport guides</h2>
                <HubGrid />
            </section>
        </div>
    );
}
