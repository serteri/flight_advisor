// lib/auth/safeRedirect.ts
//
// Accepts only same-site paths as post-login redirect targets. A leading "/" is
// not enough: "//host" and "/\host" are read by browsers as another origin, and
// tabs/newlines are stripped from URLs before parsing.

export function safeRedirectPath(raw: string | null | undefined, fallback: string): string {
    if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return fallback;
    if (/[\\\u0000-\u001f\u007f]/.test(raw)) return fallback;
    return raw;
}
