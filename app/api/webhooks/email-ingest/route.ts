// Retired: inbound email is not in use. Any new version needs its own secret and verified account ownership.
import { retiredRoute } from '@/lib/http/retired';

export const POST = retiredRoute('/api/webhooks/email-ingest');
