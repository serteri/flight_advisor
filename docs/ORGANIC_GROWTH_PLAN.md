# Organic growth preparation

Audit of the 180 sitemap pages on www.flightagent.io, 1 January 2027.

## Healthy

All 180 return 200, none is noindex, each has one H1 and a description, and no
title or description is duplicated. Sitemap and hreflang cover en, tr and de.

## Fixed in this change (needs deployment)

- The home page no longer says to start by finding a flight while monitoring is closed.
- Home and pricing descriptions no longer promise monitoring while it is closed.
- `/transfers` has a canonical URL.
- The English blog index links straight to posts instead of through a redirect.

## Next, in order

1. Done: every sitemap page has a social preview image.
2. Done: organisation, site, breadcrumb and free-tool structured data.
3. Shorten titles: 119 are over 60 characters, 32 over 70.
4. Done: public tracking buttons and monitoring promises now depend on
   monitoring being open. Closed, the header offers "Explore tools" (`/tools`).
5. Blog: posts still carry 2026 content and repeated text.
6. Native-speaker review of Turkish and German.

## Search Console (needs owner access)

Add a Domain property (DNS record), or set `GOOGLE_SITE_VERIFICATION` for an
HTML-tag property. Then submit `https://www.flightagent.io/sitemap.xml`.
Start with: connection checker pages, seat maps, rescue.

## Analytics

Nothing is requested from Google until the visitor accepts. `tool_used` for
connections, rescue and seats was seen leaving the browser on 1 January 2027;
confirm it in GA4 DebugView and mark it a key event if wanted.

Content and keyword plan: [CONTENT_STRATEGY.md](CONTENT_STRATEGY.md).

## Cache retention dry run (no records deleted)

7 cached lookups; a 7-day limit would delete 2:

| Flight | Date | Fetched |
|---|---|---|
| QF549 | 2026-10-15 | 2026-10-13 |
| TK151 | 2026-11-30 | 2026-11-30 |

The other 5 are under 7 days old. Enable with `LOOKUP_CACHE_RETENTION_DAYS=7`.
