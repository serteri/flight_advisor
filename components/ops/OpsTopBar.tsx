// The only chrome of the B2B pages (/transfers and /ops): brand link home and a
// toggle between the two. Deliberately not used on /ops/share/[token].

import { Plane } from 'lucide-react';
import { Link } from '@/i18n/routing';

const TABS = [
    { id: 'transfers', href: '/transfers', label: 'For Transfers' },
    { id: 'ops', href: '/ops', label: 'Arrivals board' },
] as const;

export default function OpsTopBar({ active }: { active: (typeof TABS)[number]['id'] }) {
    return (
        <header className="border-b border-slate-200 bg-white">
            <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-3 sm:px-4">
                <Link href="/" className="flex items-center gap-2 font-bold text-slate-900">
                    <span className="rounded-full bg-gradient-to-br from-sky-500 to-blue-700 p-1.5 text-white">
                        <Plane size={14} fill="currentColor" aria-hidden="true" />
                    </span>
                    <span>Flight<span className="text-sky-600">Agent</span></span>
                </Link>
                <nav aria-label="Transfers" className="flex rounded-lg bg-slate-100 p-1 text-xs font-semibold sm:text-sm">
                    {TABS.map((tab) => (
                        <Link
                            key={tab.id}
                            href={tab.href}
                            aria-current={tab.id === active ? 'page' : undefined}
                            className={`whitespace-nowrap rounded-md px-2 py-1 sm:px-2.5 ${tab.id === active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                        >
                            {tab.label}
                        </Link>
                    ))}
                </nav>
            </div>
        </header>
    );
}
