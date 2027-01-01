import { NO_INDEX } from '@/lib/seo/pageMetadata';
import { CheckCircle2, Mail, Plane } from 'lucide-react';
import { getTranslations, setRequestLocale, getFormatter } from 'next-intl/server';
import { Link } from '@/i18n/routing';
import { prisma } from '@/lib/prisma';
import { notFound } from 'next/navigation';
import { isEmailDeliveryReady } from '@/lib/featureFlags';

// This page is reachable by trip id without a session, so it must not echo
// the subscriber's full address.
function maskEmail(email: string): string {
    const [local, domain] = email.split('@');
    if (!domain) return '***';
    return `${local.slice(0, 1)}***@${domain}`;
}

export const metadata = NO_INDEX;

export default async function TripTrackingConfirmationPage({ params }: { params: Promise<{ id: string; locale: string }> }) {
    const { id, locale } = await params;
    setRequestLocale(locale);
    const t = await getTranslations('HomePage.guardian.heroForm.confirmation');

    const trip = await prisma.monitoredTrip.findUnique({
        where: { id },
        include: { segments: { orderBy: { segmentOrder: 'asc' } } },
    });

    if (!trip) return notFound();

    const segment = trip.segments[0] || null;
    // Waitlist mode: no confirmation email was sent, so don't tell them to check it.
    const waitlist = !isEmailDeliveryReady();
    const tWaitlist = await getTranslations('Waitlist');
    const formatter = await getFormatter();

    return (
        <div className="container mx-auto px-4 md:px-6 py-16">
            <div className="max-w-lg mx-auto bg-white rounded-3xl border border-slate-200 shadow-sm p-8 text-center space-y-5">
                <div className="mx-auto w-14 h-14 rounded-full bg-emerald-50 flex items-center justify-center">
                    <CheckCircle2 className="w-8 h-8 text-emerald-600" />
                </div>
                <h1 className="text-2xl font-bold text-slate-900">{waitlist ? tWaitlist('confirmationTitle') : t('title')}</h1>
                <p className="text-slate-600">{waitlist ? tWaitlist('message') : t('subtitle')}</p>

                {segment && (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left space-y-2">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                            <Plane className="w-4 h-4 text-sky-600" />
                            {segment.airlineCode}{segment.flightNumber} — {formatter.dateTime(segment.departureDate, { dateStyle: 'long', timeZone: 'UTC' })}
                        </div>
                        {trip.subscriberEmail && (
                            <div className="flex items-center gap-2 text-sm text-slate-600">
                                <Mail className="w-4 h-4 text-slate-400" />
                                {maskEmail(trip.subscriberEmail)}
                            </div>
                        )}
                    </div>
                )}

                {!waitlist && <p className="text-sm text-slate-500">{t('nextSteps')}</p>}

                <Link
                    href="/"
                    className="inline-flex items-center justify-center rounded-xl bg-slate-900 text-white px-5 py-2.5 text-sm font-semibold hover:bg-slate-800"
                >
                    {t('backHome')}
                </Link>
            </div>
        </div>
    );
}
