import { STATUS_BADGE } from '@/lib/transfers/display';
import type { OpsStatus } from '@/lib/transfers/status';

export function StatusBadge({ status, className = '' }: { status: OpsStatus | null; className?: string }) {
    const badge = STATUS_BADGE[status ?? 'UNKNOWN'];
    return (
        <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.className} ${className}`}>
            {badge.label}
        </span>
    );
}
