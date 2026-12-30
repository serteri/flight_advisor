// Retired: it created ACTIVE trips that were never scheduled for monitoring. Use /api/trips/monitor.
import { retiredRoute } from '@/lib/http/retired';

export const POST = retiredRoute('/api/inspector/book-and-track');
