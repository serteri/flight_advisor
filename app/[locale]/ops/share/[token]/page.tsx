import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { AutoRefresh } from '@/components/transfers/AutoRefresh';
import { DriverView } from '@/components/transfers/DriverView';
import { getSharedFlight } from '@/lib/transfers/service';
import { transfersDeps } from '@/lib/transfers/server';

// Public and read-only: the unguessable token is the only credential.
export const dynamic = 'force-dynamic';

export default async function DriverSharePage({ params }: { params: Promise<{ locale: string; token: string }> }) {
    const { locale, token } = await params;
    setRequestLocale(locale);

    const flight = await getSharedFlight(transfersDeps, token);
    if (!flight) notFound();

    const finished = flight.status === 'LANDED' || flight.status === 'CANCELLED';
    const arrival = flight.estimatedArrival ?? flight.scheduledArrival;

    return (
        <>
            <AutoRefresh arrivals={finished ? [] : [arrival.getTime()]} />
            <DriverView flight={flight} />
        </>
    );
}
