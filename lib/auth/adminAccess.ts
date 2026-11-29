// lib/auth/adminAccess.ts
//
// The single admin rule: the account's stored email equals the lower-cased
// ADMIN_EMAIL, character for character. The account side is deliberately not
// case-folded: User.email is case-sensitive in the database, so a differently
// capitalised address is a different account. Pure (env is
// a parameter) so it can be tested; lib/auth/currentUser.ts delegates here.
// An unset ADMIN_EMAIL grants nobody access.

export function isAdminEmail(
    email: string | null | undefined,
    adminEmail: string | undefined = process.env.ADMIN_EMAIL,
): boolean {
    const admin = adminEmail?.trim().toLowerCase();
    if (!admin || !email) return false;
    return email === admin;
}
