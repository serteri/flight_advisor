import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { stripe } from "@/lib/stripe";
import { prisma } from "@/lib/prisma";
import { checkoutPriceId } from "@/lib/billing/entitlements";
import { isPaidCheckoutEnabled } from "@/lib/featureFlags";
import { getAppBaseUrl } from "@/lib/config/runtimeEnv";

type PlanType = 'PRO' | 'ELITE';
type BillingCycle = 'monthly' | 'yearly';

// Detect Stripe test/live mode from secret key
const isStripeTestMode = (process.env.STRIPE_SECRET_KEY || '').includes('_test_');
const priceIdSuffix = isStripeTestMode ? 'TEST_' : '';

console.log('🔧 [STRIPE CONFIG - GET]', {
    mode: isStripeTestMode ? 'TEST' : 'LIVE',
    suffix: priceIdSuffix,
    secretKeyConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
});

function resolveBaseUrl() {
    return getAppBaseUrl();
}

function resolvePlanParam(planParam: string | null): PlanType | null {
    if (!planParam) return null;
    const normalized = planParam.toUpperCase();
    if (normalized === 'PRO' || normalized === 'ELITE') {
        return normalized as PlanType;
    }
    return null;
}

const checkoutDisabled = () =>
    NextResponse.json({ error: 'Paid plans are not available yet' }, { status: 503 });

export async function GET(req: Request) {
    if (!isPaidCheckoutEnabled()) return checkoutDisabled();
    try {
        const session = await auth();
        const user = session?.user;

        console.log('🔐 [AUTH CHECK]', {
            hasSession: !!session,
            hasUser: !!user,
            userId: user?.id || 'N/A',
            userEmail: user?.email || 'N/A',
        });

        if (!user || !user.email || !user.id) {
            console.error('❌ [UNAUTHORIZED] No valid session');
            return new NextResponse("Unauthorized", { status: 401 });
        }

        const { searchParams } = new URL(req.url);
        const plan = resolvePlanParam(searchParams.get('plan'));
        const cycle = searchParams.get('billingCycle') === 'yearly' ? 'yearly' : 'monthly';
        const trial = searchParams.get('trial') !== 'false';

        if (!plan) {
            console.error('❌ [INVALID_PLAN]', { planParam: searchParams.get('plan') });
            return new NextResponse("Missing or invalid plan", { status: 400 });
        }

        const priceId = checkoutPriceId(plan, cycle);
        if (!priceId) {
            console.error('[STRIPE_CHECKOUT] No approved price configured', { plan, cycle });
            return NextResponse.json({ error: 'Plan not available' }, { status: 503 });
        }

        // Resolve user record by email (create if missing)
        console.log('👤 [USER_LOOKUP - GET] Searching for user in database', {
            userId: user.id,
            userEmail: user.email,
        });

        const sessionUserId = user.id;
        const sessionEmail = user.email;
        let dbUser;

        try {
            dbUser = await prisma.user.findUnique({
                where: { email: sessionEmail },
                select: {
                    id: true,
                    email: true,
                    stripeCustomerId: true,
                },
            });

            if (!dbUser) {
                console.warn('⚠️ [USER_NOT_FOUND - GET] Creating user record from session', {
                    userId: sessionUserId,
                    userEmail: sessionEmail,
                });

                dbUser = await prisma.user.create({
                    data: {
                        id: sessionUserId,
                        email: sessionEmail,
                        name: user.name || null,
                    },
                    select: {
                        id: true,
                        email: true,
                        stripeCustomerId: true,
                    },
                });

                console.log('✅ [USER_CREATED - GET]', {
                    userId: dbUser.id,
                    userEmail: dbUser.email,
                });
            } else if (dbUser.id !== sessionUserId) {
                console.warn('⚠️ [USER_ID_MISMATCH - GET]', {
                    sessionUserId,
                    dbUserId: dbUser.id,
                    userEmail: sessionEmail,
                });
            }

            console.log('🔍 [USER_DB_CHECK - GET]', {
                userId: dbUser.id,
                found: true,
                hasStripeId: !!dbUser.stripeCustomerId,
                stripeCustomerId: dbUser.stripeCustomerId || 'NOT_SET',
            });
        } catch (dbError: any) {
            console.error('❌ [USER_LOOKUP_FAILED - GET]', {
                userId: sessionUserId,
                error: dbError?.message,
            });
            return NextResponse.json(
                {
                    error: 'User lookup failed',
                    details: 'Could not verify user in database',
                },
                { status: 500 }
            );
        }

        const effectiveUserId = dbUser.id;
        let stripeCustomerId = dbUser.stripeCustomerId;

        if (!stripeCustomerId) {
            console.log('💳 [STRIPE_CUSTOMER_CREATE - GET] Creating new Stripe customer', {
                userId: effectiveUserId,
                userEmail: sessionEmail,
            });

            try {
                const customer = await stripe.customers.create({
                    email: sessionEmail,
                    name: user.name || undefined,
                    metadata: {
                        userId: effectiveUserId
                    }
                });

                stripeCustomerId = customer.id;

                console.log('✅ [STRIPE_CUSTOMER_CREATED - GET]', {
                    customerId: stripeCustomerId,
                    userId: effectiveUserId,
                });

                // Use upsert to handle edge cases
                await prisma.user.upsert({
                    where: { email: sessionEmail },
                    update: { stripeCustomerId },
                    create: {
                        id: effectiveUserId,
                        email: sessionEmail,
                        name: user.name || null,
                        stripeCustomerId,
                    },
                });

                console.log('✅ [USER_UPDATED - GET] Stripe customer ID saved');
            } catch (stripeError: any) {
                console.error('❌ [STRIPE_CUSTOMER_CREATE_FAILED - GET]', {
                    userId: effectiveUserId,
                    error: stripeError?.message,
                });
                return NextResponse.json(
                    {
                        error: 'Failed to create Stripe customer',
                        details: stripeError?.message || 'Unknown Stripe error',
                    },
                    { status: 500 }
                );
            }
        }

        const baseUrl = resolveBaseUrl();

        const subscriptionData: {
            trial_period_days?: number;
            metadata: {
                userId: string;
                plan: PlanType;
                billingCycle: BillingCycle;
                trial: string;
            };
        } = {
            metadata: {
                userId: effectiveUserId,
                plan,
                billingCycle: cycle,
                trial: trial ? 'true' : 'false',
            },
        };

        subscriptionData.trial_period_days = 7;

        const checkoutSession = await stripe.checkout.sessions.create({
            customer: stripeCustomerId,
            mode: "subscription",
            payment_method_collection: "always",
            billing_address_collection: "auto",
            line_items: [
                {
                    price: priceId,
                    quantity: 1,
                },
            ],
            subscription_data: subscriptionData,
            metadata: {
                userId: effectiveUserId,
                plan,
                billingCycle: cycle,
                trial: trial ? 'true' : 'false',
            },
            success_url: `${baseUrl}/en/dashboard?success=true`,
            cancel_url: `${baseUrl}/en/pricing?canceled=true`,
        });

        if (!checkoutSession.url) {
            return new NextResponse("Missing checkout URL", { status: 500 });
        }

        return NextResponse.redirect(checkoutSession.url, { status: 303 });
    } catch (error) {
        console.error("[STRIPE_CHECKOUT]", error);
        return new NextResponse("Internal Error", { status: 500 });
    }
}

