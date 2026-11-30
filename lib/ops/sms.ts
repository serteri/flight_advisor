// lib/ops/sms.ts
//
// Optional SMS to the driver through Twilio. Every way this can not send is a
// named result, never an exception: a missing or broken SMS setup must not
// stop the email alert next to it.
//
//   Env: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and one of TWILIO_FROM_NUMBER /
//        TWILIO_MESSAGING_SERVICE_SID.
//   Real messages only from Vercel production (or OPS_SMS_FORCE_LIVE=true), the
//   same rule as email, so previews and local runs never text a real phone.
//   Twilio needs E.164 numbers; "0400 000 000" cannot be sent without a country
//   code and is skipped, not guessed.

export type SmsOutcome =
    | 'SENT'
    | 'MOCKED'                  // not production: logged only
    | 'SKIPPED_NO_NUMBER'
    | 'SKIPPED_INVALID_NUMBER'
    | 'SKIPPED_NOT_CONFIGURED'
    | 'FAILED';

export interface SmsResult { outcome: SmsOutcome; error?: string }

/** "+61 400 000 000" → "+61400000000"; null when it is not an international number Twilio accepts. */
export function toE164(raw: string | null | undefined): string | null {
    if (!raw) return null;
    const cleaned = raw.trim().replace(/[\s().-]/g, '');
    return /^\+[1-9]\d{7,14}$/.test(cleaned) ? cleaned : null;
}

export const isSmsLiveAllowed = (env: Record<string, string | undefined> = process.env): boolean =>
    env.VERCEL_ENV === 'production' || env.OPS_SMS_FORCE_LIVE === 'true';

export interface TwilioLike { messages: { create(args: Record<string, string>): Promise<{ sid?: string }> } }
export type TwilioFactory = (sid: string, token: string) => Promise<TwilioLike>;

// The SDK is loaded when first used, never at import time (next build imports every route).
const realFactory: TwilioFactory = async (sid, token) => {
    const { default: twilio } = await import('twilio');
    return twilio(sid, token) as unknown as TwilioLike;
};

export async function sendOpsSms(
    to: string | null | undefined,
    body: string,
    env: Record<string, string | undefined> = process.env,
    factory: TwilioFactory = realFactory,
): Promise<SmsResult> {
    if (!to?.trim()) return { outcome: 'SKIPPED_NO_NUMBER' };
    const number = toE164(to);
    if (!number) {
        console.warn('[OpsSms] driver phone is not in international format (+...) - SMS skipped');
        return { outcome: 'SKIPPED_INVALID_NUMBER' };
    }

    const sid = env.TWILIO_ACCOUNT_SID?.trim();
    const token = env.TWILIO_AUTH_TOKEN?.trim();
    const from = env.TWILIO_FROM_NUMBER?.trim();
    const service = env.TWILIO_MESSAGING_SERVICE_SID?.trim();
    if (!sid || !token || !(from || service)) {
        console.log('[OpsSms] Twilio is not configured - SMS skipped');
        return { outcome: 'SKIPPED_NOT_CONFIGURED' };
    }

    if (!isSmsLiveAllowed(env)) {
        console.log(`[OpsSms] MOCK (not Vercel production): SMS to ***${number.slice(-3)} not sent`);
        return { outcome: 'MOCKED' };
    }

    try {
        const client = await factory(sid, token);
        await client.messages.create({ to: number, body, ...(service ? { messagingServiceSid: service } : { from: from! }) });
        return { outcome: 'SENT' };
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[OpsSms] Twilio send failed for ***${number.slice(-3)}: ${message}`);
        return { outcome: 'FAILED', error: message.slice(0, 200) };
    }
}
