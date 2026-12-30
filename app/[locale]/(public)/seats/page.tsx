import { RelatedTools } from '@/components/RelatedTools';
import { setRequestLocale } from 'next-intl/server';
import { SeatDirectory } from '@/components/seats/SeatDirectory';
import { SEAT_MAP_NOTE } from '@/lib/seats/labels';
import { seatsMetadata } from '@/lib/seats/seo';

export const metadata = seatsMetadata(
    '/seats',
    'Airline seat maps: every row and seat',
    'Row-by-row seat maps for Turkish Airlines, Emirates, Qantas, Singapore Airlines and Lufthansa long-haul aircraft, with seats to pick and avoid.',
);

export default async function SeatsPage({ params }: { params: Promise<{ locale: string }> }) {
    setRequestLocale((await params).locale);
    return (
        <div className="mx-auto max-w-6xl space-y-8 px-4 py-10">
            <header>
                <h1 className="text-4xl font-extrabold text-slate-900">Which seat should you pick?</h1>
                <p className="mt-3 max-w-2xl text-lg text-slate-600">
                    Row-by-row maps of specific airline cabins, with every seat. Free, no sign-in.
                </p>
            </header>
            <SeatDirectory />
            <p className="text-xs text-slate-500">{SEAT_MAP_NOTE}</p>
            <div className="mx-auto mt-8 max-w-5xl px-4"><RelatedTools tools={['track', 'connections', 'rescue']} /></div>
        </div>
    );
}
