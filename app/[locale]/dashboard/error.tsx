'use client';

import { ErrorNotice } from '@/components/ErrorNotice';

export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
    return <ErrorNotice onRetry={reset} />;
}
