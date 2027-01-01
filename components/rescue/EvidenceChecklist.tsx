'use client';

import { useSyncExternalStore } from 'react';
import { translator, type ToolDict } from '@/lib/i18n/toolText/translate';
import type { ChecklistItem } from '@/lib/rescue/engine';
import { CHECKLIST_KEY, parseChecked, readStored, subscribeStored, writeStored } from '@/lib/rescue/storage';

// Ticks are shared across playbooks: it is the same evidence for the same
// incident, so changing a selection must not wipe them.
export function EvidenceChecklist({ items, dict }: { items: ChecklistItem[]; dict?: ToolDict }) {
    const tx = translator(dict);
    const raw = useSyncExternalStore(subscribeStored, () => readStored(CHECKLIST_KEY), () => null);
    const checked = parseChecked(raw);
    const count = items.filter((item) => checked.includes(item.id)).length;

    return (
        <div>
            <p className="text-sm font-semibold text-slate-600">{tx('{count} of {total} collected · saved on this device', { count, total: items.length })}</p>
            <ul className="mt-3 space-y-2">
                {items.map((item) => {
                    const isChecked = checked.includes(item.id);
                    return (
                        <li key={item.id}>
                            <label className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3 ${isChecked ? 'border-emerald-600 bg-emerald-50' : 'border-slate-300 bg-white'}`}>
                                <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => writeStored(CHECKLIST_KEY, isChecked ? checked.filter((id) => id !== item.id) : [...checked, item.id])}
                                    className="mt-0.5 h-6 w-6 shrink-0 accent-emerald-700"
                                />
                                <span className="text-base text-slate-900">{item.label}</span>
                            </label>
                        </li>
                    );
                })}
            </ul>
            <button
                type="button"
                onClick={() => writeStored(CHECKLIST_KEY, [])}
                disabled={checked.length === 0}
                className="mt-3 text-sm font-semibold text-slate-700 underline underline-offset-4 disabled:text-slate-400 disabled:no-underline"
            >
                {tx('Reset checklist')}
            </button>
        </div>
    );
}
