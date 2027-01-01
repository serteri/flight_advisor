// The fixed set of social preview images. Fixed on purpose: a route that drew any
// text from its URL would let anyone put words under the FlightAgent name.

export const CARDS = ['default', 'connections', 'rescue', 'seats', 'blog'] as const;
export type Card = (typeof CARDS)[number];
export const CARD_SIZE = { width: 1200, height: 630 };

export function cardFor(path: string): Card {
    return CARDS.find((card) => card !== 'default' && (path === `/${card}` || path.startsWith(`/${card}/`))) ?? 'default';
}

export function cardImage(locale: string, path: string) {
    const language = locale === 'tr' || locale === 'de' ? locale : 'en';
    return { url: `/og/${cardFor(path)}-${language}.png`, ...CARD_SIZE };
}
