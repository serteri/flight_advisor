# Keyword research and content strategy

1 January 2027. **No search volume or difficulty figures are behind this.** They
need a keyword tool, or Search Console data once the property exists. Themes come
from what the site already does well and a manual look at search results.

## Who we write for

Travellers between Australia and Türkiye or Europe, in English and Turkish.

## Priorities

| # | Theme | Example searches | Pages | Competition seen | Work |
|---|---|---|---|---|---|
| 1 | Is my connection long enough? | "is 90 minutes enough layover in Istanbul / Dubai / Singapore" | `/connections/[airport]` | Forums and blogs with conflicting figures | Answer the question in the first lines of IST, DXB, SIN, DOH pages; link official airport sources |
| 2 | Seat maps for specific aircraft | "Qantas 787-9 best economy seats" | `/seats/[slug]` | Strong, established seat-map sites | Only maps checked against the airline; add "which seats to pick and why" |
| 3 | Australia to Europe delay rights | "EU261 from Australia via Dubai" | new guide, `/rescue` | Claim companies | One honest guide: when EU261/UK261 applies and when it does not |
| 4 | Turkish passenger rights | "SHY-YOLCU rötar tazminatı" | new Turkish guide | Claim companies | Write only from the regulation text; the site covers only EU261/UK261 today |
| 5 | Disrupted right now | "flight cancelled what should I do" | `/rescue` | Very strong | Keep accurate; do not invest yet |

Start with 1: the tool already answers the question, the pages exist and the
results we saw disagree with each other.

## First eight weeks

| Weeks | Deliverable |
|---|---|
| 1-2 | Improve IST, DXB, SIN and DOH connection pages (English and Turkish) |
| 3-4 | Australia to Europe rights guide, sourced from the regulation |
| 5-6 | Verify and expand the Qantas, Turkish, Emirates and Qatar seat maps |
| 7-8 | Turkish passenger rights guide, after checking the regulation text |

Then choose the next eight weeks from Search Console queries.

## Rules

- Every figure has a source on the page, or is labelled as our estimate.
- No promise of monitoring while it is closed, and no guaranteed compensation.
- One improved page beats several generated ones.
- A native speaker reviews Turkish and German.

## Measure

Search Console: impressions, clicks and position per page, every two weeks.
GA4: `tool_used` per landing page. Only visitors who accept analytics are counted.

## Search Console setup (owner)

No property for flightagent.io exists yet.

1. Search Console, "Add property", type **Domain**, enter `flightagent.io`.
2. Add the TXT record it shows at the DNS provider, then press Verify.
3. Sitemaps: submit `https://www.flightagent.io/sitemap.xml`.
4. URL inspection: request indexing for `/tools`, `/connections/ist`, `/connections/sin`.
