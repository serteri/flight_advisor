// app/api/ops/flights/[id]/route.ts - DELETE one of the signed-in operator's guest flights.

import { NextResponse } from 'next/server';
import { handleDelete } from '@/lib/ops/api';
import { opsDeps } from '@/lib/ops/deps';

export const dynamic = 'force-dynamic';

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const r = await handleDelete(opsDeps, id);
    return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'no-store' } });
}
