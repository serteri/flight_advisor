import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { OpsBoard, type BoardRow } from '@/components/transfers/OpsBoard';
import { delayLabel, formatDay, formatTime } from '@/lib/transfers/display';
import { listBoard } from '@/lib/transfers/service';
import { getOpsUserId, transfersDeps } from '@/lib/transfers/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: { absolute: 'Arrivals board — FlightAgent Transfers' },
    description: 'Today’s and tomorrow’s guest arrivals.',
    robots: { index: false, follow: false },
};

export default async function OpsPage({ params }: { params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    setRequestLocale(locale);
    const prefix = locale === 'en' ? '' : `/${locale}`;

    const userId = await getOpsUserId();
    if (!userId) redirect(`${prefix}/login?callbackUrl=${encodeURIComponent(`${prefix}/ops`)}`);

    const rows: BoardRow[] = (await listBoard(transfersDeps, userId)).map((f) => {
        const zone = f.destinationTimeZone;
        const arrival = f.estimatedArrival ?? f.scheduledArrival;
        return {
            id: f.id,
            bucket: f.bucket,
            flightNumber: f.flightNumber,
            route: `${f.origin ?? '???'} → ${f.destination ?? '???'}`,
            guestName: f.guestName,
            driverName: f.driverName,
            driverPhone: f.driverPhone,
            pickupNote: f.pickupNote,
            arrivalDay: formatDay(arrival, zone),
            arrivalTime: formatTime(arrival, zone),
            scheduledTime: formatTime(f.scheduledArrival, zone),
            delay: delayLabel(f.delayMinutes),
            status: f.status,
            terminal: f.terminal,
            gate: f.gate,
            sharePath: `${prefix}/ops/share/${f.shareToken}`,
            liveArrival: f.nextCheckAt ? arrival.getTime() : null,
            lastChecked: f.lastCheckedAt ? `${formatDay(f.lastCheckedAt, zone)}, ${formatTime(f.lastCheckedAt, zone)}` : null,
            nextCheck: f.nextCheckAt ? `${formatDay(f.nextCheckAt, zone)}, ${formatTime(f.nextCheckAt, zone)}` : null,
            alert: f.alertMessage && f.alertAt ? `${f.alertMessage} (noticed ${formatTime(f.alertAt, zone)})` : null,
        };
    });

    return <OpsBoard rows={rows} />;
}
