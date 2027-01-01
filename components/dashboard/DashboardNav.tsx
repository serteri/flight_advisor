'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/routing';
import { cn } from '@/lib/utils';

const ACCOUNT = [
    { key: 'overview', href: '/dashboard' },
    { key: 'myTrips', href: '/dashboard/guardian' },
    { key: 'history', href: '/dashboard/guardian/history' },
    { key: 'passport', href: '/dashboard/passport' },
    { key: 'settings', href: '/dashboard/settings' },
] as const;

const TOOLS = [
    { key: 'connections', href: '/connections' },
    { key: 'rescue', href: '/rescue' },
    { key: 'seats', href: '/seats' },
    { key: 'home', href: '/' },
] as const;

export function DashboardNav({ variant }: { variant: 'sidebar' | 'bar' }) {
    const t = useTranslations('Portal.nav');
    const pathname = usePathname();
    // The most specific matching entry is the current one.
    const current = [...ACCOUNT].sort((a, b) => b.href.length - a.href.length)
        .find((item) => pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(`${item.href}/`)))?.href;

    const item = (entry: { key: string; href: string }) => (
        <li key={entry.href}>
            <Link
                href={entry.href}
                aria-current={entry.href === current ? 'page' : undefined}
                className={cn(
                    'block whitespace-nowrap rounded-lg px-4 py-2',
                    variant === 'bar' && 'px-3 text-sm',
                    entry.href === current ? 'bg-blue-50 font-medium text-blue-700' : 'text-slate-600 hover:bg-slate-50',
                )}
            >
                {t(entry.key)}
            </Link>
        </li>
    );

    if (variant === 'bar') {
        return (
            <nav aria-label={t('label')} className="overflow-x-auto border-b bg-white md:hidden">
                <ul className="flex gap-1 px-3 py-2">{[...ACCOUNT, ...TOOLS].map(item)}</ul>
            </nav>
        );
    }
    return (
        <nav aria-label={t('label')}>
            <ul className="space-y-1">{ACCOUNT.map(item)}</ul>
            <ul className="mt-4 space-y-1 border-t pt-4">{TOOLS.map(item)}</ul>
        </nav>
    );
}
