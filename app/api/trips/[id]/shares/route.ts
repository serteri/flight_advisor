// Owner-only management of a trip's read-only links.
//   GET              active links
//   POST   { expiry }              create (the token is returned once)
//   PATCH  { shareId, expiry }     change when a link ends
//   DELETE ?shareId=               revoke

import { NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/auth/currentUser';
import { prisma } from '@/lib/prisma';
import { isSharingOpenTo } from '@/lib/sharing/access';
import { createShare, listShares, revokeShare, setShareExpiry, type ShareDb } from '@/lib/sharing/shares';

type Context = { params: Promise<{ id: string }> };
const db = prisma as unknown as ShareDb;

async function handle(context: Context, action: (tripId: string, userId: string) => Promise<{ ok: boolean; status?: number; error?: string }>, testersOnly = true) {
    const userId = await getCurrentUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    try {
        if (testersOnly) {
            const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
            if (!isSharingOpenTo(user?.email)) return NextResponse.json({ error: 'Sharing is not available yet' }, { status: 403 });
        }
        const { ok, status, error, ...body } = await action((await context.params).id, userId);
        return NextResponse.json(ok ? body : { error }, { status: ok ? 200 : status, headers: { 'Cache-Control': 'private, no-store' } });
    } catch (cause) {
        console.error('[TripShare] request failed:', cause instanceof Error ? cause.message.split('\n').pop() : cause);
        return NextResponse.json({ error: 'Sharing is not available right now' }, { status: 500 });
    }
}

const json = (request: Request) => request.json().catch(() => ({})) as Promise<{ expiry?: unknown; shareId?: unknown }>;

export async function GET(_request: Request, context: Context) {
    return handle(context, (tripId, userId) => listShares(db, tripId, userId));
}

export async function POST(request: Request, context: Context) {
    const body = await json(request);
    return handle(context, (tripId, userId) => createShare(db, tripId, userId, body?.expiry));
}

export async function PATCH(request: Request, context: Context) {
    const body = await json(request);
    return handle(context, (tripId, userId) => setShareExpiry(db, tripId, userId, String(body?.shareId ?? ''), body?.expiry));
}

export async function DELETE(request: Request, context: Context) {
    const shareId = new URL(request.url).searchParams.get('shareId') ?? '';
    // Revoking only ever reduces what is visible, so it is open to every owner.
    return handle(context, (tripId, userId) => revokeShare(db, tripId, userId, shareId), false);
}
