import { NextResponse } from 'next/server';
import { stripe } from '@/lib/stripe';
import { prisma } from '@/lib/prisma';
import Stripe from 'stripe';
import { isEntitlingStatus, planForPriceId } from '@/lib/billing/entitlements';
import { dateFromStripe, invoiceSubscriptionId, subscriptionPeriodEnd } from '@/lib/billing/stripeFields';

const resolveCustomerProfile = async (customerId: string | null) => {
    if (!customerId) {
        return null;
    }

    const customer = await stripe.customers.retrieve(customerId);
    if (typeof customer === 'string') {
        return null;
    }

    if ('deleted' in customer && customer.deleted) {
        return null;
    }

    return {
        email: customer.email || null,
        name: customer.name || null,
    };
};

const getPriceId = (subscription: Stripe.Subscription) => {
    const priceItem = subscription.items.data[0]?.price;
    if (!priceItem) {
        return null;
    }

    return typeof priceItem === 'string' ? priceItem : priceItem.id;
};

// The account a subscription belongs to. The ids we set ourselves decide; the
// customer's email can be edited on Stripe's side, so it only matches an account
// that is not tied to a different Stripe customer.
const findAccount = async (userId: string | null | undefined, subscriptionId: string, customerId: string | null) => {
    if (userId) {
        const byId = await prisma.user.findUnique({ where: { id: userId } });
        if (byId) return byId;
    }

    const bySubscription = await prisma.user.findFirst({ where: { stripeSubscriptionId: subscriptionId } });
    if (bySubscription || !customerId) return bySubscription;

    const byCustomer = await prisma.user.findFirst({ where: { stripeCustomerId: customerId } });
    if (byCustomer) return byCustomer;

    const email = (await resolveCustomerProfile(customerId))?.email?.trim();
    if (!email) return null;
    return prisma.user.findFirst({
        where: { email: { equals: email, mode: 'insensitive' }, stripeCustomerId: null },
    });
};

const syncSubscriptionToUser = async (
    subscription: Stripe.Subscription,
    userId: string | null | undefined
) => {
    console.log('[SYNC] 🔄 Starting sync for subscription:', subscription.id);
    
    // An unpaid subscription grants nothing; cancellation is handled by
    // customer.subscription.deleted.
    if (!isEntitlingStatus(subscription.status)) {
        console.warn('[SYNC] Subscription not entitling, nothing granted:', subscription.id, subscription.status);
        // Whoever holds this subscription loses the access it gave: unpaid,
        // paused, cancelled or a trial that never converted.
        await prisma.user.updateMany({
            where: { stripeSubscriptionId: subscription.id },
            data: { subscriptionStatus: subscription.status, subscriptionPlan: 'FREE', plan: 'FREE', isPremium: false },
        });
        return;
    }

    const priceId = getPriceId(subscription);
    const plan = planForPriceId(priceId);

    console.log('[SYNC] 📊 Resolved plan details:', { priceId, plan });

    if (!plan) {
        console.error('[SYNC] ❌ Unknown plan for price:', priceId);
        throw new Error('Unknown plan');
    }

    const customerId = typeof subscription.customer === 'string' ? subscription.customer : subscription.customer?.id ?? null;
    const account = await findAccount(userId, subscription.id, customerId);

    if (!account) {
        console.error('[SYNC] User not found for subscription:', subscription.id);
        throw new Error('User not found');
    }

    await prisma.user.update({
        where: { id: account.id },
        data: {
            stripeSubscriptionId: subscription.id,
            stripeCustomerId: customerId,
            stripePriceId: priceId,
            stripeCurrentPeriodEnd: subscriptionPeriodEnd(subscription),
            isPremium: true,
            plan,
            subscriptionPlan: plan,
            subscriptionStatus: subscription.status,
            trialEndsAt: dateFromStripe(subscription.trial_end),
        },
    });
    console.log('[SYNC] Account updated:', { id: account.id, plan, status: subscription.status });
};

