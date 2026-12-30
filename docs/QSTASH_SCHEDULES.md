# QStash schedules

Configuration recorded on 2026-12-30, before two schedules were removed. No credentials are stored here.

| scheduleId | cron (UTC) | POST destination | retries | body | state |
|---|---|---|---|---|---|
| `flightagent-publish-due` | `0 3 * * *` | `https://www.flightagent.io/api/guardian/publish-due` | 3 | none | **kept** (primary Guardian job) |
| `ops-publish-due-daily` | `40 3 * * *` | `https://flightagent.io/api/ops/flights/publish-due` | 3 | none | **kept**, unchanged |
| `scd_72D6ot2XsF9uRkFqeX4hrKW5Fwzt` | `0 3 * * *` | `https://www.flightagent.io/api/guardian/publish-due` | 3 | none | removed: duplicate of the primary |
| `flightagent-ops-refresh` | `0 3 * * *` | `https://flightagent.io/api/ops/refresh` | 3 | `{"sweep":true}` | removed: the route is not on `main` (404 daily) |

All four had one header, `Content-Type: application/json`, and no callback, delay or queue.

## Recovery

Load `QSTASH_TOKEN` and `QSTASH_URL` in PowerShell first. A recreated duplicate gets the id given here.

Duplicate Guardian schedule (not recommended: it runs the same job twice):

```powershell
curl.exe -X POST "$env:QSTASH_URL/v2/schedules/https://www.flightagent.io/api/guardian/publish-due" -H "Authorization: Bearer $env:QSTASH_TOKEN" -H "Upstash-Cron: 0 3 * * *" -H "Upstash-Retries: 3" -H "Upstash-Schedule-Id: scd_72D6ot2XsF9uRkFqeX4hrKW5Fwzt" -H "Content-Type: application/json"
```

Ops refresh schedule, only useful if branch `transfers-ops-phase-1` (which adds `/api/ops/refresh`) is ever merged. That branch has `scripts/setup-ops-refresh-schedule.ts --apply`, or:

```powershell
curl.exe -X POST "$env:QSTASH_URL/v2/schedules/https://flightagent.io/api/ops/refresh" -H "Authorization: Bearer $env:QSTASH_TOKEN" -H "Upstash-Cron: 0 3 * * *" -H "Upstash-Retries: 3" -H "Upstash-Schedule-Id: flightagent-ops-refresh" -H "Content-Type: application/json" -d '{\"sweep\":true}'
```
