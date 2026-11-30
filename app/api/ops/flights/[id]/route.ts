import { opsFlightHandlers } from '@/lib/transfers/server';

export const dynamic = 'force-dynamic';

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return opsFlightHandlers.remove(id);
}
