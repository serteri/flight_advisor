'use client';

import { useMonitoringOpen } from '@/components/MonitoringOpen';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';

const TOOLS = { connections: '/connections', rescue: '/rescue', seats: '/seats', track: '/#track' } as const;

export function RelatedTools({ tools }: { tools: Array<keyof typeof TOOLS> }) {
    const t = useTranslations('Portal.related');
    const monitoringOpen = useMonitoringOpen();
    return (
        <nav aria-label={t('title')} className="rounded-2xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-bold text-slate-900">{t('title')}</h2>
            <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
                {tools.filter((tool) => monitoringOpen || tool !== 'track').map((tool) => (
                    <li key={tool}>
                        <Link href={TOOLS[tool]} className="text-sm font-semibold text-sky-700 underline underline-offset-4">{t(tool)}</Link>
                    </li>
                ))}
            </ul>
        </nav>
    );
}
