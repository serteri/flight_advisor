// Shared layout of /privacy and /terms. The text is English only.

import { SUPPORT_EMAIL } from '@/lib/config/site';

export interface LegalSection {
    title: string;
    body?: string[];
    items?: string[];
    subsections?: Omit<LegalSection, 'subsections'>[];
}

function Blocks({ body, items }: Pick<LegalSection, 'body' | 'items'>) {
    return (
        <>
            {body?.map((p) => <p key={p} className="mt-3 leading-relaxed text-slate-700">{p}</p>)}
            {items && (
                <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-slate-700">
                    {items.map((item) => <li key={item}>{item}</li>)}
                </ul>
            )}
        </>
    );
}

export function ContactEmail() {
    if (!SUPPORT_EMAIL) {
        return <mark className="rounded bg-amber-100 px-1 font-semibold text-amber-900">[contact email to be added]</mark>;
    }
    return <a className="font-semibold text-sky-700 underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>;
}

export function LegalPage({ title, updated, intro, sections }: {
    title: string;
    updated: string;
    intro: string;
    sections: LegalSection[];
}) {
    return (
        <article lang="en" className="mx-auto max-w-3xl px-4 py-12 md:px-6">
            <h1 className="text-3xl font-bold text-slate-900">{title}</h1>
            <p className="mt-2 text-sm text-slate-500">Last updated: {updated}</p>
            <p className="mt-4 leading-relaxed text-slate-700">{intro}</p>
            {sections.map((section) => (
                <section key={section.title} className="mt-8">
                    <h2 className="text-xl font-bold text-slate-900">{section.title}</h2>
                    <Blocks body={section.body} items={section.items} />
                    {section.subsections?.map((sub) => (
                        <div key={sub.title} className="mt-5">
                            <h3 className="font-bold text-slate-900">{sub.title}</h3>
                            <Blocks body={sub.body} items={sub.items} />
                        </div>
                    ))}
                </section>
            ))}
            <section className="mt-8">
                <h2 className="text-xl font-bold text-slate-900">Contact</h2>
                <p className="mt-3 leading-relaxed text-slate-700">Questions or requests: <ContactEmail /></p>
            </section>
        </article>
    );
}
