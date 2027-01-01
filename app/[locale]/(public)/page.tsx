import { ArrowRight, Armchair, BellRing, CheckCircle2, CircleDollarSign, LifeBuoy, Route, Car } from "lucide-react";
import { Link } from "@/i18n/routing";
import { HeroSearchForm } from "@/components/home/HeroSearchForm";
import { MonitoringClosedNotice } from "@/components/home/MonitoringClosedNotice";
import { isMonitoringPublic } from "@/lib/flightData/monitoringAccess";
import { MonitoringDemo } from "@/components/home/MonitoringDemo";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { localizedMetadata } from "@/lib/seo/pageMetadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
    const { locale } = await params;
    const t = await getTranslations({ locale, namespace: "Home" });
    return localizedMetadata(locale, "/", t("metaTitle"), t(isMonitoringPublic() ? "metaDescription" : "metaDescriptionClosed"));
}

const TOOLS = [
    { key: "connections", href: "/connections", icon: Route, tone: "bg-sky-50 text-sky-700" },
    { key: "rescue", href: "/rescue", icon: LifeBuoy, tone: "bg-amber-50 text-amber-700" },
    { key: "seats", href: "/seats", icon: Armchair, tone: "bg-emerald-50 text-emerald-700" },
    { key: "compensation", href: "/#compensation", icon: CircleDollarSign, tone: "bg-violet-50 text-violet-700" },
] as const;

const STAGES = [
    { key: "before", links: [["connections", "/connections"], ["seats", "/seats"]] },
    { key: "during", links: [["track", "/#track"], ["rescue", "/rescue"]] },
    { key: "after", links: [["compensation", "/#compensation"], ["trips", "/dashboard/guardian"]] },
] as const;

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    setRequestLocale(locale);
    const t = await getTranslations("Home");
    const closed = await getTranslations("Closed");
    const open = isMonitoringPublic();
    // While monitoring is closed, nothing here links to it or describes it as available.
    const stages = STAGES.map(({ key, links }) => ({ key, links: links.filter(([label]) => open || (label !== "track" && label !== "trips")) }));

    return (
        <div className="flex flex-col">
            <section id="track" className="scroll-mt-24 bg-gradient-to-b from-emerald-50 via-white to-sky-50 pb-10 pt-6 lg:pt-10">
                <div className="container mx-auto grid max-w-6xl items-start gap-8 px-4 md:px-6 lg:grid-cols-2 lg:gap-12">
                    <div className="space-y-4 lg:pt-8">
                        <p className="text-sm font-semibold text-emerald-700">{t("eyebrow")}</p>
                        <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-4xl lg:text-[2.6rem]">
                            {t("title")}{" "}
                            <span className="bg-gradient-to-r from-emerald-600 to-sky-600 bg-clip-text text-transparent">{t("titleHighlight")}</span>
                        </h1>
                        <p className="max-w-xl text-lg leading-relaxed text-slate-600">{open ? t("subtitle") : closed("homeSubtitle")}</p>
                        {open && <p className="text-sm text-slate-600">{t("searchHint")}</p>}
                    </div>
                    {open ? <HeroSearchForm /> : <MonitoringClosedNotice />}
                </div>

                <nav aria-label={t("toolsLabel")} className="container mx-auto mt-8 max-w-6xl px-4 md:px-6">
                    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {TOOLS.map(({ key, href, icon: Icon, tone }) => (
                            <li key={key}>
                                <Link href={href} className="flex h-full gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-sky-300 hover:shadow-md">
                                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}>
                                        <Icon className="h-5 w-5" aria-hidden="true" />
                                    </span>
                                    <span>
                                        <span className="block font-bold text-slate-900">{t(`tools.${key}.title`)}</span>
                                        <span className="block text-sm text-slate-600">{t(`tools.${key}.desc`)}</span>
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </nav>
            </section>

            {open && (
            <section className="border-t border-slate-200 bg-white py-12">
                <div className="container mx-auto grid max-w-6xl items-center gap-8 px-4 md:px-6 lg:grid-cols-2">
                    <div className="space-y-4">
                        <h2 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
                            <BellRing className="h-6 w-6 text-sky-600" aria-hidden="true" />
                            {t("monitoring.title")}
                        </h2>
                        <p className="text-slate-600">{t("monitoring.desc")}</p>
                        <ul className="space-y-2 text-sm text-slate-700">
                            {(["schedule", "email", "limits"] as const).map((key) => (
                                <li key={key} className="flex gap-2">
                                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                                    {t(`monitoring.${key}`)}
                                </li>
                            ))}
                        </ul>
                    </div>
                    <MonitoringDemo />
                </div>
            </section>
            )}

            <section className="border-t border-slate-200 bg-slate-50 py-12">
                <div className="container mx-auto max-w-6xl px-4 md:px-6">
                    <h2 className="text-2xl font-bold text-slate-900">{t("journey.title")}</h2>
                    <ol className="mt-6 grid gap-4 md:grid-cols-3">
                        {stages.map(({ key, links }) => (
                            <li key={key} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5">
                                <h3 className="font-bold text-slate-900">{t(`journey.${key}.title`)}</h3>
                                <p className="mt-2 flex-1 text-sm text-slate-600">{!open && key !== "before" ? closed(`${key}Desc`) : t(`journey.${key}.desc`)}</p>
                                <ul className="mt-4 space-y-1">
                                    {links.map(([label, href]) => (
                                        <li key={label}>
                                            <Link href={href} className="inline-flex items-center gap-1 text-sm font-semibold text-sky-700 hover:underline">
                                                {t(`journey.links.${label}`)} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            </li>
                        ))}
                    </ol>
                </div>
            </section>

            <section id="compensation" className="scroll-mt-24 border-t border-slate-200 bg-white py-12">
                <div className="container mx-auto max-w-4xl space-y-3 px-4 md:px-6">
                    <h2 className="text-2xl font-bold text-slate-900">{t("compensation.title")}</h2>
                    <p className="text-slate-600">{t("compensation.scope")}</p>
                    <p className="text-slate-600">{t("compensation.amounts")}</p>
                    <p className="text-slate-600">{open ? t("compensation.how") : closed("compensationHow")}</p>
                    <p className="text-sm text-slate-500">{t("compensation.caveat")}</p>
                    <Link href={open ? "/dashboard/guardian" : "/rescue"} className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline">
                        {open ? t("compensation.cta") : t("journey.links.rescue")} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                </div>
            </section>

            {open && (
            <section className="bg-slate-900 py-10 text-white">
                <div className="container mx-auto flex max-w-6xl flex-col gap-4 px-4 md:flex-row md:items-center md:justify-between md:px-6">
                    <div className="flex gap-3">
                        <Car className="mt-1 h-6 w-6 shrink-0 text-emerald-300" aria-hidden="true" />
                        <div>
                            <h2 className="text-xl font-bold">{t("operators.title")}</h2>
                            <p className="max-w-2xl text-sm text-slate-300">{t("operators.desc")}</p>
                        </div>
                    </div>
                    <Link href="/transfers" className="shrink-0 rounded-xl bg-white px-5 py-3 text-center font-semibold text-slate-900 hover:bg-slate-100">
                        {t("operators.cta")}
                    </Link>
                </div>
            </section>
            )}
        </div>
    );
}
