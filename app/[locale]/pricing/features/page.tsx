// The old comparison table advertised an earlier product (Elite, itinerary
// scoring, push, booking email parsing). /pricing is the only plan page.
import { redirect } from '@/i18n/routing';

export default async function FeaturesPage({ params }: { params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    redirect({ href: '/pricing', locale });
}
