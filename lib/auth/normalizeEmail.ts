// lib/auth/normalizeEmail.ts
//
// The one spelling an email address is stored and looked up under.

export const normalizeEmail = (email: string): string => email.trim().toLowerCase();

/**
 * Spellings to try, in order, at password login. Accounts created before
 * addresses were normalized may be stored with capitals, so the typed spelling
 * is a fallback - never for an admin address, where it would let a look-alike
 * account sign in.
 */
export function loginEmailCandidates(typed: string, isAdminAddress: (email: string) => boolean): string[] {
    const normalized = normalizeEmail(typed);
    const asTyped = typed.trim();
    return asTyped === normalized || isAdminAddress(normalized) ? [normalized] : [normalized, asTyped];
}
