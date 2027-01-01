import { ImageResponse } from 'next/og';
import de from '@/messages/de.json';
import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { CARD_SIZE, CARDS, type Card } from '@/lib/seo/socialCards';

const MESSAGES = { en, tr, de };
const LANGUAGES = ['en', 'tr', 'de'] as const;

export const dynamicParams = false;

export function generateStaticParams() {
    return CARDS.flatMap((card) => LANGUAGES.map((l) => ({ card: `${card}-${l}.png` })));
}

function textFor(card: Card, m: typeof en) {
    if (card === 'blog') return { title: m.BlogPage.title, subtitle: m.BlogPage.subtitle };
    if (card === 'default') return { title: m.Closed.toolsTitle, subtitle: m.Closed.toolsIntro };
    return { title: m.Home.tools[card].title, subtitle: m.Home.tools[card].desc };
}

export async function GET(_request: Request, { params }: { params: Promise<{ card: string }> }) {
    const [card, language] = (await params).card.replace(/\.png$/, '').split('-') as [Card, (typeof LANGUAGES)[number]];
    const { title, subtitle } = textFor(card, MESSAGES[language] as typeof en);

    return new ImageResponse(
        (
            <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 80, background: 'linear-gradient(135deg, #0c4a6e 0%, #1d4ed8 100%)', color: 'white' }}>
                <div style={{ display: 'flex', fontSize: 40 }}>FlightAgent</div>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <div style={{ display: 'flex', fontSize: 84, lineHeight: 1.1 }}>{title}</div>
                    <div style={{ display: 'flex', fontSize: 34, marginTop: 28, color: '#bae6fd' }}>{subtitle}</div>
                </div>
                <div style={{ display: 'flex', fontSize: 28, color: '#bae6fd' }}>www.flightagent.io</div>
            </div>
        ),
        CARD_SIZE,
    );
}
