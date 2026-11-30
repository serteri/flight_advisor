import { opsFlightHandlers } from '@/lib/transfers/server';

export const dynamic = 'force-dynamic';

export async function GET() {
    return opsFlightHandlers.list();
}

export async function POST(request: Request) {
    return opsFlightHandlers.create(request);
}
