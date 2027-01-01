import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/routing';

export async function MonitoringClosedNotice() {
    const t = await getTranslations('Home.monitoringClosed');
    return (
        <div className="mx-auto w-full max-w-xl space-y-3 rounded-3xl border border-slate-200 bg-white p-6 text-left shadow-lg md:p-8">
            <h2 className="text-xl font-bold text-slate-900">{t('title')}</h2>
            <p className="text-slate-600">{t('body')}</p>
            <div className="flex flex-wrap gap-3">
                <Link href="/connections" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">{t('tools')}</Link>
                <Link href="/dashboard/guardian" className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800">{t('signIn')}</Link>
            </div>
        </div>
    );
}
