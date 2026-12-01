import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { RescueAssistant } from '@/components/rescue/RescueAssistant';

const title = 'Flight delayed or cancelled? Rescue assistant';
const description = 'Free, instant steps for a delay, cancellation, missed connection or denied boarding: what to ask for, what to avoid, what to say and which evidence to keep.';
// English only, so every locale prefix points at the bare URL.
const url = 'https://www.flightagent.io/rescue';

export const metadata: Metadata = {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: 'website' },
};

export default async function RescuePage({ params }: { params: Promise<{ locale: string }> }) {
    setRequestLocale((await params).locale);
    return (
        <div className="mx-auto max-w-2xl space-y-5 px-4 py-8">
            <header>
                <h1 className="text-3xl font-extrabold text-slate-900">Delayed or cancelled? Start here.</h1>
                <p className="mt-2 text-lg text-slate-700">Take a breath. Pick what happened and follow the steps. Free, no sign-in.</p>
            </header>
            <RescueAssistant />
        </div>
    );
}
