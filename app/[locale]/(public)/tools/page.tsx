import type { Metadata } from 'next';
import { Armchair, LifeBuoy, Route } from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/routing';
import { localizedMetadata } from '@/lib/seo/pageMetadata';

const TOOLS = [
    { key: 'connections', href: '/connections', icon: Route },
    { key: 'rescue', href: '/rescue', icon: LifeBuoy },
    { key: 'seats', href: '/seats', icon: Armchair },
] as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
    const { locale } = await params;
    const t = await getTranslations({ locale, namespace: 'Closed' });
    return localizedMetadata(locale, '/tools', t('toolsTitle'), t('toolsIntro'));
}

export default async function ToolsPage({ params }: { params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    setRequestLocale(locale);
    const t = await getTranslations('Closed');
    const tools = await getTranslations('Home.tools');

    return (
        <div className="mx-auto max-w-4xl px-4 py-10">
            <h1 className="text-3xl font-extrabold text-slate-900">{t('toolsTitle')}</h1>
            <p className="mt-2 text-slate-600">{t('toolsIntro')}</p>
            <ul className="mt-6 grid gap-4 sm:grid-cols-3">
                {TOOLS.map(({ key, href, icon: Icon }) => (
                    <li key={key}>
                        <Link href={href} className="flex h-full flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-sky-300 hover:shadow-md">
                            <Icon className="h-6 w-6 text-sky-600" aria-hidden="true" />
                            <span className="font-bold text-slate-900">{tools(`${key}.title`)}</span>
                            <span className="text-sm text-slate-600">{tools(`${key}.desc`)}</span>
                        </Link>
                    </li>
                ))}
            </ul>
        </div>
    );
}
