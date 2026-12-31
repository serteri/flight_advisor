# Sprint 4 plan: launch blockers and the three tools

Status: implementation on branch sprint-4-commercial-readiness (not merged). PR #25 (cancellation and non-payment) is live.
Deadline: Day 1 was 30 December 2026. Go/no-go is Day 14, 12 January 2027; release is Day 15,
13 January.

## Launch blockers (from the audit's release criteria)

| # | Work | Done when |
|---|---|---|
| B1 | Billing correctness: the renewal date is read from the wrong field (webhook and both manual sync routes), so it falls back to "now + 7 days"; `invoice.paid` reads a field the current Stripe API moved. Rehearse payment, renewal failure and cancellation with test clocks on an isolated database. | Each case leaves the right plan, status and renewal date. Otherwise checkout stays off. |
| B2 | Contact address on `/privacy` and `/terms` (none today). Account deletion checked for every sign-in type. | Both work live. |
| B3 | Dependencies: `npm audit --omit=dev` shows 9 high and 5 moderate; reachability not yet assessed. | No high issue reachable at runtime. |
| B4 | Search basics: homepage has no canonical; unique title and canonical per indexable page; sitemap accepted in Search Console. | A crawl shows none missing or redirecting. |
| B5 | Funnel events: helpers exist in `lib/analytics/events.ts`, nothing calls them. Lookup, trip added, trip confirmed, sign-up, pricing interest; after consent, no personal data. | All five visible in GA4. |
| B6 | Monitoring evidence: 10 real trips end to end, quota headroom of twice the expected month, alert at 70%. | Every check within 30 minutes, one email per material change. |
| B7 | Mobile homepage performance. | PageSpeed 75 or better, no poor Core Web Vital. |
| B8 | No placeholder or unbuilt feature on any public page. | Checked page by page. |

## Connections, Rescue and Seat Maps

| Item | State today | Sprint 4 work |
|---|---|---|
| RSC-01 authoritative links | Open | Official regulator link and review date for every jurisdiction |
| RSC-03 claim wording | Done | None |
| RSC-04 Turkish rules | Caveat in place | Keep; claim no Turkish eligibility |
| SEAT-01 Qantas 787-9 widths | Done | None |
| SEAT-02 sources per map | Disclaimer corrected; sources mostly missing | Source and checked date where verified; "not yet checked" elsewhere |
| SEAT-04 small seats on phones | Open (24 px seats, 10 px text) | Larger targets or zoom |
| CON-01 airport sources | Open | Source link and "last reviewed" for the top 10 hubs |
| Turkish and German | All three tools are English only | Translate the interface and Rescue guidance |

## Minor fixes

- Turkish overview: English and mixed text ("Booked Trips", "Booked Trip Ekle", "disruption",
  "alert history").
- German: "hinzufuegen" to "hinzufügen".
- Completed trip page: the two "last successful check" panels must agree and must not count an
  unverified attempt; do not say monitoring is planned after it has ended.

## Schedule

| Dates | Work | Exit check |
|---|---|---|
| 1–2 Jan | B1; start collecting trips for B6 | Rehearsal passes |
| 3 Jan | B2, B3 | Live contact address, audit reviewed |
| 4–5 Jan | B4, B5 | Canonicals and events verified |
| 6–7 Jan | RSC-01, SEAT-02, SEAT-04 | Links and sources shown; usable on a phone |
| 8–9 Jan | CON-01, tool translations, minor fixes | `/tr` and `/de` tools readable |
| 10 Jan | B7, B8 | Measured on the live site |
| 11 Jan | Production rehearsal with real flights | Alert emails received |
| 12 Jan | Buffer and go/no-go | Release criteria |

Each block ships as its own pull request, with approval before merge and deploy.

If time runs short, cut in this order: tool translations beyond Rescue, CON-01, SEAT-04.
No launch blocker is cut.

## Deferred

RSC-02 (Australian option, needs a legal check), SEAT-03 (further variant coverage), translated
airport tips and blog, new features, Stripe live mode, enabling checkout, AeroDataBox upgrade,
secret rotation, the OpsFlight repair, deleting recovery branches.

## Needed from the owner

1. The public contact address (by 3 January).
2. Upcoming real flights to monitor (now; the evidence takes days to build).
3. Search Console and GA4 access in your browser (by 4 January).
