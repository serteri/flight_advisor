// lib/transfers/handlers.ts
//
// HTTP layer of /api/ops/flights. The route files only wire in the session and
// the database.

import { addOpsFlight, listBoard, removeOpsFlight, type TransfersDeps } from '@/lib/transfers/service';

export interface HandlerDeps extends TransfersDeps {
    getUserId: () => Promise<string | null>;
}

const json = (body: unknown, status = 200) =>
    Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

const unauthorized = () => json({ error: 'Unauthorized' }, 401);

const serverError = (context: string, error: unknown) => {
    console.error(`[ops/flights] ${context} failed`, error);
    return json({ error: 'Something went wrong. Please try again.' }, 500);
};

export function createOpsFlightHandlers(deps: HandlerDeps) {
    return {
        async list(): Promise<Response> {
            try {
                const userId = await deps.getUserId();
                if (!userId) return unauthorized();
                return json({ flights: await listBoard(deps, userId) });
            } catch (error) {
                return serverError('GET', error);
            }
        },

        async create(request: Request): Promise<Response> {
            try {
                const userId = await deps.getUserId();
                if (!userId) return unauthorized();
                // JSON only: a cross-site HTML form cannot send this content type.
                if (!request.headers.get('content-type')?.includes('application/json')) {
                    return json({ error: 'Expected application/json' }, 415);
                }
                const body: unknown = await request.json().catch(() => null);
                const result = await addOpsFlight(deps, userId, body);
                if (!result.ok) {
                    const { code, error, airports, httpStatus } = result;
                    return json({ code, error, airports }, httpStatus);
                }
                return json({ flight: result.flight }, 201);
            } catch (error) {
                return serverError('POST', error);
            }
        },

        async remove(id: string): Promise<Response> {
            try {
                const userId = await deps.getUserId();
                if (!userId) return unauthorized();
                // 404 for someone else's flight too: ids are not confirmed to exist.
                if (!(await removeOpsFlight(deps, userId, id))) return json({ error: 'Not found' }, 404);
                return json({ success: true });
            } catch (error) {
                return serverError('DELETE', error);
            }
        },
    };
}
