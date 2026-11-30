import type { Metadata } from 'next';

// Set on the layout so the "link not available" page gets it too.
export const metadata: Metadata = {
    title: { absolute: 'Driver pickup — FlightAgent' },
    description: 'Flight status for your pickup.',
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
};

export default function DriverShareLayout({ children }: { children: React.ReactNode }) {
    return children;
}