// An existing subscription may restore or change access only for the account
// that already holds it; new ones arrive through "created" and checkout.
const syncCurrentSubscription = async (subscriptionId: string) => {
    const current = await stripe.subscriptions.retrieve(subscriptionId);
    if (
        !isEntitlingStatus(current.status) ||
        (await prisma.user.count({ where: { stripeSubscriptionId: current.id } })) > 0
    ) {
        await syncSubscriptionToUser(current, current.metadata?.userId || null);
    }
};

export async function POST(req: Request) {
    try {
        console.log('[STRIPE_WEBHOOK] 🔔 Webhook request received');
        console.log('[STRIPE_WEBHOOK] 📝 Content-Type:', req.headers.get('content-type'));
        console.log('[STRIPE_WEBHOOK] 🔑 Has Stripe-Signature:', !!req.headers.get('Stripe-Signature'));
        
        // CRITICAL: Use req.text() for raw body to preserve signature verification!
        let body: string;
        try {
            body = await req.text();
            console.log('[STRIPE_WEBHOOK] ✅ Raw body parsed successfully');
            console.log('[STRIPE_WEBHOOK] 📏 Body length:', body.length);
        } catch (error: any) {
            console.error('[STRIPE_WEBHOOK] ❌ Failed to parse body:', error.message);
            return new NextResponse('Failed to parse request body', { status: 400 });
        }

        const signature = req.headers.get('Stripe-Signature');

        if (!signature) {
            console.error('[STRIPE_WEBHOOK] ❌ Missing Stripe-Signature header');
            return new NextResponse('Missing Stripe-Signature header', { status: 400 });
        }

        console.log('[STRIPE_WEBHOOK] 🔐 Signature header present, verifying...');

        let event: Stripe.Event;

        try {
            const secret = process.env.STRIPE_WEBHOOK_SECRET || process.env.STRIPE_LIVE_WEBHOOK_SECRET;
            if (!secret) {
                console.error('[STRIPE_WEBHOOK] ❌ STRIPE_WEBHOOK_SECRET not configured');
                return new NextResponse('Webhook secret not configured', { status: 500 });
            }

            event = stripe.webhooks.constructEvent(
                body,
                signature,
                secret
            );
            console.log('[STRIPE_WEBHOOK] ✅ Signature verified successfully');
            console.log('[STRIPE_WEBHOOK] 📌 Event type:', event.type);
            console.log('[STRIPE_WEBHOOK] 📅 Event ID:', event.id);
            console.log('[WEBHOOK] Event type:', event.type);
        } catch (error: any) {
            console.error('[STRIPE_WEBHOOK] ❌ Signature verification FAILED:', {
                message: error.message,
                code: error.code,
            });
            return new NextResponse(`Webhook Error: ${error.message}`, { status: 400 });
        }

    if (event.type === 'checkout.session.completed') {
        const session = event.data.object as Stripe.Checkout.Session;
        const subscriptionId = session.subscription as string;

        console.log('[STRIPE_WEBHOOK] 💳 checkout.session.completed STARTED', {
            sessionId: session.id,
            subscriptionId,
            customerEmail: session.customer_email,
            metadata: session.metadata,
        });
        console.log('[WEBHOOK] Session metadata:', session.metadata);
        console.log('[WEBHOOK] userId:', session.metadata?.userId);
        console.log('[WEBHOOK] plan:', session.metadata?.plan);

        if (!subscriptionId) {
            console.error('[STRIPE_WEBHOOK] ❌ Subscription ID is missing');
            return new NextResponse('Subscription ID is missing', { status: 400 });
        }

        try {
            console.log('[STRIPE_WEBHOOK] 🔄 Fetching subscription from Stripe API');
            const subscription = await stripe.subscriptions.retrieve(subscriptionId);
            console.log('[STRIPE_WEBHOOK] ✅ Subscription retrieved:', {
                id: subscription.id,
                status: subscription.status,
                customer: subscription.customer,
                trial_end: subscription.trial_end,
                current_period_end: subscriptionPeriodEnd(subscription),
            });
            
            console.log('[STRIPE_WEBHOOK] 🔄 Starting syncSubscriptionToUser');
            await syncSubscriptionToUser(subscription, session.metadata?.userId || null);
            console.log('[STRIPE_WEBHOOK] ✅ checkout.session.completed COMPLETED SUCCESSFULLY');
            return new NextResponse(null, { status: 200 });
        } catch (error: any) {
            console.error('[STRIPE_WEBHOOK] ❌ checkout.session.completed FAILED:', {
                error: error.message,
                code: error.code,
                stack: error.stack,
            });
            return new NextResponse('Webhook update failed', { status: 500 });
        }
    }

    if (event.type === 'customer.subscription.created') {
        const subscription = event.data.object as Stripe.Subscription;

        console.log('[STRIPE_WEBHOOK] 🆕 customer.subscription.created', {
            subscriptionId: subscription.id,
            status: subscription.status,
            customer: subscription.customer,
            metadata: subscription.metadata,
        });

        try {
            // Events can arrive late or twice, so act on the subscription as it
            // is now, not as it was when the event was written.
            const current = await stripe.subscriptions.retrieve(subscription.id);
            await syncSubscriptionToUser(current, current.metadata?.userId || null);
            console.log('[STRIPE_WEBHOOK] ✅ customer.subscription.created sync SUCCESS');
        } catch (error: any) {
            console.error('[STRIPE_WEBHOOK] ❌ customer.subscription.created update failed:', {
                error: error.message,
                stack: error.stack,
            });
            return new NextResponse('Webhook update failed', { status: 500 });
        }
    }

    // Payment failures, pauses, recoveries, renewals and trial endings.
    if (event.type === 'customer.subscription.updated') {
        const subscription = event.data.object as Stripe.Subscription;
        try {
            await syncCurrentSubscription(subscription.id);
        } catch (error) {
            console.error('[STRIPE_WEBHOOK] customer.subscription.updated failed:', error);
            return new NextResponse('Webhook update failed', { status: 500 });
        }
    }

    if (event.type === 'invoice.paid' || event.type === 'invoice.payment_failed') {
        const subscriptionId = invoiceSubscriptionId(event.data.object);
        // A one-off invoice bills no subscription and changes no plan.
        if (subscriptionId) {
            try {
                await syncCurrentSubscription(subscriptionId);
            } catch (error) {
                console.error(`[STRIPE_WEBHOOK] ${event.type} failed:`, error);
                return new NextResponse('Webhook update failed', { status: 500 });
            }
        }
    }

    if (event.type === 'customer.subscription.deleted') {
        const subscription = event.data.object as Stripe.Subscription;

        console.log('[STRIPE_WEBHOOK] 🗑️ customer.subscription.deleted', {
            subscriptionId: subscription.id,
        });

        await prisma.user.updateMany({
            where: { stripeSubscriptionId: subscription.id },
            data: {
                isPremium: false,
                plan: 'FREE',
                subscriptionPlan: 'FREE',
                stripeCurrentPeriodEnd: null,
                subscriptionStatus: 'canceled',
                trialEndsAt: null,
            },
        });

        console.log('[STRIPE_WEBHOOK] ✅ Subscription canceled in DB');
    }

        console.log('[STRIPE_WEBHOOK] ✅ Webhook processed successfully');
        return new NextResponse(null, { status: 200 });
    } catch (outerError: any) {
        console.error('[STRIPE_WEBHOOK] 🚨 CRITICAL ERROR - Uncaught exception:', {
            message: outerError.message,
            stack: outerError.stack,
            code: outerError.code,
        });
        return new NextResponse('Internal server error', { status: 500 });
    }
}
