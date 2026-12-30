// Retired: it created ACTIVE trips that were never scheduled and skipped the plan limit. Use /api/trips/monitor.
import { retiredRoute } from '@/lib/http/retired';

export const POST = retiredRoute('/api/trips/inbox-parse-track');
