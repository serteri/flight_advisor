// /ops - the operator's arrivals board. Signed-in only (checked on the server);
// the data comes from /api/ops/flights, which checks again.

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import ArrivalsBoard from '@/components/ops/ArrivalsBoard';
import OpsTopBar from '@/components/ops/OpsTopBar';
import { getOpsUserId } from '@/lib/ops/session';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
    title: 'Arrivals board',
    description: 'Today’s and tomorrow’s guest flights, with live arrival times.',
    robots: { index: false, follow: false },
};

export default async function OpsPage() {
    if (!(await getOpsUserId())) redirect('/login?callbackUrl=/ops');
    return (
        <div className="min-h-screen bg-slate-50">
            <OpsTopBar active="ops" />
            <main>
                <ArrivalsBoard />
            </main>
        </div>
    );
}
