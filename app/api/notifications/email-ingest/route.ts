// Retired: alias of the retired email-ingest webhook.
import { retiredRoute } from '@/lib/http/retired';

export const POST = retiredRoute('/api/notifications/email-ingest');
