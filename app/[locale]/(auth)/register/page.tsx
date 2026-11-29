// Password signup is disabled: it created accounts for addresses nobody had
// proven they own (account pre-hijacking, admin look-alikes). New users sign up
// with Google or an emailed link, both of which prove ownership. Existing
// password accounts still sign in on /login.

import { signIn } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Link, routing } from "@/i18n/routing";
import { getTranslations, setRequestLocale } from "next-intl/server";

export default async function RegisterPage({ params }: { params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    setRequestLocale(locale);
    const t = await getTranslations("Auth");
    const dashboard = locale === routing.defaultLocale ? "/dashboard" : `/${locale}/dashboard`;

    return (
        <div className="flex flex-col items-center justify-center min-h-[80vh] p-4">
            <div className="w-full max-w-md space-y-6 bg-white p-8 rounded-3xl shadow-2xl ring-1 ring-slate-900/5">
                <div className="text-center space-y-2">
                    <h1 className="text-3xl font-bold tracking-tight text-slate-900">{t("registerTitle")}</h1>
                    <p className="text-slate-500">{t("registerSubtitle")}</p>
                </div>

                <form
                    action={async () => {
                        "use server"
                        await signIn("google", { redirectTo: dashboard })
                    }}
                >
                    <Button type="submit" className="w-full h-11">{t("signInWithGoogle")}</Button>
                </form>

                <Link href="/magic-login" className="block text-center text-sm font-semibold text-blue-600 hover:text-blue-500">
                    {t("emailLink")}
                </Link>

                <div className="text-center text-sm">
                    <span className="text-slate-500">{t("alreadyHaveAccount")} </span>
                    <Link href="/login" className="font-semibold text-blue-600 hover:text-blue-500">{t("signIn")}</Link>
                </div>

                <div className="text-center">
                    <Link href="/" className="text-sm text-slate-400 hover:text-slate-600">← {t("backToHome")}</Link>
                </div>
            </div>
        </div>
    );
}
