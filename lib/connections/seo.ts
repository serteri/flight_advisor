import type { Metadata } from 'next';

const SITE = 'https://www.flightagent.io';

// The pages are English only, so every locale prefix points at the bare URL.
export function connectionsMetadata(path: string, title: string, description: string): Metadata {
    const url = `${SITE}${path}`;
    return {
        title,
        description,
        alternates: { canonical: url },
        openGraph: { title, description, url, type: 'website' },
    };
}
