import { STATUS_LABEL, statusTone, type BadgeTone, type OpsStatus } from '@/lib/ops/status';

const TONE_CLASS: Record<BadgeTone, string> = {
    green: 'bg-emerald-100 text-emerald-800 ring-emerald-200',
    amber: 'bg-amber-100 text-amber-900 ring-amber-200',
    red: 'bg-red-100 text-red-800 ring-red-200',
    blue: 'bg-blue-100 text-blue-800 ring-blue-200',
    gray: 'bg-slate-100 text-slate-700 ring-slate-200',
};

export default function StatusBadge({ status, large = false }: { status: OpsStatus; large?: boolean }) {
    const tone = statusTone(status);
    return (
        <span
            data-tone={tone}
            className={`inline-flex items-center rounded-full font-semibold ring-1 ring-inset ${TONE_CLASS[tone]} ${large ? 'px-4 py-1.5 text-lg' : 'px-2.5 py-0.5 text-xs'}`}
        >
            {STATUS_LABEL[status]}
        </span>
    );
}
