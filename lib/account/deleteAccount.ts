// Account deletion: stop billing first, then remove the account and the personal
// data that does not go with it through database cascades.

type Cancel = (subscriptionId: string) => Promise<unknown>;

/**
 * Cancels the subscription before the account goes. A subscription Stripe no
 * longer has (already cancelled, or from another mode) has nothing left to
 * bill, so it must not block deletion. Any other failure does.
 */
export async function cancelSubscriptionForDeletion(subscriptionId: string | null | undefined, cancel: Cancel) {
    if (!subscriptionId) return;
    try {
        await cancel(subscriptionId);
    } catch (error) {
        if ((error as { code?: string } | null)?.code !== 'resource_missing') throw error;
    }
}

/** Everything removed with the account. Trips, sessions and preferences cascade from the user row. */
export async function deleteAccountData(db: any, user: { id: string; email: string }) {
    const email = { equals: user.email, mode: 'insensitive' as const };
    await db.$transaction([
        db.claimRequest.deleteMany({ where: { OR: [{ userId: user.id }, { email }] } }),
        db.alertEvent.deleteMany({ where: { userId: user.id } }),
        db.userPreference.deleteMany({ where: { userId: user.id } }),
        db.searchHistory.deleteMany({ where: { userId: user.id } }),
        db.loginToken.deleteMany({ where: { identifier: email } }),
        db.lead.deleteMany({ where: { email } }),
        db.user.delete({ where: { id: user.id } }),
    ]);
}
