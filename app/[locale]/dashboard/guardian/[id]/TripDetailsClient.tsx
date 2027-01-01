'use client';

import { scheduleDate, scheduleTime } from '@/lib/guardian/flightScheduleDisplay';
import { pnrLabel } from '@/lib/guardian/tripBuckets';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { LegalDisclaimer } from '@/components/legal/LegalDisclaimer';
import { routeText } from '@/lib/guardian/tripDisplay';
import { scheduleHistoryFromEvents } from '@/lib/guardian/scheduleHistory';
import { actionGuidance, describeChange } from '@/lib/guardian/disruptionContent';
import { airlineActions } from '@/lib/guardian/airlineActions';
import { dayFirstLocale, formatCheckTime } from '@/lib/guardian/checkTimeFormat';
import {
    flightState,
    historyGroup,
    isScheduleChangeEventType,
    latestMeaningfulChange,
    isSystemEventType,
    lastCheckSummary,
    lastSuccessfulCheck,
    monitoringDelayState,
    monitoringEnded,
    monitoringState,
    hasVerifiedObservation,
    monitoringPlanKeys,
    nextScheduledCheck,
    scheduleState,
    usesNeutralRightsCopy,
    type FlightState,
} from '@/lib/guardian/tripPresentation';
import { Link, useRouter } from '@/i18n/routing';
import {
    AlertTriangle,
    ArrowLeft,
    ArrowRight,
    Bell,
    CheckCircle2,
    Clock,
    Euro,
    Plane,
    ShieldCheck,
} from 'lucide-react';
import { AIRLINE_CLAIM_PORTALS, getAirlineClaimUrl } from '@/lib/airlineClaimPortals';
import { TripAuditLog } from '@/components/guardian/TripAuditLog';
import { RelatedTools } from '@/components/RelatedTools';
import { MONITORING_STYLE, TripLegs } from '@/components/guardian/TripLegs';
import { ShareTrip } from '@/components/guardian/ShareTrip';
import { TripReminders } from '@/components/reminders/TripReminders';
import { eventText, eventTypeName } from '@/lib/guardian/eventText';
import { intlLocaleFor, toAppLocale } from '@/lib/i18n/appLocale';
import { CompensationCard } from '@/components/guardian/CompensationCard';

// Compensation engine result, computed on the server (same as the claim letter).
export type TripCompensationView = {
    regime: 'EU261' | 'UK261' | 'NONE';
    status: 'LIKELY_ELIGIBLE' | 'NOT_ELIGIBLE' | 'NEEDS_INFO';
    amount: number | null;
    currency: 'EUR' | 'GBP' | null;
};

type TripDetailsClientProps = {
    locale: string;
    compensation: TripCompensationView;
    trip: {
        id: string;
        pnr: string | null;
        routeLabel: string;
        status: string;
        lastCheckedAt: Date | string | null;
        nextCheckAt: Date | string;
        scheduledChecks: Array<{ kind: string; runAt: Date | string; status: string; segmentId?: string | null }>;
        checkFrequency: number;
        watchDelay: boolean;
        watchSchedule: boolean;
        watchPrice: boolean;
        watchSeat: boolean;
        watchUpgrade: boolean;
        segments: Array<{
            id: string;
            segmentOrder: number;
            airlineCode: string;
            flightNumber: string;
            origin: string;
            destination: string;
            departureDate: Date | string;
            arrivalDate: Date | string;
            scheduledDepartureUtc: Date | string | null;
            scheduledArrivalUtc: Date | string | null;
            scheduledDepartureLocal: string | null;
            scheduledArrivalLocal: string | null;
            cabinClass: string | null;
            monitorState?: unknown;
        }>;
        alerts: Array<{
            id: string;
            type: string;
            title: string;
            message: string;
            severity: string;
            isRead: boolean;
            createdAt: Date | string;
        }>;
        alertEvents: Array<{
            id: string;
            eventType: string;
            state: string;
            severity: string;
            title: string;
            message: string;
            detectedAt: Date | string;
            payload: unknown;
            queuedAt: Date | string | null;
            sentAt: Date | string | null;
            deliveredAt: Date | string | null;
            failedAt: Date | string | null;
            suppressionReason: string | null;
            deliveries: Array<{
                id: string;
                channel: string;
                status: string;
                attempt: number;
                maxAttempts: number;
                lastError: string | null;
                nextRetryAt: Date | string | null;
                sentAt: Date | string | null;
                updatedAt: Date | string;
            }>;
        }>;
        snapshot: {
            delayMinutes: number;
            status: string;
            dataQuality: string;
            departureGate: string | null;
            arrivalGate: string | null;
            departureTerminal: string | null;
            arrivalTerminal: string | null;
            statusDetail: string | null;
            gateDetail: string | null;
            eu261Eligible: boolean;
            snapshotAt: Date | string;
        } | null;
        deliveries: Array<{
            id: string;
            eventId: string;
            channel: string;
            status: string;
            sentAt: Date | string | null;
            updatedAt: Date | string;
        }>;
    };
};

const formatDateTime = (value: Date | string | null | undefined, intlLocale: string, unknownLabel: string) => {
    if (!value) return unknownLabel;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return unknownLabel;
    return parsed.toLocaleString(intlLocale, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    });
};

const parseNotificationType = (eventId?: string | null): string => {
    if (!eventId) return 'UNKNOWN';
    const parts = eventId.split(':');
    return (parts[1] || 'UNKNOWN').toUpperCase();
};

