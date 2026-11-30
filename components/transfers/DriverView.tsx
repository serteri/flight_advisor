import { StatusBadge } from '@/components/transfers/StatusBadge';
import { delayLabel, formatDay, formatTime } from '@/lib/transfers/display';
import type { SharedFlight } from '@/lib/transfers/store';

function Tile({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
            <p className="mt-1 text-3xl font-bold">{value}</p>
        </div>
    );
}

export function DriverView({ flight }: { flight: SharedFlight }) {
    const zone = flight.destinationTimeZone;
    const arrival = flight.estimatedArrival ?? flight.scheduledArrival;
    const arrivalLabel = flight.status === 'CANCELLED' ? 'Was due'
        : flight.status === 'LANDED' && flight.estimatedArrival ? 'Landed'
            : flight.estimatedArrival ? 'Updated arrival' : 'Scheduled arrival';

    return (
        <main className="mx-auto min-h-screen max-w-md bg-slate-50 px-4 py-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
                <p className="text-lg font-bold">
                    {flight.flightNumber}
                    {flight.destination && <span className="font-medium text-slate-500"> · to {flight.destination}</span>}
                </p>
                <StatusBadge status={flight.status} className="text-sm px-3 py-1" />
            </div>

            <section className="rounded-2xl bg-slate-900 p-6 text-white">
                <p className="text-sm text-slate-300">{arrivalLabel} · {formatDay(arrival, zone)}</p>
                <p className={`mt-1 text-6xl font-bold tabular-nums ${flight.status === 'CANCELLED' ? 'line-through text-slate-400' : ''}`}>
                    {formatTime(arrival, zone)}
                </p>
                {flight.status !== 'CANCELLED' && <p className="mt-2 text-lg font-semibold">{delayLabel(flight.delayMinutes)}</p>}
                <p className="mt-1 text-sm text-slate-400">Scheduled {formatTime(flight.scheduledArrival, zone)} (airport local time)</p>
            </section>

            <div className="grid grid-cols-2 gap-3">
                <Tile label="Terminal" value={flight.terminal ?? '—'} />
                <Tile label="Gate" value={flight.gate ?? '—'} />
            </div>

            <section className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Guest</p>
                <p className="mt-1 text-2xl font-bold break-words">{flight.guestName}</p>
                {flight.pickupNote && <p className="mt-3 whitespace-pre-line break-words text-slate-700">{flight.pickupNote}</p>}
            </section>

            {flight.lastCheckedAt && (
                <p className="text-center text-xs text-slate-500">
                    Flight data checked {formatDay(flight.lastCheckedAt, zone)} at {formatTime(flight.lastCheckedAt, zone)}.
                    It may have changed since.
                </p>
            )}
        </main>
    );
}
