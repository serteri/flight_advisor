// Where Stripe keeps the fields we rely on. API 2025-03-31 moved the billing
// period onto subscription items and the invoice's subscription under `parent`;
// the old places are still read for events written with an older version.

const toDate = (value: unknown): Date | null =>
    typeof value === 'number' && Number.isFinite(value) && value > 0 ? new Date(value * 1000) : null;

export const dateFromStripe = toDate;

/** End of the period the subscription is currently in, or null. Never guessed. */
export function subscriptionPeriodEnd(subscription: unknown): Date | null {
    const sub = subscription as any;
    const itemEnds: number[] = (sub?.items?.data ?? [])
        .map((item: any) => item?.current_period_end)
        .filter((end: unknown): end is number => typeof end === 'number');
    return toDate(itemEnds.length ? Math.max(...itemEnds) : sub?.current_period_end);
}

/** The subscription an invoice bills, or null for a one-off invoice. */
export function invoiceSubscriptionId(invoice: unknown): string | null {
    const inv = invoice as any;
    const ref = inv?.parent?.subscription_details?.subscription ?? inv?.subscription;
    return typeof ref === 'string' ? ref : ref?.id ?? null;
}
