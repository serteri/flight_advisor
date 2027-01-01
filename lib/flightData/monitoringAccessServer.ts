// Server-side answer for the signed-in caller (NextAuth or magic-link session).

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth/currentUser';
import { MONITORING_CLOSED_CODE, MONITORING_CLOSED_MESSAGE, isMonitoringOpenTo, isMonitoringPublic } from '@/lib/flightData/monitoringAccess';

export const monitoringClosedResponse = () =>
    NextResponse.json({ error: MONITORING_CLOSED_MESSAGE, code: MONITORING_CLOSED_CODE }, { status: 403 });

export async function callerMayStartMonitoring(): Promise<boolean> {
    if (isMonitoringPublic()) return true;
    const userId = await getCurrentUserId();
    if (!userId) return false;
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    return isMonitoringOpenTo(user?.email);
}
