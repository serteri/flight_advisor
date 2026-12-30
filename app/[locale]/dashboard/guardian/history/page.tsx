import { routeVerifyingApplies } from '@/lib/guardian/tripBuckets';
import { Link, redirect } from '@/i18n/routing';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { routeText } from '@/lib/guardian/tripDisplay';
import { eventText, eventTypeName } from '@/lib/guardian/eventText';
import { intlLocaleFor } from '@/lib/i18n/appLocale';
import { ArrowLeft, Clock3, Plane, ShieldAlert } from 'lucide-react';

const toStatusLabel = (status?: string | null, delayMinutes?: number) => {
    const normalized = (status || '').toLowerCase();
    if (normalized.includes('cancel')) return 'CANCELLED';
    if ((delayMinutes || 0) > 0 || normalized.includes('delay')) return 'DELAYED';
    if (!status || normalized.includes('unknown')) return 'UNKNOWN';
    return 'ON_TIME';
};

const statusBadgeClass = (status: string) => {
    if (status === 'CANCELLED') return 'bg-red-100 text-red-700 border-red-200';
    if (status === 'DELAYED') return 'bg-amber-100 text-amber-700 border-amber-200';
    if (status === 'ON_TIME') return 'bg-emerald-100 text-emerald-700 border-emerald-200';
    return 'bg-slate-100 text-slate-700 border-slate-200';
};

const alertTypeBadgeClass = (eventType: string) => {
    if (eventType === 'DELAY_DETECTED') return 'border-amber-200 bg-amber-100 text-amber-700';
    if (eventType === 'CANCELLATION_DETECTED') return 'border-red-200 bg-red-100 text-red-700';
    if (eventType === 'GATE_CHANGE' || eventType === 'TERMINAL_CHANGE') return 'border-sky-200 bg-sky-100 text-sky-700';
    return 'border-slate-200 bg-slate-100 text-slate-700';
};

