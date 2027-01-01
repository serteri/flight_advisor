'use client';

import { useSyncExternalStore, type ReactNode } from 'react';
import { Link } from '@/i18n/routing';
import { translator, type ToolDict } from '@/lib/i18n/toolText/translate';
import { buildPlaybook, type CareStatus, type DisruptionType, type Jurisdiction, type TicketType } from '@/lib/rescue/engine';
import { FORM_KEY, parseForm, readStored, subscribeStored, writeStored, type RescueForm } from '@/lib/rescue/storage';
import { LINKS_CHECKED } from '@/lib/sources';
import { CopyScriptButton } from './CopyScriptButton';
import { EvidenceChecklist } from './EvidenceChecklist';

const DISRUPTIONS: Array<[DisruptionType, string]> = [
    ['DELAY_2H', 'Delayed about 2 hours'],
    ['DELAY_3H_PLUS', 'Delayed 3 hours or more'],
    ['OVERNIGHT_DELAY', 'Delayed overnight'],
    ['CANCELLED', 'Cancelled'],
    ['MISSED_CONNECTION', 'Missed connection'],
    ['DENIED_BOARDING', 'Denied boarding'],
];
const PLACES: Array<[Jurisdiction, string]> = [
    ['EU_UK', 'EU / UK rules (EU261, UK261)'],
    ['TURKEY', 'Turkey (SHY-Passenger)'],
    ['US', 'United States (US DOT)'],
    ['OTHER', 'Somewhere else / not sure'],
];
const TICKETS: Array<[TicketType, string]> = [
    ['SINGLE_TICKET', 'One booking'],
    ['SELF_TRANSFER', 'Separate tickets (self-transfer)'],
];

const STATUS: Record<CareStatus, { label: string; className: string }> = {
    REQUIRED: { label: 'Airline must provide', className: 'bg-emerald-700 text-white' },
    CONDITIONAL: { label: 'Depends — ask', className: 'bg-amber-300 text-slate-900' },
    NOT_GUARANTEED: { label: 'Not guaranteed', className: 'bg-slate-700 text-white' },
};

const FIELD = 'mt-1 w-full rounded-xl border-2 border-slate-300 bg-white px-3 py-3 text-base text-slate-900 focus:border-slate-900 focus:outline-none';

