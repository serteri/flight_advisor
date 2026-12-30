# Sprint 3 rollout (needs approval)

## 1. Database: one added column
`docs/sql/sprint3_language.sql` adds `NotificationPreference.language` (nullable text). Run it by
hand before or after the deploy. Until it exists, emails go out in English, the language setting
cannot be saved, and everything else works.

Do not use `prisma db push` or `migrate deploy` (see `docs/OPSFLIGHT_MAINTENANCE.md`).

## 2. Deploy
Merge the pull request into `main`; Vercel deploys it.

## 3. Stripe webhook (test mode)
The code now handles `customer.subscription.updated`, which records trials that end without
payment. Stripe only sends it if the webhook endpoint subscribes to that event. Adding it is a
Stripe configuration change and needs approval. Without it, expired trials still give no paid
access (checked when the plan is read).

Before paid checkout is ever enabled, verify in test mode that a trial converting to a paid
subscription reaches the database.

## 4. Verify
- Homepage, `/tr`, `/de` load; navigation works on a phone.
- Signed in: dashboard, a trip page and settings in all three languages.
- An account with an expired trial shows Free / "Trial ended".

## Rollback
Promote the previous production deployment in Vercel. The added column is ignored by older code
and can stay.
