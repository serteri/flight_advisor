# Secure trip sharing

Owners create read-only links from the trip page. Visitors open `/share#{token}` (en, tr, de), no account needed.

## Who can use it (licence)

**Internal testers only in production** (`INTERNAL_MONITORING_EMAILS`, `ADMIN_EMAIL`). AeroDataBox Terms 5.8 allow an
owner's records to be shown to people they choose, but the Basic plan is non-commercial and the provider's FAQ limits
records visible to other users to 7 days. Until the provider confirms sharing is allowed, keep it internal.
`TRIP_SHARING_PUBLIC=true` opens it; `FLIGHT_MONITORING_PUBLIC` does not. Others see no share panel.

## Security

- 256-bit random token; only its SHA-256 hash is stored, so a link is shown once and cannot be recovered.
- The token is the URL fragment, which browsers do not send to servers. The page posts it in a request body to
  `/api/share`, so it is not in request logs or `Referer` headers. The page has no trip data of its own, no site
  footer and no third-party requests.
- Ends 24 hours, 7 days, 30 days or 2 days after the last arrival from creation; the owner can change it or revoke it.
  Revoked and expired links cannot be revived. Deleting the trip or account removes them. At most 5 active per trip.
- Create, list, change and revoke are owner only (`401` signed out, `404` for anyone else).
- Unknown, expired and revoked links show the same "not found" page.
- `noindex` (header and meta), `no-referrer`, `no-store`, not in the sitemap, no analytics or experiments.
- The page is built from an explicit field list (`lib/sharing/view.ts`): no names, emails, booking reference,
  passengers, seats, cabin, prices, route label or database ids.
- Stored data only. No provider calls.

## Rollout (needs approval)

1. Create a Neon backup branch.
2. Run `docs/sql/trip_share.sql` (one new table; nothing existing changes).
3. Merge and deploy. Before step 2, the share panel would show an error.

Rollback: revert the deploy, then `docs/sql/trip_share_rollback.sql` (removes all links).

## Limitations

1. Anyone who receives the link can view it, including if it is forwarded.
2. The link is visible in the recipient's browser history and wherever it is pasted.
3. There is no record of who opened a link, and no rate limit on the page (the token is too long to guess).
4. Status is the last recorded check, not live tracking. Only monitored flights have a status.
5. Airport-local times show only when already stored; otherwise UTC, labelled "UTC: local time not available".
6. A shared link shows the whole trip, including flights added after it was created (the owner is told).
7. Turkish and German wording has not been checked by a native speaker.

## Third parties

A Content Security Policy (`next.config.mjs`) allows only this site on shared itineraries, driver links and the
sign-in confirm page. It blocks the CDN-injected analytics script and remote fonts there.
