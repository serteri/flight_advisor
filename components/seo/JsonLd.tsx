export function JsonLd({ data }: { data: object }) {
    // "<" is escaped so no string in the data can close the script element.
    return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