export async function POST(req: Request) {
    if (!isPaidCheckoutEnabled()) return checkoutDisabled();
    try {
        const session = await auth();
        const user = session?.user;

        if (!user || !user.email || !user.id) {
            return new NextResponse("Unauthorized", { status: 401 });
        }

        // Only the plan and cycle are read from the client. The price always
        // comes from server configuration.
        const { planId, billingCycle } = await req.json();
        const resolvedPlan = planId === 'guardian' ? 'PRO' : planId === 'elite' ? 'ELITE' : null;
        if (!resolvedPlan) {
            return new NextResponse("Invalid Plan", { status: 400 });
        }

        const cycle = billingCycle === 'yearly' ? 'yearly' : 'monthly';
        const priceId = checkoutPriceId(resolvedPlan, cycle);
        if (!priceId) {
            return NextResponse.json({ error: 'Plan not available' }, { status: 503 });
        }

        // Resolve user record by email (create if missing)
        const sessionUserId = user.id;
        const sessionEmail = user.email;
        let dbUser = await prisma.user.findUnique({
            where: { email: sessionEmail },
            select: { id: true, email: true, stripeCustomerId: true }
        });

        if (!dbUser) {
            console.warn('⚠️ [USER_NOT_FOUND - STRIPE_POST] Creating user record from session', {
                userId: sessionUserId,
                userEmail: sessionEmail,
            });
            dbUser = await prisma.user.create({
                data: {
                    id: sessionUserId,
                    email: sessionEmail,
                    name: user.name || null,
                },
                select: { id: true, email: true, stripeCustomerId: true }
            });
        } else if (dbUser.id !== sessionUserId) {
            console.warn('⚠️ [USER_ID_MISMATCH - STRIPE_POST]', {
                sessionUserId,
                dbUserId: dbUser.id,
                userEmail: sessionEmail,
            });
        }

        const effectiveUserId = dbUser.id;
        let stripeCustomerId = dbUser.stripeCustomerId;

        if (!stripeCustomerId) {
            const customer = await stripe.customers.create({
                email: sessionEmail,
                name: user.name || undefined,
                metadata: {
                    userId: effectiveUserId
                }
            });
            stripeCustomerId = customer.id;

            await prisma.user.upsert({
                where: { email: sessionEmail },
                update: { stripeCustomerId },
                create: {
                    id: effectiveUserId,
                    email: sessionEmail,
                    name: user.name || null,
                    stripeCustomerId
                }
            });
        }

        // Create Checkout Session
        const checkoutSession = await stripe.checkout.sessions.create({
            customer: stripeCustomerId,
            mode: "subscription",
            billing_address_collection: "auto",
            line_items: [
                {
                    price: priceId,
                    quantity: 1,
                },
            ],
            subscription_data: {
                trial_period_days: 7,
                metadata: {
                    userId: effectiveUserId,
                    planId,
                    plan: resolvedPlan,
                },
            },
            metadata: {
                userId: effectiveUserId,
                planId,
                plan: resolvedPlan,
            },
            success_url: `${getAppBaseUrl()}/en/dashboard?success=true`,
            cancel_url: `${getAppBaseUrl()}/en/pricing?canceled=true`,
        });

        return NextResponse.json({ url: checkoutSession.url });
    } catch (error) {
        console.error("[STRIPE_CHECKOUT]", error);
        return new NextResponse("Internal Error", { status: 500 });
    }
}
