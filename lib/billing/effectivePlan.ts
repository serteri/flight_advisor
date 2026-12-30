// What a user's stored plan is actually worth right now. A trial whose end has
// passed without Stripe telling us it became a paid subscription gives no paid
// access, whatever the stored columns still say. Read-only: nothing is written,
// and nothing here can ever grant more than the row already claims.

export interface StoredPlan {
    plan?: string | null;
    subscriptionPlan?: string | null;
    isPremium?: boolean | null;
    subscriptionStatus?: string | null;
    trialEndsAt?: Date | string | null;
    stripeCurrentPeriodEnd?: Date | string | null;
}

// Stripe moves trialing -> active by webhook shortly after the trial ends.
export const TRIAL_SYNC_GRACE_MS = 6 * 60 * 60 * 1000;

const time = (value: Date | string | null | undefined) => (value ? new Date(value).getTime() : NaN);

export function isTrialExpired(user: StoredPlan | null | undefined, now: Date = new Date()): boolean {
    if (!user || user.subscriptionStatus !== 'trialing') return false;
    const end = time(user.trialEndsAt);
    if (!(end + TRIAL_SYNC_GRACE_MS < now.getTime())) return false;
    // A billing period that runs past the trial means a paid period started.
    return !(time(user.stripeCurrentPeriodEnd) > now.getTime());
}

export function effectivePlan<T extends StoredPlan>(user: T, now: Date = new Date()): T {
    if (!isTrialExpired(user, now)) return user;
    return { ...user, plan: 'FREE', subscriptionPlan: 'FREE', isPremium: false, subscriptionStatus: 'trial_expired' };
}
