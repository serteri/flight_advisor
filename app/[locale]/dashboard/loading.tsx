import { useTranslations } from 'next-intl';

export default function DashboardLoading() {
    const t = useTranslations('Portal');
    return (
        <div role="status" className="space-y-4">
            <span className="sr-only">{t('loading')}</span>
            {[0, 1, 2].map((row) => <div key={row} className="h-28 animate-pulse rounded-2xl bg-slate-200/70 motion-reduce:animate-none" />)}
        </div>
    );
}
