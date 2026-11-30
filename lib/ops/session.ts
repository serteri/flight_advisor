// lib/ops/session.ts
//
// Who is calling: the NextAuth session, or the signed magic-link cookie the rest
// of the app also accepts. Returns the user id or null; never throws.

import { cookies } from 'next/headers';
import { auth } from '@/auth';
import { AUTH_SESSION_COOKIE, verifySessionCookieValue } from '@/lib/auth/magicLinkSession';

export async function getOpsUserId(): Promise<string | null> {
    try {
        const session = await auth();
        if (session?.user?.id) return session.user.id;
    } catch {
        // fall through to the magic-link cookie
    }
    try {
        const store = await cookies();
        return verifySessionCookieValue(store.get(AUTH_SESSION_COOKIE)?.value);
    } catch {
        return null;
    }
}
