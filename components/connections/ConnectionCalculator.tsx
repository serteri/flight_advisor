'use client';

import { useId, useState } from 'react';
import { Link } from '@/i18n/routing';
import { useMonitoringOpen } from '@/components/MonitoringOpen';
import { AIRPORTS } from '@/lib/connections/airports';
import { translator, type ToolDict, type Translate } from '@/lib/i18n/toolText/translate';
import {
    assessConnection, isValidAirportCode, MAX_LAYOVER_MINUTES,
    type ConnectionInput, type ConnectionResult, type RiskLevel, type StepKey,
} from '@/lib/connections/engine';

const RISK: Record<RiskLevel, { label: string; className: string }> = {
    LOW: { label: 'Low risk · Comfortable', className: 'border-emerald-300 bg-emerald-100 text-emerald-800' },
    MODERATE: { label: 'Moderate risk · Tight', className: 'border-amber-300 bg-amber-100 text-amber-900' },
    HIGH: { label: 'High risk · Risky', className: 'border-orange-300 bg-orange-100 text-orange-900' },
    CRITICAL: { label: 'Critical · Likely impossible', className: 'border-red-300 bg-red-100 text-red-800' },
};

const STEP_COLOR: Record<StepKey, string> = {
    DEPLANE: 'bg-sky-400', TRANSIT: 'bg-blue-500', TERMINAL_CHANGE: 'bg-indigo-500', CONTROLS: 'bg-violet-500',
    BAG_RECLAIM: 'bg-fuchsia-500', BAG_DROP: 'bg-pink-500', CHECK_IN: 'bg-rose-400', GATE: 'bg-slate-500',
};

const FIELD = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-sky-500 focus:outline-none';

function TimeBar({ result, tx }: { result: ConnectionResult; tx: Translate }) {
    const scale = Math.max(result.requiredMinutes, result.layoverMinutes);
    const width = (minutes: number) => `${(minutes / scale) * 100}%`;
    return (
        <div aria-label={tx('You need {need} minutes and have {have} minutes', { need: result.requiredMinutes, have: result.layoverMinutes })} role="img">
            <p className="text-xs font-semibold text-slate-500">{tx('Time needed: {n} min', { n: result.requiredMinutes })}</p>
            <div className="mt-1 flex h-5 overflow-hidden rounded bg-slate-100">
                {result.steps.map((s) => (
                    <div key={s.key} className={STEP_COLOR[s.key]} style={{ width: width(s.minutes) }} title={`${s.label}: ${tx('{n} min', { n: s.minutes })}`} />
                ))}
            </div>
            <p className="mt-3 text-xs font-semibold text-slate-500">{tx('Your layover: {n} min', { n: result.layoverMinutes })}</p>
            <div className="mt-1 h-5 overflow-hidden rounded bg-slate-100">
                <div className={`h-full ${result.bufferMinutes < 0 ? 'bg-red-500' : 'bg-emerald-500'}`} style={{ width: width(result.layoverMinutes) }} />
            </div>
        </div>
    );
}

