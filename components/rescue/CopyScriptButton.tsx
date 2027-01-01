'use client';

import { useState } from 'react';
import { translator, type ToolDict } from '@/lib/i18n/toolText/translate';

async function copy(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        // Older or restricted browsers (in-app webviews on airport Wi-Fi portals).
        const area = document.createElement('textarea');
        area.value = text;
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand('copy');
        area.remove();
        return ok;
    }
}

export function CopyScriptButton({ text, dict }: { text: string; dict?: ToolDict }) {
    const tx = translator(dict);
    // Remember what was copied, so a changed script no longer reads as copied.
    const [done, setDone] = useState<{ text: string; ok: boolean } | null>(null);
    const state = done?.text === text ? done : null;

    return (
        <button
            type="button"
            onClick={async () => {
                const ok = await copy(text).catch(() => false);
                setDone({ text, ok });
                setTimeout(() => setDone(null), 2500);
            }}
            className={`w-full rounded-xl px-5 py-3 text-base font-bold text-white sm:w-auto ${state?.ok ? 'bg-emerald-700' : 'bg-slate-900 hover:bg-slate-700'}`}
        >
            <span aria-live="polite">
                {tx(state ? (state.ok ? '✓ Copied' : 'Copy failed — select the text above') : 'Copy Script')}
            </span>
        </button>
    );
}
