import { Link } from '@/i18n/routing';
import { AIRPORTS } from '@/lib/connections/airports';
import { translator, type ToolDict } from '@/lib/i18n/toolText/translate';

export function HubGrid({ exclude, dict }: { exclude?: string; dict?: ToolDict }) {
    const tx = translator(dict);
    return (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {AIRPORTS.filter((a) => a.iata !== exclude).map((a) => (
                <li key={a.iata}>
                    <Link href={`/connections/${a.iata.toLowerCase()}`} className="block h-full rounded-xl border border-slate-200 bg-white p-4 hover:border-sky-400">
                        <span className="text-lg font-bold text-slate-900">{a.iata}</span>
                        <span className="block text-sm text-slate-700">{tx(a.name)}</span>
                        <span className="block text-xs text-slate-500">{tx(a.city)}, {tx(a.country)}</span>
                    </Link>
                </li>
            ))}
        </ul>
    );
}
