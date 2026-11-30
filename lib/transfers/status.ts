// lib/transfers/status.ts
//
// Pure arrival rules for the transfers module (no I/O).

import { bestArrivalEstimateUtc, type NormalizedFlight } from '@/lib/flightData/aerodatabox';

export type OpsStatus = 'ON_TIME' | 'DELAYED' | 'EARLY' | 'CANCELLED' | 'DIVERTED' | 'LANDED';

// A shift of this many minutes (either way) is worth telling a driver about.
export const SHIFT_THRESHOLD_MINUTES = 15;

/** Signed minutes between estimate and schedule (negative: early). */
export function signedDelayMinutes(scheduled: Date | null, estimated: Date | null): number | null {
    if (!scheduled || !estimated) return null;
    return Math.round((estimated.getTime() - scheduled.getTime()) / 60_000);
}

export function deriveArrival(flight: NormalizedFlight): {
    scheduledArrival: Date | null;
    estimatedArrival: Date | null;
    delayMinutes: number | null;
    status: OpsStatus | null;
} {
    const scheduledArrival = flight.scheduledArrivalUtc ? new Date(flight.scheduledArrivalUtc) : null;
    // bestArrivalEstimateUtc falls back to the schedule; that is not an estimate.
    const hasEstimate = Boolean(flight.revisedArrivalUtc || flight.predictedArrivalUtc || flight.runwayArrivalUtc);
    // Once landed the reported arrival beats an earlier prediction.
    const actual = flight.status === 'landed' ? flight.revisedArrivalUtc || flight.runwayArrivalUtc : null;
    const best = actual || (hasEstimate ? bestArrivalEstimateUtc(flight) : null);
    const cancelled = flight.status === 'cancelled';
    const estimatedArrival = best && !cancelled ? new Date(best) : null;
    const delayMinutes = signedDelayMinutes(scheduledArrival, estimatedArrival);

    let status: OpsStatus | null;
    if (cancelled) status = 'CANCELLED';
    else if (flight.status === 'diverted') status = 'DIVERTED';
    else if (flight.status === 'landed') status = 'LANDED';
    else if (delayMinutes !== null && delayMinutes >= SHIFT_THRESHOLD_MINUTES) status = 'DELAYED';
    else if (delayMinutes !== null && delayMinutes <= -SHIFT_THRESHOLD_MINUTES) status = 'EARLY';
    // Never claim "on time" when the provider told us nothing.
    else if (flight.status === 'unknown' && delayMinutes === null) status = null;
    else status = 'ON_TIME';

    return { scheduledArrival, estimatedArrival, delayMinutes, status };
}
