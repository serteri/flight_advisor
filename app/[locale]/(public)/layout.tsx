import Navbar from "@/components/Navbar";
import { useTranslations } from "next-intl";

export default function PublicLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const t = useTranslations("Portal");
    return (
        <div className="min-h-screen flex flex-col bg-slate-50">
            <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[200] focus:rounded-lg focus:bg-slate-900 focus:px-4 focus:py-2 focus:text-white">{t("skip")}</a>
            <Navbar />
            <main id="content" className="flex-1 pt-20">
                {children}
            </main>
        </div>
    )
}
