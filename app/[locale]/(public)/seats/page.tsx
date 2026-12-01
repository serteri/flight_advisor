import { setRequestLocale } from 'next-intl/server';
import { SeatDirectory } from '@/components/seats/SeatDirectory';
import { CONFIGURATION_NOTE } from '@/lib/seats/aircraft';
import { seatsMetadata } from '@/lib/seats/seo';

export const metadata = seatsMetadata(
    '/seats',
    'Aircraft seat guide: best seats by plane type',
    'Find the best seats on major aircraft: typical cabin layouts, legroom and width, zones to pick and avoid, and a free seat priority advisor.',
);

export default async function SeatsPage({ params }: { params: Promise<{ locale: string }> }) {
    setRequestLocale((await params).locale);
    return (
        <div className="mx-auto max-w-6xl space-y-8 px-4 py-10">
            <header>
                <h1 className="text-4xl font-extrabold text-slate-900">Which seat should you pick?</h1>
                <p className="mt-3 max-w-2xl text-lg text-slate-600">
                    Typical cabin layouts and the zones worth choosing or avoiding on major aircraft. Free, no sign-in.
                </p>
            </header>
            <SeatDirectory />
            <p className="text-xs text-slate-500">{CONFIGURATION_NOTE}</p>
        </div>
    );
}
