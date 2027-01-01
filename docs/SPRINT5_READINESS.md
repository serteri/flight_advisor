# Sprint 5 readiness (written 1 January 2027; go/no-go 12 January)

Organic growth (free tools, free plan) and taking payments are two separate
decisions. Neither needs the other to start.

## Organic growth readiness

| Item | State |
|---|---|
| **Flight data licence** | **Open, blocker.** See below. |
| Monitoring evidence (10 trips) | EK415 running; nine prepared below, not created |
| Public support address | Waiting for the owner |
| Search Console and sitemap | Prepared below; needs owner access |
| Five GA4 events | Code in place; not verified in GA4 (needs access) |
| Translations of Rescue, Connections, Seat Maps | Done on this branch; not reviewed by a native speaker |

## Payment readiness (paid checkout stays off)

| Item | State |
|---|---|
| Subscription lifecycle in Stripe test mode | Rehearsed on an isolated database: trial, first payment, failed renewal, recovery, cancellation, declined first payment, account deletion |
| `invoice.paid`, `invoice.payment_failed` | Handled in code, **not enabled** on the Stripe test webhook (needs approval) |
| Failed renewal | Pro continues while Stripe retries. Set Stripe to cancel after the last retry, and turn on its failed-payment email |
| Licence, hosting plan, support address | Must be settled before the first charge |
| Live mode | Not started |

## Mobile performance

PageSpeed Insights, live homepage, 1 January 18:45 Brisbane (after the deploy):
**Performance 97**, Accessibility 96, Best Practices 100, SEO 100. FCP 1.8 s, LCP 1.8 s,
blocking time 130 ms, layout shift 0.001. Lab figures only: too few visitors yet for
real-user data. Open: one colour-contrast warning.

## AeroDataBox licence and cost

Sources, read 1 January 2027: [pricing](https://aerodatabox.com/pricing),
[terms](https://aerodatabox.com/terms) (last updated 11 October 2026),
[terms update](https://aerodatabox.com/2026-09-terms-update),
[API.Market listing](https://api.market/store/aedbx/aerodatabox).

- **Free and trial plans do not allow commercial use** (terms 5.3). The free plan
  is 400 units and requires attribution (5.4).
- Cheapest commercial plan on RapidAPI, which the app uses: **Pro, US$8 a month,
  5,000 units**, attribution optional. Direct plans start at US$19 for 40,000.
- Provider content may be kept 7 days by default (5.5), with exceptions in 5.8
  for, among others, user records and delivered outputs. The app keeps trip times
  and statuses for as long as the trip exists. Whether that fits 5.8 has not been
  decided; the owner should read 5.8.
- Showing flight details to the traveller is allowed. Reselling or passing on the
  data is not; business customers receiving derived data need the Mega plan.
- Only the first half of the terms was read (through article 6).

**To do:** check in RapidAPI which plan the key is on. If it is the free one,
upgrade to Pro before promoting the site (needs approval). The app's quota counter
assumes 600 units, which matches no published plan: set
`AERODATABOX_MONTHLY_QUOTA` to the real allowance (needs approval).

**Units:** 2 per call, about 6 calls a trip, at most 8. Pro covers roughly 300 to
400 monitored trips a month, less lookups.

**Other running costs** were not verified: Vercel, Neon, Upstash, Mailjet, domain.
Read them from each dashboard. Vercel's Hobby plan is for non-commercial use, so
confirm the plan before charging or advertising.

## Flight tests: nine remaining (do not create without approval)

Rules and pass criteria: [SPRINT4_LIVE_MONITORING_TEST.md](SPRINT4_LIVE_MONITORING_TEST.md).
Public flights only, never described as a booking. Add all by 5 January.
Flights are candidates: confirm each with the site's lookup when adding.

| Departs | Flight | Mailbox |
|---|---|---|
| 6 Jan | QF504, BA15 | `+t08`, `+t02` |
| 7 Jan | LH400, AF1680, TK1980 | `+t03`, `+t09`, `+t04` |
| 8 Jan | QF1, SQ221, UA900, NH106 | `+t01`, `+t06`, `+t07`, `+t10` |

About 110 to 145 units. The owner opens the nine confirmation emails.

## Search Console

1. Add a Domain property for `flightagent.io`; verify with the DNS TXT record in Cloudflare.
2. After this branch is deployed, submit `https://www.flightagent.io/sitemap.xml`.
3. Inspect `/`, `/pricing`, `/rescue`, `/tr/rescue`, one hub and one seat map.
4. A week later, check Pages for duplicates without a canonical and for excluded URLs.

## GA4: five events

Test in a private window, accept analytics, watch GA4 DebugView or Realtime.

| Event | Trigger |
|---|---|
| `flight_lookup` | Find a flight on the home page or dashboard. Sent only when a flight is found |
| `trip_added` | Add the trip |
| `sign_up` | Open a confirmation link with a new address, then load a page |
| `trip_confirmed` | Same link, for the pending trip |
| `pricing_interest` | Open `/pricing` (`view`); press upgrade (`upgrade_click`) |

Repeat once declining analytics: nothing may be sent. Afterwards mark the five as
key events. These steps create test accounts and trips, so they need approval.

## SEO pages and opportunities

Existing: home, pricing, about, blog (6 posts in 3 languages), transfers,
connections with hub guides, rescue, seat maps with one page per aircraft.

Fix first:
- Blog titles and addresses still say 2026. Update titles and text; keep addresses.
- Five blog posts share long appended boilerplate, which search engines may treat
  as duplicate. Trim it before adding posts.

Then, one page at a time, only where there is something specific to say:

| Priority | Page | Why |
|---|---|---|
| 1 | Flight cancelled: what to do (EU261, UK261) | Feeds Rescue; urgent searches |
| 2 | Missed connection on one ticket or two | Feeds Rescue and Connections |
| 3 | EU261 for travellers from Australia | Matches the blog audience and compensation check |
| 4 | Self-transfer at Dubai, Singapore, Doha | Extends existing hub pages |
| 5 | Turkish passenger rights (SHY-Passenger), in Turkish | Little competition expected; unmeasured |

No search-volume data was used. Revisit with Search Console data after a month.

## Separate task: OpsFlight repair (needs approval, not run)

[sql/opsflight_repair.sql](sql/opsflight_repair.sql): adds one enum value and
relaxes two columns; no column dropped, no row changed. Before running: create a
Neon recovery branch, record the table's current definition, run the enum
statement on its own, then the rest, and compare. An added enum value cannot be
removed; the branch is the way back.

## Approvals and inputs needed

1. AeroDataBox: which plan; approval to upgrade if free.
2. Approval to create the nine test trips.
3. Approval to enable the two invoice events on the Stripe test webhook.
4. The public support email address.
5. Search Console and GA4 access.
