// /share#<token> - an itinerary shared by its owner. Public on purpose: the
// unguessable token is the access. This page holds no trip data.

import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { SharedItinerary } from '@/components/sharing/SharedItinerary';

export const dynamic = 'force-dynamic'; // never publicly cached
export const metadata: Metadata = {
    title: 'Shared itinerary',
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
};

export default async function SharedTripPage({ params }: { params: Promise<{ locale: string }> }) {
    setRequestLocale((await params).locale);
    return <SharedItinerary />;
}
