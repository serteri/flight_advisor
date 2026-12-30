'use client';

import { useTranslations } from 'next-intl';
import { AlertCircle } from 'lucide-react';

export function ErrorNotice({ onRetry }: { onRetry: () => void }) {
    const t = useTranslations('Portal.error');
    return (
        <div role="alert" className="flex items-start gap-4 rounded-2xl border-2 border-red-200 bg-red-50 p-5">
            <AlertCircle className="mt-0.5 h-6 w-6 shrink-0 text-red-600" aria-hidden="true" />
            <div>
                <h2 className="font-bold text-red-900">{t('title')}</h2>
                <p className="text-sm text-red-800">{t('text')}</p>
                <button type="button" onClick={onRetry} className="mt-3 rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800">
                    {t('retry')}
                </button>
            </div>
        </div>
    );
}
