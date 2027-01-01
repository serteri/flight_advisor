'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';

// Account deletion for people who sign in by email link; they never reach the
// dashboard settings page.
export function DeleteEmailLinkAccount() {
    const t = useTranslations('MyTrips.deleteAccount');
    const locale = useLocale();
    const [step, setStep] = useState<'idle' | 'confirm' | 'busy' | 'failed'>('idle');

    const remove = async () => {
        setStep('busy');
        const res = await fetch('/api/user/account?via=email-link', { method: 'DELETE' }).catch(() => null);
        if (!res?.ok) return setStep('failed');
        window.location.assign(locale === 'en' ? '/' : `/${locale}`);
    };

    return (
        <div className="mt-10 border-t border-slate-200 pt-6 text-sm text-slate-600">
            {step === 'idle' ? (
                <button type="button" onClick={() => setStep('confirm')} className="min-h-11 font-semibold text-red-600 underline">
                    {t('start')}
                </button>
            ) : (
                <div className="space-y-3">
                    <p>{t('warning')}</p>
                    {step === 'failed' && <p role="alert" className="text-red-600">{t('failed')}</p>}
                    <div className="flex flex-wrap gap-3">
                        <button type="button" onClick={remove} disabled={step === 'busy'} className="min-h-11 rounded-full bg-red-600 px-5 font-semibold text-white disabled:opacity-60">
                            {t('confirm')}
                        </button>
                        <button type="button" onClick={() => setStep('idle')} disabled={step === 'busy'} className="min-h-11 rounded-full border border-slate-200 px-5 font-semibold">
                            {t('cancel')}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
