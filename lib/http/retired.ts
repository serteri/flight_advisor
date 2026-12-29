// lib/http/retired.ts
//
// Handler for endpoints that have been switched off. They answer 410 and do
// nothing else: no auth, no body parsing, no database. The log line shows
// whether anything still calls them; delete the route once it stays silent.

import { NextResponse } from 'next/server';

export function retiredRoute(name: string) {
    return async function retired() {
        console.warn(`[RetiredRoute] ${name} was called`);
        return NextResponse.json({ error: 'This endpoint has been retired' }, { status: 410 });
    };
}
