'use client';

import { PRIORITIES } from '@/lib/seats/advisor';
import type { Priority } from '@/lib/seats/types';

export function PriorityPicker({ value, onChange }: { value: Priority | null; onChange: (value: Priority | null) => void }) {
    return (
        <div role="group" aria-label="Seat priority" className="flex flex-wrap gap-2">
            {PRIORITIES.map((p) => (
                <button
                    key={p.id}
                    type="button"
                    aria-pressed={value === p.id}
                    onClick={() => onChange(value === p.id ? null : p.id)}
                    className={`rounded-full border px-4 py-2 text-sm font-semibold ${value === p.id ? 'border-sky-600 bg-sky-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-sky-400'}`}
                >
                    {p.label}
                </button>
            ))}
        </div>
    );
}
