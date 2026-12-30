export const APP_LOCALES = ['en', 'tr', 'de'] as const;
export type AppLocale = (typeof APP_LOCALES)[number];

export const toAppLocale = (value: unknown): AppLocale =>
    (APP_LOCALES as readonly unknown[]).includes(value) ? (value as AppLocale) : 'en';

/** Intl locale for dates and numbers. English is day-first ("15 Oct"). */
export const intlLocaleFor = (locale: unknown): string =>
    ({ en: 'en-GB', tr: 'tr-TR', de: 'de-DE' })[toAppLocale(locale)];

/** Locale from a URL path or Referer ("/tr/..." → "tr"). Null when there is no prefix. */
export function localeFromUrl(url: string | null | undefined): AppLocale | null {
    if (!url) return null;
    const match = /^(?:https?:\/\/[^/]+)?\/(en|tr|de)(?=\/|\?|#|$)/.exec(url);
    return match ? (match[1] as AppLocale) : null;
}