const formatDateTime = (value: Date, locale: string) =>
    new Intl.DateTimeFormat(intlLocaleFor(locale), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' }).format(value) + ' UTC';

const formatDate = (value: Date | null | undefined, locale: string) =>
    value ? new Intl.DateTimeFormat(intlLocaleFor(locale), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(value) : '-';

export default async function GuardianHistoryPage({ params }: { params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    setRequestLocale(locale);
    const t = await getTranslations('GuardianHistory');
    const tDisplay = await getTranslations('TripDisplay');
    const session = await auth();
    if (!session || !session.user?.id) {
        redirect({ href: '/login', locale });
    }
    const userId = session!.user!.id;

    const trips = await prisma.monitoredTrip.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        include: {
            segments: {
                orderBy: { segmentOrder: 'asc' },
                select: {
                    id: true,
                    segmentOrder: true,
                    airlineCode: true,
                    flightNumber: true,
                    origin: true,
                    destination: true,
                    departureDate: true,
                    arrivalDate: true,
                },
            },
            snapshot: {
                select: {
                    status: true,
                    delayMinutes: true,
                    eu261Eligible: true,
                    snapshotAt: true,
                },
            },
            alertEvents: {
                orderBy: { detectedAt: 'desc' },
                select: {
                    id: true,
                    eventType: true,
                    severity: true,
                    title: true,
                    message: true,
                    payload: true,
                    detectedAt: true,
                },
            },
        },
    });

    const allEvents = trips
        .flatMap((trip) =>
            trip.alertEvents.map((event) => ({
                ...event,
                tripId: trip.id,
                routeLabel: trip.routeLabel,
                segment: trip.segments[0],
            })),
        )
        .sort((a, b) => new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime());
    const recentEvents = allEvents.slice(0, 20);

    const summary = {
        totalTripsMonitored: trips.length,
        totalDelaysDetected: allEvents.filter((event) => /delay/i.test(event.eventType || '')).length,
        totalHoursDelayed: trips.reduce((sum, trip) => sum + ((trip.snapshot?.delayMinutes || 0) / 60), 0),
        eu261ClaimsGenerated: trips.filter((trip) => Boolean(trip.snapshot?.eu261Eligible)).length,
    };

    return (
        <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
            <div className="max-w-7xl mx-auto px-4 md:px-6 py-10 space-y-8">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <Link
                            href="/dashboard/guardian"
                            className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-sky-600 transition-colors"
                        >
                            <ArrowLeft className="w-4 h-4" /> {t('backToGuardian')}
                        </Link>
                        <h1 className="mt-3 text-3xl md:text-4xl font-black text-slate-900">{t('title')}</h1>
                        <p className="text-slate-500 mt-1">{t('subtitle')}</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                        <div className="text-xs uppercase tracking-wider font-bold text-slate-500">{t('totalTripsMonitored')}</div>
                        <div className="mt-2 text-3xl font-black text-slate-900">{summary.totalTripsMonitored}</div>
                    </div>
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                        <div className="text-xs uppercase tracking-wider font-bold text-slate-500">{t('totalDelaysDetected')}</div>
                        <div className="mt-2 text-3xl font-black text-amber-600">{summary.totalDelaysDetected}</div>
                    </div>
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                        <div className="text-xs uppercase tracking-wider font-bold text-slate-500">{t('totalHoursDelayed')}</div>
                        <div className="mt-2 text-3xl font-black text-sky-600">{summary.totalHoursDelayed.toFixed(1)}</div>
                    </div>
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                        <div className="text-xs uppercase tracking-wider font-bold text-slate-500">{t('eu261EligibleTrips')}</div>
                        <div className="mt-2 text-3xl font-black text-emerald-600">{summary.eu261ClaimsGenerated}</div>
                    </div>
                </div>

                <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-4">
                    <div className="flex items-center gap-2">
                        <Plane className="w-5 h-5 text-sky-600" />
                        <h2 className="text-lg font-bold text-slate-900">{t('tripHistory')}</h2>
                    </div>
                    {trips.length === 0 ? (
                        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
                            {t('noTripHistory')}
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="min-w-full text-sm">
                                <thead>
                                    <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-slate-500">
                                        <th className="py-3 pr-4">{t('table.route')}</th>
                                        <th className="py-3 pr-4">{t('table.flight')}</th>
                                        <th className="py-3 pr-4">{t('table.departureDate')}</th>
                                        <th className="py-3 pr-4">{t('table.status')}</th>
                                        <th className="py-3 pr-4">{t('table.maxDelay')}</th>
                                        <th className="py-3 pr-4">{t('table.eu261')}</th>
                                        <th className="py-3 pr-4">{t('table.actions')}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {trips.map((trip) => {
                                        const firstSegment = trip.segments[0];
                                        const lastSegment = trip.segments[trip.segments.length - 1];
                                        const status = toStatusLabel(trip.snapshot?.status, trip.snapshot?.delayMinutes || 0);
                                        return (
                                            <tr key={trip.id} className="border-b border-slate-100 align-top">
                                                <td className="py-3 pr-4 font-semibold text-slate-900">
                                                    {(firstSegment && lastSegment ? routeText(firstSegment.origin, lastSegment.destination) : null)
                                                        ?? (routeVerifyingApplies(trip.status) ? tDisplay('routeVerifying') : (firstSegment ? `${firstSegment.airlineCode}${firstSegment.flightNumber}` : tDisplay('status.UNKNOWN')))}
                                                </td>
                                                <td className="py-3 pr-4 text-slate-700">
                                                    {firstSegment
                                                        ? `${firstSegment.airlineCode}${firstSegment.flightNumber}`
                                                        : t('unknown')}
                                                </td>
                                                <td className="py-3 pr-4 text-slate-700">{formatDate(firstSegment?.departureDate, locale)}</td>
                                                <td className="py-3 pr-4">
                                                    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-bold ${statusBadgeClass(status)}`}>
                                                        {t(`status.${status}`)}
                                                    </span>
                                                </td>
                                                <td className="py-3 pr-4 text-slate-700">{t('minutes', { value: trip.snapshot?.delayMinutes ?? 0 })}</td>
                                                <td className="py-3 pr-4">
                                                    {trip.snapshot?.eu261Eligible ? (
                                                        <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-700">
                                                            {t('eligible')}
                                                        </span>
                                                    ) : (
                                                        <span className="text-slate-500">-</span>
                                                    )}
                                                </td>
                                                <td className="py-3 pr-4">
                                                    <Link
                                                        href={`/dashboard/guardian/${trip.id}`}
                                                        className="text-sky-700 hover:text-sky-800 font-semibold"
                                                    >
                                                        {t('view')}
                                                    </Link>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>

                <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-4">
                    <div className="flex items-center gap-2">
                        <ShieldAlert className="w-5 h-5 text-amber-600" />
                        <h2 className="text-lg font-bold text-slate-900">{t('disruptionTimeline')}</h2>
                    </div>
                    {recentEvents.length === 0 ? (
                        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
                            {t('noAlertEvents')}
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {recentEvents.map((event) => {
                                const text = eventText(event, locale, {
                                    flightNumber: event.segment ? `${event.segment.airlineCode}${event.segment.flightNumber}` : null,
                                    airlineCode: event.segment?.airlineCode ?? null,
                                    origin: event.segment?.origin ?? null,
                                    destination: event.segment?.destination ?? null,
                                });
                                return (
                                <div key={event.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                                            <Clock3 className="w-3.5 h-3.5" /> {formatDateTime(event.detectedAt, locale)}
                                        </span>
                                        <span className="text-slate-300">•</span>
                                        <span className="text-sm font-semibold text-slate-900">{event.routeLabel}</span>
                                        <span className="text-slate-300">•</span>
                                        <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-bold ${alertTypeBadgeClass(event.eventType)}`}>
                                            {eventTypeName(event.eventType, locale)}
                                        </span>
                                    </div>
                                    <div className="mt-2 text-sm text-slate-700">{text.message ? `${text.title}: ${text.message}` : text.title}</div>
                                </div>
                            );})}
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}