function localDate(): string {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function Card({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="rounded-2xl border border-slate-300 bg-white p-4 sm:p-5">
            <h2 className="mb-3 text-xl font-extrabold text-slate-900">{title}</h2>
            {children}
        </section>
    );
}

function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<[T, string]>; onChange: (value: T) => void }) {
    return (
        <label className="block text-sm font-bold text-slate-800">{label}
            <select value={value} onChange={(e) => onChange(e.target.value as T)} className={FIELD}>
                {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
            </select>
        </label>
    );
}

export function RescueAssistant({ dict }: { dict?: ToolDict }) {
    const tx = translator(dict);
    const labelled = <T extends string>(options: Array<[T, string]>): Array<[T, string]> => options.map(([key, text]) => [key, tx(text)]);
    const raw = useSyncExternalStore(subscribeStored, () => readStored(FORM_KEY), () => null);
    // Empty on the server; the traveller's own date once in the browser.
    const today = useSyncExternalStore(subscribeStored, localDate, () => '');
    const form = parseForm(raw);
    const set = <K extends keyof RescueForm>(key: K, value: RescueForm[K]) => writeStored(FORM_KEY, { ...form, [key]: value });
    // Pure and instant: recomputed on every change, no requests.
    const playbook = buildPlaybook({ ...form, today }, tx);
    // Counter staff abroad usually work in English, so keep that wording at hand.
    const englishScript = dict ? buildPlaybook({ ...form, today }).script : null;

    const airport = (key: 'originAirport' | 'destinationAirport', label: string, placeholder: string) => (
        <label className="block text-sm font-bold text-slate-800">{label}
            <input
                value={form[key]}
                onChange={(e) => set(key, e.target.value.replace(/[^A-Za-z]/g, '').toUpperCase())}
                maxLength={3} placeholder={placeholder} autoComplete="off" autoCapitalize="characters"
                className={`${FIELD} uppercase`}
            />
        </label>
    );

    return (
        <div className="space-y-5">
            <form onSubmit={(e) => e.preventDefault()} className="space-y-3 rounded-2xl border border-slate-300 bg-white p-4 sm:p-5">
                <Select label={tx('What happened?')} value={form.disruptionType} options={labelled(DISRUPTIONS)} onChange={(v) => set('disruptionType', v)} />
                <Select label={tx('Which rules apply?')} value={form.jurisdiction} options={labelled(PLACES)} onChange={(v) => set('jurisdiction', v)} />
                <Select label={tx('How is it booked?')} value={form.ticketType} options={labelled(TICKETS)} onChange={(v) => set('ticketType', v)} />
                <div className="grid grid-cols-2 gap-3">
                    {airport('originAirport', tx('Where you are (code)'), 'LHR')}
                    {airport('destinationAirport', tx('Going to (code)'), 'IST')}
                </div>
            </form>

            <Card title={tx('Right to care, right now')}>
                <p className="text-sm font-bold text-slate-600">{playbook.rights.regime}</p>
                <p className="mt-2 text-base text-slate-900">{playbook.rights.summary}</p>
                <ul className="mt-3 space-y-3">
                    {playbook.rights.items.map((item) => (
                        <li key={item.label} className="rounded-xl border border-slate-200 p-3">
                            <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS[item.status].className}`}>{tx(STATUS[item.status].label)}</span>
                            <p className="mt-1.5 font-bold text-slate-900">{item.label}</p>
                            <p className="text-sm text-slate-700">{item.detail}</p>
                        </li>
                    ))}
                </ul>
                <p className="mt-3 text-sm text-slate-600">{playbook.rights.scope}</p>
                <div className="mt-3 border-t border-slate-200 pt-3 text-sm">
                    <p className="font-bold text-slate-900">{tx('Official sources')}</p>
                    <ul className="mt-1 space-y-1">
                        {playbook.rights.sources.map((source) => (
                            <li key={source.href}>
                                <a href={source.href} target="_blank" rel="noopener noreferrer" className="inline-block py-1 font-semibold text-sky-800 underline underline-offset-4">{source.label} ↗</a>
                            </li>
                        ))}
                    </ul>
                    <p className="text-xs text-slate-500">{tx('Links checked {date}.', { date: LINKS_CHECKED })}</p>
                </div>
            </Card>

            <section className="rounded-2xl border-2 border-red-700 bg-red-50 p-4 sm:p-5">
                <h2 className="mb-3 text-xl font-extrabold text-red-900">{tx('Do not do this')}</h2>
                <ul className="list-disc space-y-2 pl-5 text-base text-red-950">
                    {playbook.traps.map((trap) => <li key={trap}>{trap}</li>)}
                </ul>
            </section>

            <Card title={tx('Say this at the counter or on the phone')}>
                <p className="mb-4 select-all whitespace-pre-line rounded-xl bg-slate-100 p-4 text-lg leading-relaxed text-slate-900">{playbook.script}</p>
                <CopyScriptButton text={playbook.script} dict={dict} />
                {englishScript && (
                    <details className="mt-4">
                        <summary className="cursor-pointer text-sm font-bold text-slate-900">{tx('The same in English')}</summary>
                        <p lang="en" className="my-3 select-all whitespace-pre-line rounded-xl bg-slate-100 p-4 text-base text-slate-900">{englishScript}</p>
                        <CopyScriptButton text={englishScript} dict={dict} />
                    </details>
                )}
            </Card>

            <Card title={tx('Collect this evidence')}>
                <EvidenceChecklist items={playbook.checklist} dict={dict} />
            </Card>

            <Card title={tx('Find a way out')}>
                <ul className="grid gap-2 sm:grid-cols-2">
                    {playbook.links.map((link) => (
                        <li key={link.id}>
                            <a href={link.href} target="_blank" rel="noopener noreferrer" className="block h-full rounded-xl border-2 border-slate-300 p-3 font-bold text-slate-900 hover:border-slate-900">
                                {link.label} ↗
                            </a>
                        </li>
                    ))}
                </ul>
                <p className="mt-3 text-sm text-slate-600">{tx('These open Google searches. Check dates, times and prices there before you book.')}</p>
            </Card>

            <p className="rounded-xl border border-slate-300 bg-slate-100 p-4 text-sm text-slate-700">
                <strong>{tx('Not legal advice.')}</strong> {tx('This is general guidance. Your rights depend on your route, airline, distance, cause of the disruption and current law. Check the official rules or ask a qualified adviser before relying on it.')}
            </p>

            {playbook.ctas.length > 0 && (
                <ul className="space-y-2 border-t border-slate-200 pt-4 text-sm text-slate-600">
                    {playbook.ctas.map((cta) => (
                        <li key={cta.href}>
                            <Link href={cta.href} className="font-semibold text-sky-800 underline underline-offset-4">{cta.label}</Link>
                            <span className="block">{cta.note}</span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
