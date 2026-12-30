import { getTranslations } from 'next-intl/server';

/** A picture of the monitoring view with made-up data, and labelled as such. */
export async function MonitoringDemo() {
    const t = await getTranslations('Home.demo');
    const tv = await getTranslations('GuardianV2');

    return (
        <figure className="rounded-3xl border-2 border-dashed border-slate-300 bg-slate-50 p-4">
            <figcaption className="mb-3 inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-amber-900">
                {t('label')}
            </figcaption>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-base text-slate-900">{t('flight')}</strong>
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800">{tv('monitoring.ACTIVE')}</span>
                </div>
                <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div><dt className="text-xs text-slate-500">{tv('flightStatus.title')}</dt><dd className="font-semibold text-amber-800">{t('status')}</dd></div>
                    <div><dt className="text-xs text-slate-500">{tv('check.last')}</dt><dd className="text-slate-900">{t('last')}</dd></div>
                    <div><dt className="text-xs text-slate-500">{tv('check.next')}</dt><dd className="text-slate-900">{t('next')}</dd></div>
                </dl>
                <div className="mt-4 rounded-xl border border-sky-100 bg-sky-50 p-3">
                    <p className="font-semibold text-slate-900">{t('emailSubject')}</p>
                    <p className="text-slate-600">{t('emailBody')}</p>
                </div>
            </div>
        </figure>
    );
}