export function ConnectionCalculator({ initialAirport = 'IST', dict }: { initialAirport?: string; dict?: ToolDict }) {
    const tx = translator(dict);
    const monitoringOpen = useMonitoringOpen();
    const listId = useId();
    const [airport, setAirport] = useState(initialAirport);
    const [layover, setLayover] = useState('90');
    const [options, setOptions] = useState<Omit<ConnectionInput, 'airportCode' | 'layoverMinutes'>>({
        transferType: 'INT_TO_INT', ticketType: 'SINGLE_TICKET', terminalChange: 'UNKNOWN', hasCheckedBag: true,
    });
    const set = <K extends keyof typeof options>(key: K, value: (typeof options)[K]) =>
        setOptions((current) => ({ ...current, [key]: value }));

    const minutes = Number(layover);
    const valid = isValidAirportCode(airport) && Number.isInteger(minutes) && minutes > 0 && minutes <= MAX_LAYOVER_MINUTES;
    // Pure and instant: recomputed on every change, no requests.
    const result = valid ? assessConnection({ airportCode: airport, layoverMinutes: minutes, ...options }, tx) : null;

    return (
        <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
            <form onSubmit={(e) => e.preventDefault()} className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-5 text-sm font-medium text-slate-700 shadow-sm">
                <label className="block">{tx('Connection airport (3-letter code)')}
                    <input value={airport} onChange={(e) => setAirport(e.target.value.toUpperCase())} maxLength={3} list={listId} autoComplete="off" className={`${FIELD} uppercase`} />
                    <datalist id={listId}>
                        {AIRPORTS.map((a) => <option key={a.iata} value={a.iata}>{tx(a.name)}</option>)}
                    </datalist>
                </label>
                <label className="block">{tx('Layover (minutes, arrival to departure)')}
                    <input type="number" inputMode="numeric" min={1} max={MAX_LAYOVER_MINUTES} step={1} value={layover} onChange={(e) => setLayover(e.target.value)} className={FIELD} />
                </label>
                <label className="block">{tx('Connection type')}
                    <select value={options.transferType} onChange={(e) => set('transferType', e.target.value as ConnectionInput['transferType'])} className={FIELD}>
                        <option value="DOM_TO_DOM">{tx('Domestic → Domestic')}</option>
                        <option value="DOM_TO_INT">{tx('Domestic → International')}</option>
                        <option value="INT_TO_DOM">{tx('International → Domestic')}</option>
                        <option value="INT_TO_INT">{tx('International → International')}</option>
                    </select>
                </label>
                <label className="block">{tx('Tickets')}
                    <select value={options.ticketType} onChange={(e) => set('ticketType', e.target.value as ConnectionInput['ticketType'])} className={FIELD}>
                        <option value="SINGLE_TICKET">{tx('One ticket (protected connection)')}</option>
                        <option value="SELF_TRANSFER">{tx('Separate tickets (self-transfer)')}</option>
                    </select>
                </label>
                <label className="block">{tx('Terminals')}
                    <select value={options.terminalChange} onChange={(e) => set('terminalChange', e.target.value as ConnectionInput['terminalChange'])} className={FIELD}>
                        <option value="UNKNOWN">{tx('I don’t know')}</option>
                        <option value="SAME">{tx('Same terminal')}</option>
                        <option value="DIFFERENT">{tx('Different terminals')}</option>
                    </select>
                </label>
                <label className="flex items-center gap-2">
                    <input type="checkbox" checked={options.hasCheckedBag} onChange={(e) => set('hasCheckedBag', e.target.checked)} className="h-4 w-4" />
                    {tx('I have checked baggage')}
                </label>
            </form>

            <div aria-live="polite">
                {!result ? (
                    <p className="rounded-2xl border border-dashed border-slate-300 p-6 text-slate-500">
                        {tx('Enter a 3-letter airport code and a layover from 1 to {max} whole minutes.', { max: MAX_LAYOVER_MINUTES })}
                    </p>
                ) : (
                    <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <p className="text-sm text-slate-500">{result.airport.name}</p>
                                <p className="text-2xl font-bold text-slate-900">
                                    {result.bufferMinutes >= 0 ? tx('{n} min to spare', { n: result.bufferMinutes }) : tx('{n} min short', { n: -result.bufferMinutes })}
                                </p>
                            </div>
                            <span className={`rounded-full border px-4 py-1.5 text-sm font-bold ${RISK[result.riskLevel].className}`}>
                                {tx(RISK[result.riskLevel].label)}
                            </span>
                        </div>
                        {result.warnings.map((w) => (
                            <p key={w} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{w}</p>
                        ))}
                        <TimeBar result={result} tx={tx} />
                        <table className="w-full text-sm">
                            <caption className="sr-only">{tx('Time breakdown')}</caption>
                            <tbody>
                                {result.steps.map((s) => (
                                    <tr key={s.key} className="border-b border-slate-100">
                                        <th scope="row" className="py-2 text-left font-normal text-slate-700">
                                            <span className={`mr-2 inline-block h-3 w-3 rounded-sm ${STEP_COLOR[s.key]}`} />{s.label}
                                        </th>
                                        <td className="py-2 text-right tabular-nums">{tx('{n} min', { n: s.minutes })}</td>
                                    </tr>
                                ))}
                                <tr className="font-bold">
                                    <th scope="row" className="py-2 text-left">{tx('Total needed')}</th>
                                    <td className="py-2 text-right tabular-nums">{tx('{n} min', { n: result.requiredMinutes })}</td>
                                </tr>
                            </tbody>
                        </table>
                        <div>
                            <h3 className="font-bold text-slate-900">{tx('Your checklist')}</h3>
                            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-700">
                                {result.checklist.map((item) => <li key={item}>{item}</li>)}
                            </ul>
                        </div>
                        <p className="text-xs text-slate-500">
                            {tx('A planning estimate, not an official minimum connection time and not a prediction of delays. Confirm with your airline.')}
                        </p>
                        {monitoringOpen && (
                        <p className="border-t border-slate-100 pt-3 text-sm text-slate-600">
                            {tx('Flying soon?')} <Link href="/" className="font-semibold text-sky-700 underline underline-offset-4">{tx('Track your flight with FlightAgent')}</Link> {tx('to get delay alerts on the day of travel.')}
                        </p>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
