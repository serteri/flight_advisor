import { Link } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import { DashboardNav } from "@/components/dashboard/DashboardNav";
import { DashboardUserMenu } from "@/components/dashboard/DashboardUserMenu";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { NO_INDEX } from '@/lib/seo/pageMetadata';

export const metadata = NO_INDEX;

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const t = useTranslations('Portal.nav');
    const tp = useTranslations('Portal');
    return (
        <div className="min-h-screen bg-slate-50 flex">
            <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[200] focus:rounded-lg focus:bg-slate-900 focus:px-4 focus:py-2 focus:text-white">{tp('skip')}</a>
            <aside className="w-64 shrink-0 bg-white border-r hidden md:block p-6">
                <Link href="/" className="mb-8 block text-xl font-bold text-slate-900">Flight<span className="text-sky-600">Agent</span></Link>
                <DashboardNav variant="sidebar" />
            </aside>

            <div className="flex min-w-0 flex-1 flex-col">
                <header className="flex min-h-16 flex-wrap items-center justify-between gap-2 border-b bg-white px-4 py-2 md:px-6">
                    <p className="text-lg font-semibold">
                        <Link href="/" className="md:hidden">Flight<span className="text-sky-600">Agent</span></Link>
                        <span className="hidden md:inline">{t('title')}</span>
                    </p>
                    <div className="flex items-center gap-2">
                        <LanguageSwitcher />
                        <DashboardUserMenu />
                    </div>
                </header>
                <DashboardNav variant="bar" />
                <main id="content" className="min-w-0 flex-1 p-4 md:p-6">
                    {children}
                </main>
            </div>
        </div>
    )
}