export function TripDetailsClient({ trip, locale, compensation }: TripDetailsClientProps) {
    const t = useTranslations('GuardianTripDetails');
    const tDisplay = useTranslations('TripDisplay');
    const tv = useTranslations('GuardianV2');
    const router = useRouter();
    const params = useParams<{ locale?: string | string[] }>();
    const [isClearingStale, setIsClearingStale] = useState(false);
    const [isDeletingTrip, setIsDeletingTrip] = useState(false);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [deleteTripError, setDeleteTripError] = useState<string | null>(null);
    const [deleteTripSuccess, setDeleteTripSuccess] = useState<string | null>(null);
    const [claimCopyState, setClaimCopyState] = useState<'idle' | 'copying' | 'copied' | 'failed'>('idle');
    const localeParam = Array.isArray(params?.locale) ? params.locale[0] : params?.locale;
    const safeLocale = (localeParam || locale || 'en').replace(/^\/+/, '');
    const lang = toAppLocale(safeLocale);
    const intlLocale = intlLocaleFor(safeLocale);
    const backLinkHref = '/dashboard/guardian';

    const unknownLabel = t('unknown');
    const dt = (value: Date | string | null | undefined) => formatDateTime(value, intlLocale, unknownLabel);
    const unavailable = t('scheduleUnavailable');

    const firstSegment = trip.segments[0] || null;

    const snapshot = trip.snapshot;
    const delayMinutes = snapshot?.delayMinutes ?? 0;
    const state = flightState(trip);
    const scheduled = nextScheduledCheck(trip.scheduledChecks);
    const monitoring = monitoringState(trip.status, hasVerifiedObservation(trip), Boolean(scheduled));
    const ended = monitoringEnded(monitoring);
    // A finished trip has no next check, whatever rows are left behind.
    const nextCheck = ended ? null : scheduled;
    const lastCheck = lastCheckSummary(trip);
    const lastSuccess = lastSuccessfulCheck(trip);
    const lastSegment = trip.segments[trip.segments.length - 1] || null;
    const checkTime = (value: Date | string) => formatCheckTime(value, intlLocale, firstSegment);

    const cancellationFlag =
        (snapshot?.status || '').toLowerCase().includes('cancel') ||
        trip.alerts.some((alert) => /cancel/i.test(alert.type) || /cancel/i.test(alert.title));

    const delayFlag = delayMinutes > 0 || trip.alerts.some((alert) => /delay/i.test(alert.type) || /delay/i.test(alert.title));
    const scheduleFlag = trip.alerts.some((alert) => /schedule|gate/i.test(alert.type) || /schedule|gate/i.test(alert.title));

    // Display only: status and amount come from the compensation engine.
    const eu261State = compensation.status;
    const isLikelyEligible = eu261State === 'LIKELY_ELIGIBLE';
    const compensationAmount = isLikelyEligible && compensation.amount !== null && compensation.currency
        ? `${compensation.currency} ${compensation.amount}`
        : null;
    const regimeLabel = compensation.regime === 'NONE' ? t('eu261.regimeNone') : compensation.regime;

    const compensationRange = compensationAmount
        ? t('compensation.estimate', { amount: compensationAmount })
        : eu261State === 'NOT_ELIGIBLE'
            ? t('compensation.notEligible')
            : t('compensation.unknown');

    const eu261Explanation = isLikelyEligible
        ? t('explanation.eligible')
        : eu261State === 'NOT_ELIGIBLE'
            ? t('explanation.notEligible')
            : t('explanation.unknown');

    const change = latestMeaningfulChange(trip);
    const airlineLinks = airlineActions(firstSegment?.airlineCode);
    const flightIdentity = {
        flightNumber: firstSegment ? `${firstSegment.airlineCode}${firstSegment.flightNumber}` : null,
        airlineCode: firstSegment?.airlineCode ?? null, origin: firstSegment?.origin ?? null, destination: lastSegment?.destination ?? null,
    };
    const changeView = change ? describeChange(change.facts, flightIdentity, lang) : null;
    const guidance = change || !ended
        ? actionGuidance(change?.facts ?? null, airlineLinks.airlineName, lang)
        : { required: false, summary: tv('action.none'), steps: [tv('action.ended')] };
    const airlineLink = airlineActions(firstSegment?.airlineCode, null, lang).link;
    const scheduleHistory = scheduleHistoryFromEvents(trip.alertEvents);
    const scheduleChangeSeen = scheduleFlag || trip.alertEvents.some((event) => isScheduleChangeEventType(event.eventType));
    const scheduleSt = scheduleState(trip, scheduleChangeSeen, ended);
    const delayStateNow = monitoringDelayState(trip.alertEvents);
    const hasDisruptionDetected = state === 'CANCELLED' || state === 'DELAYED' || cancellationFlag || delayFlag || scheduleFlag;
    // No claim panel where the page says no fixed compensation applies, or nothing happened.
    const shouldShowClaimSection = !usesNeutralRightsCopy(compensation.regime) &&
        (isLikelyEligible || hasDisruptionDetected);
    const airlineCodeForClaim = (firstSegment?.airlineCode || '').trim().toUpperCase();
    const airlineNameForClaim =
        AIRLINE_CLAIM_PORTALS[airlineCodeForClaim]?.name ||
        (airlineCodeForClaim ? t('airlineFallback', { code: airlineCodeForClaim }) : t('airlineFallback', { code: '' }));
    const claimUrl = getAirlineClaimUrl(airlineCodeForClaim, airlineNameForClaim);

    const routeHero = (firstSegment && trip.segments.length > 0
        ? routeText(firstSegment.origin, trip.segments[trip.segments.length - 1].destination)
        : null) ?? tDisplay('routeVerifying');

    const STATE_CLASSES: Record<FlightState, string> = {
        ON_TIME: 'bg-emerald-100 text-emerald-700 border-emerald-200',
        DELAYED: 'bg-amber-100 text-amber-700 border-amber-200',
        CANCELLED: 'bg-red-100 text-red-700 border-red-200',
        NOT_VERIFIED: 'bg-slate-100 text-slate-700 border-slate-200',
        UNABLE_TO_VERIFY: 'bg-slate-100 text-slate-700 border-slate-200',
    };
    const flightStateLabel = tv(`flightStatus.${state}`);
    const flightStateDesc = state === 'NOT_VERIFIED' && ended
        ? tv('flightStatus.desc.ENDED_NOT_VERIFIED')
        : tv(`flightStatus.desc.${state}`, { minutes: delayMinutes });

    const eu261BadgeClasses = isLikelyEligible
        ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
        : eu261State === 'NOT_ELIGIBLE'
            ? 'bg-slate-100 text-slate-700 border-slate-200'
            : 'bg-amber-100 text-amber-700 border-amber-200';




    // Stored alert rows are English; other languages are rebuilt from facts.
    const eventLine = (alert: (typeof trip.alertEvents)[number]) => {
        const text = eventText(alert, lang, flightIdentity);
        return text.message ? `${text.title}: ${text.message}` : text.title;
    };
    const recentChanges = [
        ...trip.alertEvents.filter((alert) => !isSystemEventType(alert.eventType)).slice(0, 5).map((alert) => ({
            id: alert.id,
            when: dt(alert.detectedAt),
            type: eventTypeName(alert.eventType, lang),
            text: eventLine(alert),
            severity: alert.severity,
        })),
        ...trip.alerts.slice(0, 5).map((alert) => ({
            id: alert.id,
            when: dt(alert.createdAt),
            type: eventTypeName(alert.type, lang),
            text: lang === 'en' ? `${alert.title}: ${alert.message}` : eventTypeName(alert.type, lang),
            severity: alert.severity,
        })),
    ].slice(0, 6);

    const watching = [
        trip.watchDelay && tv('watching.delay'),
        tv('watching.cancellation'),
        trip.watchSchedule && tv('watching.schedule'),
        trip.watchSchedule && tv('watching.gate'),
    ].filter(Boolean) as string[];
    const planKeys = monitoringPlanKeys(trip.scheduledChecks);

    const alertsTriggered = trip.alertEvents.filter((alert) => alert.state !== 'SUPPRESSED' && !isSystemEventType(alert.eventType)).length;
    const unreadAlerts = trip.alerts.filter((alert) => !alert.isRead).length;

    const lifecycleDeliveries = trip.alertEvents.flatMap((alert) => alert.deliveries);
    const deliveryRows = lifecycleDeliveries.length > 0 ? lifecycleDeliveries : trip.deliveries;

    const channelState = Array.from(
        deliveryRows.reduce((map, delivery) => {
            const key = delivery.channel.toUpperCase();
            if (!map.has(key)) {
                map.set(key, delivery);
            }
            return map;
        }, new Map<string, (typeof deliveryRows)[number]>()),
    ).map(([channel, delivery]) => ({
        channel,
        status: delivery.status,
        lastSent: delivery.sentAt,
        updatedAt: delivery.updatedAt,
        attempt: 'attempt' in delivery ? delivery.attempt : undefined,
        maxAttempts: 'maxAttempts' in delivery ? delivery.maxAttempts : undefined,
    }));

    const latestNotification = trip.deliveries
        .filter((item) => item.sentAt)
        .sort((a, b) => new Date(b.sentAt as Date | string).getTime() - new Date(a.sentAt as Date | string).getTime())[0] || null;
    const latestNotificationType = parseNotificationType(latestNotification?.eventId);
    const latestLifecycleAlert = trip.alertEvents[0] || null;
    const latestAlertSummary = latestLifecycleAlert
        ? eventLine(latestLifecycleAlert)
        : trip.alerts[0]
            ? (lang === 'en' ? `${trip.alerts[0].title}: ${trip.alerts[0].message}` : eventTypeName(trip.alerts[0].type, lang))
            : t('notifications.noSummary');
    const channelLabel = (status: string | null | undefined) => {
        const key = (status || '').toUpperCase();
        return ['SENT', 'DELIVERED', 'FAILED', 'SKIPPED', 'SUPPRESSED', 'QUEUED', 'PROCESSING', 'RETRYING'].includes(key)
            ? t(`notifications.status.${key}`)
            : t('unknown');
    };

    const clearStaleAlerts = async () => {
        if (isClearingStale) return;
        setIsClearingStale(true);
        try {
            const response = await fetch(`/api/guardian/${trip.id}/alerts/stale`, {
                method: 'DELETE',
            });
            if (!response.ok) {
                throw new Error('Failed to clear stale alerts.');
            }
            router.refresh();
        } catch (error) {
            console.error('[GUARDIAN] Failed to clear stale alerts', error);
        } finally {
            setIsClearingStale(false);
        }
    };

    const deleteTrip = async () => {
        if (isDeletingTrip) return;

        setIsDeletingTrip(true);
        setDeleteTripError(null);
        try {
            const response = await fetch(`/api/guardian/${trip.id}`, {
                method: 'DELETE',
            });

            if (!response.ok) {
                throw new Error('Failed to delete trip.');
            }

            setDeleteTripSuccess(t('modal.tripRemoved'));
            setTimeout(() => {
                router.push(backLinkHref);
                router.refresh();
            }, 900);
        } catch (error) {
            console.error('[GUARDIAN] Failed to delete trip', error);
            setDeleteTripError(t('modal.deleteFailed'));
        } finally {
            setIsDeletingTrip(false);
        }
    };

    const copyClaimLetter = async () => {
        if (claimCopyState === 'copying') return;

        const segmentForClaim = firstSegment;
        if (!segmentForClaim) {
            setClaimCopyState('failed');
            return;
        }

        setClaimCopyState('copying');
        try {
            // The server derives flight, amount and passenger name from the trip.
            const requestLetter = (passengerName?: string) => fetch('/api/compensation/generate-letter', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tripId: trip.id, passengerName }),
            });

            let response = await requestLetter();
            if (response.status === 422) {
                const body = await response.clone().json().catch(() => null);
                if (body?.error === 'passenger_name_required') {
                    const name = window.prompt(t('claim.namePrompt'))?.trim();
                    if (!name) {
                        setClaimCopyState('idle');
                        return;
                    }
                    response = await requestLetter(name);
                }
            }

            if (!response.ok) {
                setClaimCopyState('failed');
                return;
            }

            const letter = await response.text();
            await navigator.clipboard.writeText(letter);
            setClaimCopyState('copied');
        } catch (error) {
            console.error('[GUARDIAN] Failed to copy claim letter', error);
            setClaimCopyState('failed');
        }
    };

    return (
        <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
            <div className="max-w-6xl mx-auto px-4 md:px-6 py-10 space-y-6">
                <button
                    type="button"
                    onClick={() => router.back()}
                    className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-sky-600 transition-colors"
                >
                    <ArrowLeft className="w-4 h-4" /> {t('back')}
                </button>

                {trip.status === 'PENDING_VERIFICATION' && (
                    <div role="status" className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900">
                        {tDisplay('status.PENDING_VERIFICATION')}
                    </div>
                )}
                {trip.status === 'FLIGHT_NOT_FOUND' && (
                    <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                        <div className="font-semibold">{t('flightNotFound.title')}</div>
                        <p className="mt-1">{t('flightNotFound.text')}</p>
                    </div>
                )}
                {isLikelyEligible && compensationAmount && (
                    <CompensationCard tripId={trip.id} amount={compensationAmount} regime={compensation.regime} />
                )}

                <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 md:p-8 space-y-6">
                    <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
                        <div className="space-y-3 min-w-0">
                            <div className="text-xs uppercase tracking-wider font-bold text-slate-400">{tv('productLabel')}</div>
                            <h1 className="text-4xl md:text-5xl font-black tracking-tight text-slate-900 break-words">
                                {firstSegment ? `${firstSegment.airlineCode}${firstSegment.flightNumber}` : routeHero}
                            </h1>
                            <p className="text-2xl font-bold text-slate-700">{routeHero}</p>
                            <p className="text-slate-600">
                                {scheduleDate(firstSegment?.scheduledDepartureLocal, dayFirstLocale(intlLocale), unavailable)}
                            </p>
                            <p className="text-xl font-bold text-slate-900">
                                {scheduleTime(firstSegment?.scheduledDepartureLocal, unavailable)}
                                <span className="mx-2 text-slate-400" aria-hidden="true">→</span>
                                <span className="sr-only">{tv('times.arrives')}</span>
                                {scheduleTime(lastSegment?.scheduledArrivalLocal, unavailable)}
                            </p>
                            <div className="flex flex-wrap items-center gap-3">
                                <span className={`inline-flex items-center rounded-full border px-3 py-1 text-sm font-bold ${STATE_CLASSES[state]}`}>
                                    {flightStateLabel}
                                </span>
                                {pnrLabel(trip.pnr) && (
                                    <span className="text-sm text-slate-500">{t('header.pnr', { pnr: pnrLabel(trip.pnr) ?? '' })}</span>
                                )}
                            </div>
                            <p className="text-sm text-slate-600">{flightStateDesc}</p>
                        </div>

                        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 min-w-full lg:min-w-[320px] shadow-sm space-y-3">
                            <div>
                                <div className="text-xs uppercase tracking-wider font-bold text-slate-500">{tv('guardianStatus.title')}</div>
                                <span className={`mt-1 inline-flex rounded-full border px-3 py-1 text-sm font-bold ${MONITORING_STYLE[monitoring]}`}>{tv(`monitoring.${monitoring}`)}</span>
                                <p className="mt-1 text-xs text-slate-600">{tv(`monitoring.desc.${monitoring}`)}</p>
                            </div>
                            <div>
                                <div className="text-xs uppercase tracking-wider font-bold text-slate-500">{tv('check.last')}</div>
                                <div className="text-sm text-slate-800">
                                    {lastSuccess ? checkTime(lastSuccess) : tv('check.none')}
                                </div>
                                {lastCheck.kind === 'ATTEMPTED' && <div className="text-xs text-slate-500">{tv('check.attempted', { time: checkTime(lastCheck.at) })}</div>}
                            </div>
                            {!ended && (
                            <div>
                                <div className="text-xs uppercase tracking-wider font-bold text-slate-500">
                                    {lastCheck.kind === 'NEVER' ? tv('check.first') : tv('check.next')}
                                </div>
                                <div className="text-sm text-slate-800">{nextCheck ? checkTime(nextCheck.runAt) : tv('check.notScheduled')}</div>
                                {nextCheck?.labelKey && <div className="text-xs text-slate-500">{tv(`checkKind.${nextCheck.labelKey}`)}</div>}
                            </div>
                            )}
                                                    </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <section aria-labelledby="what-changed" className="rounded-2xl border border-slate-200 p-4 bg-white">
                            <h2 id="what-changed" className="text-xs uppercase tracking-wider font-bold text-slate-500 mb-1">{tv('whatChanged.title')}</h2>
                            {changeView ? (
                                <>
                                    <div className="text-lg font-black text-slate-900">{changeView.headline}</div>
                                    <p className="text-sm text-slate-700 mt-1">{changeView.whatChanged}</p>
                                    {(changeView.before || changeView.now) && (
                                        <p className="text-sm text-slate-600 mt-1">
                                            {changeView.before && <span>{changeView.before}</span>}
                                            {changeView.before && changeView.now && <span className="mx-1" aria-hidden="true">→</span>}
                                            {changeView.now && <span className="font-semibold">{changeView.now}</span>}
                                            {changeView.delta && <span className="ml-2 text-slate-500">({changeView.delta})</span>}
                                        </p>
                                    )}
                                </>
                            ) : (
                                <p className="text-sm text-slate-700">{tv('whatChanged.none')}</p>
                            )}
                        </section>
                        <section aria-labelledby="what-to-do" className="rounded-2xl border border-slate-200 p-4 bg-white">
                            <h2 id="what-to-do" className="text-xs uppercase tracking-wider font-bold text-slate-500 mb-1">{tv('whatToDo.title')}</h2>
                            <div className={`text-lg font-black ${guidance.required ? 'text-amber-700' : 'text-emerald-700'}`}>{guidance.summary}</div>
                            <ul className="mt-1 space-y-1 text-sm text-slate-700 list-disc pl-5">
                                {guidance.steps.map((step) => <li key={step}>{step}</li>)}
                            </ul>
                            {guidance.required && airlineLink && (
                                <a href={airlineLink.url} target="_blank" rel="noopener noreferrer"
                                    className="mt-3 inline-flex rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50">
                                    {airlineLink.label}
                                </a>
                            )}
                        </section>
                    </div>

                    {scheduleHistory.length > 0 && (
                        <section aria-labelledby="schedule-history" className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                            <h2 id="schedule-history" className="text-sm font-bold text-slate-900">{tv('scheduleHistory.title')}</h2>
                            <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-4">
                                {scheduleHistory.map((entry) => (
                                    <dl key={entry.part} className="text-sm text-slate-800">
                                        <dt className="text-xs uppercase tracking-wider font-bold text-slate-500">{tv(`scheduleHistory.${entry.part}`)}</dt>
                                        {entry.original && <dd>{tv('scheduleHistory.original')}: {entry.original}</dd>}
                                        {entry.previous && <dd>{tv('scheduleHistory.previous')}: {entry.previous}</dd>}
                                        <dd className="font-bold">{tv('scheduleHistory.current')}: {entry.current}</dd>
                                        {entry.totalShiftMinutes !== null && (
                                            <dd>{tv('scheduleHistory.total')}: {tv('scheduleHistory.minutes', { value: `${entry.totalShiftMinutes > 0 ? '+' : ''}${entry.totalShiftMinutes}` })}</dd>
                                        )}
                                        <dd className="text-xs text-slate-500">{tv('scheduleHistory.detected')}: {checkTime(entry.detectedAt)}</dd>
                                    </dl>
                                ))}
                            </div>
                        </section>
                    )}

                    <section aria-labelledby="airport-info" className="rounded-2xl border border-slate-200 bg-white p-4">
                        <h2 id="airport-info" className="text-xs uppercase tracking-wider font-bold text-slate-500">{tv('airportInfo.title')}</h2>
                        <dl className="mt-2 grid grid-cols-2 md:grid-cols-4 gap-3">
                            {([
                                ['depGate', snapshot?.departureGate],
                                ['depTerminal', snapshot?.departureTerminal],
                                ['arrGate', snapshot?.arrivalGate],
                                ['arrTerminal', snapshot?.arrivalTerminal],
                            ] as const).map(([key, value]) => (
                                <div key={key}>
                                    <dt className="text-xs text-slate-500">{tv(`airportInfo.${key}`)}</dt>
                                    <dd className="text-sm font-bold text-slate-900">{value || tv('airportInfo.na')}</dd>
                                </div>
                            ))}
                        </dl>
                    </section>

                    {delayStateNow === 'DELAYED' && (
                        <div role="status" className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                            <div className="font-semibold mb-1">{tv('monitoringDelay.title')}</div>
                            <p>{tv('monitoringDelay.text')}</p>
                        </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="rounded-2xl border border-slate-200 p-4 bg-white">
                            <div className="text-xs uppercase tracking-wider font-bold text-slate-500 mb-1">{tv('flightStatus.title')}</div>
                            <div className="text-lg font-black text-slate-900">{flightStateLabel}</div>
                            <div className="text-sm text-slate-500 mt-1">{flightStateDesc}</div>
                        </div>
                        <div className="rounded-2xl border border-slate-200 p-4 bg-white">
                            <div className="text-xs uppercase tracking-wider font-bold text-slate-500 mb-1">{tv('schedule.title')}</div>
                            <div className="text-lg font-black text-slate-900">{tv(`schedule.${scheduleSt}`)}</div>
                            <div className="text-sm text-slate-500 mt-1">{tv(`schedule.desc.${scheduleSt}`)}</div>
                        </div>
                        <div className="rounded-2xl border border-slate-200 p-4 bg-white">
                            <div className="text-xs uppercase tracking-wider font-bold text-slate-500 mb-1">{tv('watching.title')}</div>
                            <div className="text-sm font-semibold text-slate-900">{watching.join(' · ')}</div>
                            <div className={`text-sm mt-1 font-bold ${state === 'CANCELLED' ? 'text-red-700' : 'text-emerald-700'}`}>
                                {state === 'CANCELLED' ? tv('action.needed') : tv('action.none')}
                            </div>
                        </div>
                    </div>

                    <details className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                        <summary className="cursor-pointer font-semibold">{tv('dataNote.title')}</summary>
                        <p className="mt-2">{tv('dataNote.text')}</p>
                    </details>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2 space-y-6">
                        {trip.segments.length > 0 && (
                            <TripLegs tripId={trip.id} legs={trip.segments} trip={trip} checks={trip.scheduledChecks} canEdit={trip.status === 'ACTIVE'} />
                        )}
                        {trip.status === 'ACTIVE' && trip.segments.length > 0 && <TripReminders tripId={trip.id} flights={trip.segments.length} />}
                        {trip.segments.length > 0 && <ShareTrip tripId={trip.id} />}
                        <RelatedTools tools={['connections', 'rescue', 'seats']} />
                        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-4">
                            <div className="flex items-center gap-2">
                                <Plane className="w-5 h-5 text-sky-600" />
                                <h2 className="text-lg font-bold text-slate-900">{t('summary.title')}</h2>
                            </div>
                            <div className="space-y-3">
                                {trip.segments.length > 0 ? trip.segments.map((segment) => (
                                    <div key={segment.id} className="rounded-2xl border border-slate-200 p-4 bg-slate-50">
                                        <div className="flex flex-col gap-4">
                                            <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-500 font-bold">
                                                <span>{segment.origin}</span>
                                                <span>{segment.destination}</span>
                                            </div>
                                            <div className="relative">
                                                <div className="h-0.5 w-full bg-slate-200" />
                                                <div className="absolute left-0 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-sky-600" />
                                                <div className="absolute right-0 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-emerald-600" />
                                            </div>
                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                                                <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
                                                    <div className="text-xs uppercase tracking-wider font-bold text-slate-500">{t('summary.depTime')}</div>
                                                    <div className="text-base font-bold text-slate-900">{scheduleTime(segment.scheduledDepartureLocal, unavailable)}</div>
                                                </div>
                                                <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
                                                    <div className="text-xs uppercase tracking-wider font-bold text-slate-500">{t('summary.flight')}</div>
                                                    <div className="text-base font-bold text-slate-900">{segment.airlineCode}{segment.flightNumber}</div>
                                                </div>
                                                <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
                                                    <div className="text-xs uppercase tracking-wider font-bold text-slate-500">{t('summary.arrTime')}</div>
                                                    <div className="text-base font-bold text-slate-900">{scheduleTime(segment.scheduledArrivalLocal, unavailable)}</div>
                                                </div>
                                            </div>
                                            <div className="text-xs text-slate-500">
                                                {t('summary.cabin')} {segment.cabinClass || t('unknown')}
                                            </div>
                                        </div>
                                    </div>
                                )) : (
                                    <div className="rounded-2xl border border-slate-200 p-4 text-sm text-slate-500">{t('summary.noSegments')}</div>
                                )}
                            </div>
                        </div>

                        {usesNeutralRightsCopy(compensation.regime) ? (
                            <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-3">
                                <div className="flex items-center gap-2">
                                    <ShieldCheck className="w-5 h-5 text-slate-500" />
                                    <h2 className="text-lg font-bold text-slate-900">{tv('rights.title')}</h2>
                                </div>
                                <p className="text-sm text-slate-800">{tv('rights.neutral')}</p>
                                <p className="text-sm text-slate-600">{tv('rights.neutralMore')}</p>
                            </div>
                        ) : (
                        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-4">
                            <div className="flex items-center gap-2">
                                <Euro className="w-5 h-5 text-emerald-600" />
                                <h2 className="text-lg font-bold text-slate-900">{t('eu261.title')}</h2>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div className="rounded-2xl border border-slate-200 p-4 bg-emerald-50">
                                    <div className="flex items-center gap-2 text-emerald-700">
                                        <CheckCircle2 className="w-5 h-5" />
                                        <div className="text-xs uppercase tracking-wider font-bold">{t('eu261.protectionLabel')}</div>
                                    </div>
                                    <div className="text-lg font-black text-slate-900 mt-2">{regimeLabel}</div>
                                </div>
                                <div className="rounded-2xl border border-slate-200 p-4">
                                    <div className="text-xs uppercase tracking-wider font-bold text-slate-500 mb-1">{t('eu261.compensation')}</div>
                                    <div className={`font-black text-slate-900 ${compensationAmount ? 'text-3xl leading-tight' : 'text-lg'}`}>
                                        {compensationRange}
                                    </div>
                                </div>
                                <div className="rounded-2xl border border-slate-200 p-4">
                                    <div className="text-xs uppercase tracking-wider font-bold text-slate-500 mb-2">{t('eu261.eligibility')}</div>
                                    <span className={`inline-flex items-center rounded-full border px-3 py-1 text-sm font-bold ${eu261BadgeClasses}`}>
                                        {t(`eu261.status.${eu261State}`)}
                                    </span>
                                    <div className="text-xs text-slate-500 mt-2">{t('eu261.dataQuality')} {t(`eu261.quality.${['HIGH', 'LOW'].includes(snapshot?.dataQuality ?? '') ? snapshot!.dataQuality : 'UNKNOWN'}`)}</div>
                                </div>
                            </div>
                            <p className="text-sm text-slate-700">{eu261Explanation}</p>
                        </div>
                        )}

                        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-3">
                            <h2 className="text-lg font-bold text-slate-900">{tv('howItWorks.title')}</h2>
                            <p className="text-sm text-slate-700">{tv('howItWorks.intro')}</p>
                            <ul className="space-y-1 text-sm text-slate-800">
                                {planKeys.map((key) => (
                                    <li key={key} className="flex items-center gap-2">
                                        <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                                        {tv(`checkKind.${key}`)}
                                    </li>
                                ))}
                            </ul>
                            <p className="text-xs text-slate-500">{tv('howItWorks.extra')}</p>
                        </div>

                        {shouldShowClaimSection && (
                            <div className="bg-white rounded-3xl border border-emerald-200 shadow-sm p-6 space-y-4">
                                <div className="flex items-center gap-2">
                                    <ShieldCheck className="w-5 h-5 text-emerald-600" />
                                    <h2 className="text-lg font-bold text-slate-900">{t('claim.title')}</h2>
                                </div>
                                <p className="text-sm text-slate-700">
                                    {hasDisruptionDetected || isLikelyEligible
                                        ? t('claim.readyText')
                                        : t('claim.notReadyText')}
                                </p>

                                <a
                                    href={claimUrl.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
                                >
                                    {claimUrl.isKnown
                                        ? t('claim.openPortal', { airline: airlineNameForClaim })
                                        : t('claim.searchPortal', { airline: airlineNameForClaim })}
                                </a>

                                <div className="flex flex-wrap items-center gap-3">
                                    <button
                                        type="button"
                                        onClick={copyClaimLetter}
                                        disabled={claimCopyState === 'copying'}
                                        className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                        {claimCopyState === 'copying' ? t('claim.copying') : t('claim.copyLetter')}
                                    </button>
                                    <span className="text-xs text-slate-500">
                                        {claimCopyState === 'copied'
                                            ? t('claim.copied')
                                            : claimCopyState === 'failed'
                                                ? t('claim.failed')
                                                : ''}
                                    </span>
                                </div>

                                <p className="text-xs text-slate-500">
                                    {t('claim.pasteHint')}
                                </p>
                                <LegalDisclaimer />
                            </div>
                        )}

                        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-4">
                            <div className="flex items-center gap-2">
                                <AlertTriangle className="w-5 h-5 text-amber-600" />
                                <h2 className="text-lg font-bold text-slate-900">{t('changes.title')}</h2>
                            </div>
                            <div className="space-y-3">
                                {recentChanges.length > 0 ? (
                                    <div className="space-y-0">
                                        {recentChanges.map((item) => (
                                            <div key={item.id} className="relative pl-8 pb-5 last:pb-0">
                                                <span className="absolute left-0 top-0 flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                                                    {item.severity === 'CRITICAL' || item.severity === 'HIGH' ? (
                                                        <AlertTriangle className="w-3.5 h-3.5" />
                                                    ) : (
                                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                                    )}
                                                </span>
                                                <span className="absolute left-2 top-6 h-[calc(100%-18px)] w-px bg-slate-200 last:hidden" />
                                                <div className="rounded-2xl border border-slate-200 p-4 bg-slate-50">
                                                    <div className="text-xs uppercase tracking-wider font-bold text-slate-500">{item.type}</div>
                                                    <div className="text-xs text-slate-500 mt-1">{item.when}</div>
                                                    <p className="text-sm text-slate-800 mt-2">{item.text}</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="rounded-2xl border border-slate-200 p-6 text-sm text-slate-500 bg-slate-50 flex items-center gap-3">
                                        <Clock className="w-5 h-5 text-slate-400" />
                                        <span>{t('changes.empty')}</span>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="rounded-3xl border border-red-200 bg-white p-6">
                            <button
                                type="button"
                                onClick={() => {
                                    setDeleteTripError(null);
                                    setDeleteTripSuccess(null);
                                    setIsDeleteModalOpen(true);
                                }}
                                disabled={isDeletingTrip}
                                className="inline-flex items-center text-sm font-semibold text-red-600 hover:text-red-700 underline underline-offset-4 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {t('stopMonitoring.button')}
                            </button>
                            <p className="mt-2 text-xs text-slate-500">{t('stopMonitoring.desc')}</p>
                        </div>
                    </div>

                    <div className="space-y-6">
                        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-4">
                            <div className="flex items-center gap-2">
                                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                                <h2 className="text-lg font-bold text-slate-900">{t('activity.title')}</h2>
                            </div>
                            <ul className="space-y-3 text-sm text-slate-700">
                                <li className="flex items-start gap-2">
                                    <Clock className="w-4 h-4 mt-0.5 text-slate-400" />
                                    <span>{tv('check.last')}: {lastSuccess ? checkTime(lastSuccess) : tv('check.none')}</span>
                                </li>
                                {!ended && (
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 className="w-4 h-4 mt-0.5 text-slate-400" />
                                    <span>{tv('watching.title')}: {watching.join(', ')}</span>
                                </li>
                                )}
                                <li>
                                    <Link href="/dashboard/settings" className="font-semibold text-sky-700 underline">{tv('settingsNotifications.link')}</Link>
                                </li>
                                <li>
                                    <Link href="/dashboard/guardian/history" className="font-semibold text-sky-700 underline">{tv('history.link')}</Link>
                                </li>
                                <li className="flex items-start gap-2">
                                    <Bell className="w-4 h-4 mt-0.5 text-slate-400" />
                                    <span>{alertsTriggered > 0 ? t('activity.eventsDetected', { count: alertsTriggered, unread: unreadAlerts }) : t('activity.noEvents')}</span>
                                </li>
                            </ul>
                        </div>

                        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-4">
                            <div className="flex items-center gap-2">
                                <Bell className="w-5 h-5 text-sky-600" />
                                <h2 className="text-lg font-bold text-slate-900">{t('notifications.title')}</h2>
                            </div>
                            <div className="space-y-3">
                                {channelState.length > 0 ? channelState.map((channel) => (
                                    <div key={channel.channel} className="rounded-2xl border border-slate-200 p-4 bg-slate-50">
                                        <div className="text-xs uppercase tracking-wider font-bold text-slate-500">{channel.channel}</div>
                                        <div className="text-sm text-slate-800 mt-1">{t('notifications.state')} {channelLabel(channel.status)}</div>
                                        <div className="text-xs text-slate-500 mt-1">{t('notifications.lastSent')} {dt(channel.lastSent)}</div>
                                        {channel.attempt !== undefined && channel.maxAttempts !== undefined && (
                                            <div className="text-xs text-slate-500 mt-1">{t('notifications.attempts')} {channel.attempt}/{channel.maxAttempts}</div>
                                        )}
                                    </div>
                                )) : (
                                    <div className="rounded-2xl border border-slate-200 p-4 text-sm text-slate-500">{tv('notifications.none')}</div>
                                )}
                            </div>
                            {(latestNotification || latestLifecycleAlert) && (
                                <>
                                    {latestNotification && (
                                        <div className="text-sm text-slate-600">
                                            {t('notifications.lastNotificationSent')} {dt(latestNotification.sentAt)}
                                        </div>
                                    )}
                                    <div className="rounded-2xl border border-slate-200 p-4 bg-slate-50">
                                        <div className="text-xs uppercase tracking-wider font-bold text-slate-500">{t('notifications.detailTitle')}</div>
                                        {latestNotification && (
                                            <div className="text-sm text-slate-800 mt-1">{t('notifications.type')} {eventTypeName(latestNotificationType, lang)}</div>
                                        )}
                                        <div className="text-sm text-slate-800 mt-1">
                                            {t('notifications.summary')} {latestAlertSummary}
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>

                        <div className="bg-slate-900 rounded-3xl p-6 text-white">
                            <div className="text-xs uppercase tracking-wider font-bold text-sky-300 mb-2">{t('nextStep.title')}</div>
                            <p className="text-sm text-slate-200 leading-relaxed">
                                {nextCheck ? t('nextStep.text', { time: checkTime(nextCheck.runAt) }) : ended ? tv('action.ended') : tv('check.notScheduled')}
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            <div className="mt-6">
                <TripAuditLog
                    events={trip.alertEvents.map((event) => ({
                        id: event.id,
                        eventType: event.eventType,
                        severity: event.severity,
                        ...eventText(event, lang, flightIdentity),
                        message: eventText(event, lang, flightIdentity).message || eventTypeName(event.eventType, lang),
                        when: dt(event.detectedAt),
                        group: [tv(`history.${historyGroup(event.eventType)}`), event.deliveries.some((d) => /sent|delivered/i.test(d.status)) ? tv('history.EMAIL_SENT') : null].filter(Boolean).join(' · '),
                    }))}
                />
            </div>

            {isDeleteModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 px-4">
                    <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
                        <h3 className="text-lg font-bold text-slate-900">{t('modal.title')}</h3>
                        <p className="mt-2 text-sm text-slate-600">
                            {t('modal.desc', { route: trip.routeLabel })}
                        </p>

                        <div className="mt-5 flex items-center justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => {
                                    if (isDeletingTrip) return;
                                    setDeleteTripError(null);
                                    setDeleteTripSuccess(null);
                                    setIsDeleteModalOpen(false);
                                }}
                                disabled={isDeletingTrip}
                                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {t('modal.cancel')}
                            </button>
                            <button
                                type="button"
                                onClick={deleteTrip}
                                disabled={isDeletingTrip}
                                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {isDeletingTrip ? t('modal.stopping') : t('modal.stop')}
                            </button>
                        </div>

                        {deleteTripError && (
                            <p className="mt-3 text-sm font-medium text-red-600">{deleteTripError}</p>
                        )}

                        {deleteTripSuccess && (
                            <p className="mt-3 text-sm font-medium text-emerald-600">{deleteTripSuccess}</p>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
