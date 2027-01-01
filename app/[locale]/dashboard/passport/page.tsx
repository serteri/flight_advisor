import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link, redirect } from '@/i18n/routing';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { loadPassport } from '@/lib/passport/load';
import { PassportView } from '@/components/passport/PassportView';

export default async function FlightPassportPage({ params }: { params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    setRequestLocale(locale);
    const session = await auth();
    if (!session?.user?.id) redirect({ href: '/login', locale });
    const { flights, airports } = await loadPassport(session!.user!.id!, prisma);
    const t = await getTranslations('Passport');

    return (
        <div className="mx-auto max-w-7xl">
            {flights.length === 0 ? (
                <section className="rounded-3xl bg-gradient-to-br from-slate-900 to-sky-950 p-8 text-center md:p-14">
                    <p lang="en" className="text-xs font-bold uppercase tracking-[0.3em] text-sky-300">FlightAgent</p>
                    <h1 className="mt-2 text-3xl font-black text-white">{t('title')}</h1>
                    <h2 className="mt-6 text-xl font-bold text-white">{t('empty.title')}</h2>
                    <p className="mx-auto mt-2 max-w-lg text-slate-300">{t('empty.body')}</p>
                    <div className="mt-6 flex flex-wrap justify-center gap-3">
                        <Link href="/dashboard/guardian" className="rounded-lg bg-white px-5 py-2.5 font-semibold text-slate-900">{t('empty.trips')}</Link>
                        <Link href="/connections" className="rounded-lg border border-white/30 px-5 py-2.5 font-semibold text-white">{t('empty.tools')}</Link>
                    </div>
                </section>
            ) : (
                // The AeroDataBox credit is in the site footer.
                <PassportView flights={flights} airports={airports} />
            )}
        </div>
    );
}
