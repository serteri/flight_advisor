import { auth } from '@/auth';
import { effectivePlan } from '@/lib/billing/effectivePlan';
import { prisma } from '@/lib/prisma';
import { stripe } from '@/lib/stripe';
import { isEntitlingStatus, planForPriceId } from '@/lib/billing/entitlements';

const toDateFromUnixSeconds = (value: unknown): Date | null => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null;
  }

  const parsed = new Date(value * 1000);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export async function GET() {
  try {
    const session = await auth();

    if (!session?.user?.email) {
      return Response.json(
        { subscriptionPlan: 'FREE', isPremium: false },
        { status: 200 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email: session.user.email },
      select: { subscriptionPlan: true, stripeCustomerId: true, id: true, subscriptionStatus: true, trialEndsAt: true, stripeCurrentPeriodEnd: true }
    });

    if (!user) {
      return Response.json(
        { subscriptionPlan: 'FREE', isPremium: false },
        { status: 200 }
      );
    }

    const subscriptionPlan = (effectivePlan(user).subscriptionPlan as string) || 'FREE';
    if (subscriptionPlan === 'PRO' || subscriptionPlan === 'ELITE') {
      return Response.json(
        { subscriptionPlan, isPremium: true },
        { status: 200 }
      );
    }

    if (!user.stripeCustomerId) {
      return Response.json(
        { subscriptionPlan: 'FREE', isPremium: false },
        { status: 200 }
      );
    }

    const subscriptionList = await stripe.subscriptions.list({
      customer: user.stripeCustomerId,
      status: 'all',
      limit: 5
    });

    const subscription = (subscriptionList.data || []).find((sub) => isEntitlingStatus(sub.status));
    if (!subscription) {
      return Response.json(
        { subscriptionPlan: 'FREE', isPremium: false },
        { status: 200 }
      );
    }

    const resolvedPlan = planForPriceId(subscription.items.data[0]?.price?.id);
    if (!resolvedPlan) {
      return Response.json(
        { subscriptionPlan: 'FREE', isPremium: false },
        { status: 200 }
      );
    }

    const priceItem = subscription.items.data[0]?.price;
    const priceId = typeof priceItem === 'string' ? priceItem : priceItem?.id;
    const periodEnd = toDateFromUnixSeconds((subscription as any).current_period_end);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        stripeSubscriptionId: subscription.id,
        stripePriceId: priceId,
        stripeCurrentPeriodEnd: periodEnd,
        subscriptionPlan: resolvedPlan,
        isPremium: true
      }
    });

    return Response.json(
      { subscriptionPlan: resolvedPlan, isPremium: true },
      { status: 200 }
    );
  } catch (error) {
    console.error('[user-tier] Error:', error);
    return Response.json(
      { subscriptionPlan: 'FREE', isPremium: false },
      { status: 200 }
    );
  }
}
