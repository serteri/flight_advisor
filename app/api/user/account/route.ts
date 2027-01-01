import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import { cancelSubscriptionForDeletion, deleteAccountData } from '@/lib/account/deleteAccount';
import { getCurrentUserId } from '@/lib/auth/currentUser';
import { AUTH_SESSION_COOKIE, verifySessionCookieValue } from '@/lib/auth/magicLinkSession';
import { prisma } from '@/lib/prisma';
import { stripe } from '@/lib/stripe';

export async function DELETE(request: Request) {
  try {
    // My Trips shows the email-link account, so its button must delete that one,
    // even if a different account is signed in on the dashboard.
    const viaEmailLink = new URL(request.url).searchParams.get('via') === 'email-link';
    const userId = viaEmailLink
      ? verifySessionCookieValue((await cookies()).get(AUTH_SESSION_COOKIE)?.value)
      : await getCurrentUserId();
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, stripeSubscriptionId: true },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    try {
      await cancelSubscriptionForDeletion(user.stripeSubscriptionId, (id) => stripe.subscriptions.cancel(id));
    } catch (error) {
      console.error('[USER_ACCOUNT_DELETE] Failed to cancel subscription:', error);
      return NextResponse.json({ error: 'Failed to cancel active subscription' }, { status: 502 });
    }

    await deleteAccountData(prisma, user);

    const response = NextResponse.json({ success: true }, { status: 200 });
    response.cookies.delete(AUTH_SESSION_COOKIE);
    return response;
  } catch (error) {
    console.error('[USER_ACCOUNT_DELETE] Failed:', error);
    return NextResponse.json({ error: 'Failed to delete account' }, { status: 500 });
  }
}
