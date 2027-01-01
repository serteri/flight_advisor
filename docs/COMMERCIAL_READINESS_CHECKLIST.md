# Commercial readiness checklist

As of 1 January 2027, 19:05 Brisbane, after deploying PR #28 (`ac0ec87`).
Go/no-go: **12 January**. Release: 13 January.

**Verdict:** free tools can be promoted once the items below are done. Public
flight monitoring and payments stay closed until a licence permits commercial use
([details](AERODATABOX_BASIC_PLAN.md)).

## Organic growth (free tools)

Must be done:

- [x] AeroDataBox plan confirmed: Basic, 600 units, non-commercial
- [ ] Deploy the internal-only monitoring switch and attribution *(needs approval)*
- [ ] EK415: first check, 2 January 05:00. *Scheduled read-only check*
- [ ] EK415: remaining checks through completion, 5 January. *Scheduled*
- [ ] Nine more test trips, added by 5 January. *Needs approval, after the first EK415 check*
- [ ] Public support address on `/privacy` and `/terms`. *Owner provides*
- [ ] Search Console: verify domain, submit sitemap (180 addresses). *Owner access*
- [ ] Five GA4 events seen in DebugView, and none after declining. *Owner access; creates test data, needs approval*

Should be done:

- [ ] Native-speaker read of the Turkish and German tool pages
- [ ] Set `LOOKUP_CACHE_RETENTION_DAYS=7` *(needs approval)*
- [ ] Refresh blog content dated 2026; trim repeated text (years removed from titles)

Done:

- [x] Rescue, Connections, Seat Maps live in English, Turkish and German (147 pages checked)
- [x] Canonical, hreflang, sitemap, robots
- [x] Outdated first-flight-only claim removed
- [x] Analytics consent defaults to denied (checked 1 January, before this deploy)
- [x] Mobile PageSpeed 97 (measured 18:45, before this deploy)
- [x] Account deletion for both sign-in types

## Public monitoring and payments (both stay off)

- [ ] AeroDataBox plan that permits commercial use *(purchase needs approval)*

- [x] Checkout refuses on all three routes (503); Stripe in test mode
- [x] Subscription lifecycle rehearsed in test mode on an isolated database
- [x] Expired trial gives no paid access
- [x] Failed payment shown in Settings (not viewed on production: needs a past-due account)
- [ ] Enable `invoice.paid` and `invoice.payment_failed` on the test webhook *(needs approval)*, then repeat the rehearsal against it
- [ ] Set Stripe retry behaviour (cancel after last retry) and failed-payment emails
- [ ] Support address, refund and cancellation wording reviewed
- [ ] Business, tax and legal review of terms and privacy
- [ ] Live-mode products, prices, webhook and keys *(separate approval)*
- [ ] One real low-value purchase and refund before opening checkout *(separate approval)*

## Maintenance, not launch blockers

- [ ] OpsFlight repair: [sql/opsflight_repair.sql](sql/opsflight_repair.sql) *(needs approval)*
- [x] Database migrations: none needed for PR #28
- [x] Vercel plan is Pro, which allows commercial use
- [ ] Neon, Upstash, Mailjet plans and monthly costs: not checked
