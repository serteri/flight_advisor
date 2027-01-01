// Rescue, Connections and Seat Maps: every sentence they can show has Turkish and German.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { toolDict } from '@/lib/i18n/toolText';
import { translator, type Translate } from '@/lib/i18n/toolText/translate';
import { buildPlaybook, DISRUPTION_TYPES, JURISDICTIONS, TICKET_TYPES } from '@/lib/rescue/engine';
import { assessConnection } from '@/lib/connections/engine';
import { AIRPORTS, AIRPORT_SOURCES, genericProfile } from '@/lib/connections/airports';
import { allSeats, SEAT_MAPS } from '@/lib/seats/layouts';
import { CABIN_LABEL, FLAG_LABEL, SEAT_MAP_NOTE } from '@/lib/seats/labels';
import { PRIORITY_INFO } from '@/lib/seats/advisor';

/** Every sentence the tools look up. */
function shownText(): Set<string> {
    const seen = new Set<string>();
    // The mark shows up in sentences assembled from pieces already looked up.
    const record: Translate = (text, vars) => {
        if (!text.includes('~~')) seen.add(text);
        return `~~${translator()(text, vars)}`;
    };

    for (const disruptionType of DISRUPTION_TYPES) {
        for (const jurisdiction of JURISDICTIONS) {
            for (const ticketType of TICKET_TYPES) {
                for (const [originAirport, destinationAirport] of [['LHR', 'IST'], ['', '']]) {
                    buildPlaybook({ disruptionType, jurisdiction, ticketType, originAirport, destinationAirport }, record);
                }
            }
        }
    }

    const transfers = ['DOM_TO_DOM', 'DOM_TO_INT', 'INT_TO_DOM', 'INT_TO_INT'] as const;
    for (const airportCode of [...AIRPORTS.map((a) => a.iata), 'ZZZ']) {
        for (const transferType of transfers) {
            for (const ticketType of TICKET_TYPES) {
                for (const terminalChange of ['SAME', 'DIFFERENT', 'UNKNOWN'] as const) {
                    for (const hasCheckedBag of [true, false]) {
                        for (const layoverMinutes of [10, 130, 160, 185, 600]) {
                            assessConnection({ airportCode, transferType, ticketType, terminalChange, hasCheckedBag, layoverMinutes }, record);
                        }
                    }
                }
            }
        }
    }

    for (const airport of [...AIRPORTS, genericProfile('ZZZ')]) {
        for (const text of [airport.terminals, airport.borderNote, ...airport.tips, airport.city, airport.country]) if (text) seen.add(text);
    }
    for (const source of Object.values(AIRPORT_SOURCES)) seen.add(source.label);
    for (const map of SEAT_MAPS) {
        seen.add(map.variantLabel);
        for (const cabin of map.cabins) { seen.add(cabin.pitch); seen.add(cabin.width); }
        for (const seat of allSeats(map)) for (const note of seat.notes) seen.add(note);
    }
    for (const text of [...Object.values(CABIN_LABEL), ...Object.values(FLAG_LABEL), SEAT_MAP_NOTE]) seen.add(text);
    for (const { label, tradeOff } of Object.values(PRIORITY_INFO)) { seen.add(label); seen.add(tradeOff); }

    // Literal tx('…') calls in the pages and components.
    const dirs = ['rescue', 'connections', 'seats'].flatMap((tool) => [`components/${tool}`, `app/[locale]/(public)/${tool}`]);
    for (const dir of dirs) {
        for (const file of readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'))) {
            const source = readFileSync(join(dir, file), 'utf8');
            for (const [, , text] of source.matchAll(/\btx\((?:[\w.]+ \?\s*)?(['"])((?:(?!\1).)*)\1/g)) seen.add(text);
            for (const [, , text] of source.matchAll(/\btx\([\w.]+ \? '[^']*' : (')([^']*)'/g)) seen.add(text);
            // Option and status labels declared as data and translated where shown.
            for (const [, text] of source.matchAll(/(?:label: |\['[A-Z0-9_]+', )'([^']+)'/g)) seen.add(text);
        }
    }
    for (const text of ['✓ Copied', 'Copy failed — select the text above', 'Copy Script']) seen.add(text);
    return seen;
}

for (const locale of ['tr', 'de']) {
    test(`the free tools have ${locale} for every sentence`, () => {
        const dict = toolDict(locale)!;
        const missing = [...shownText()].filter((text) => !(text in dict));
        assert.deepEqual(missing, []);
    });

    test(`${locale} translations keep their placeholders`, () => {
        const names = (text: string) => [...text.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
        for (const [english, translated] of Object.entries(toolDict(locale)!)) {
            assert.ok(translated.trim(), english);
            assert.deepEqual(names(translated), names(english), english);
        }
    });
}

test('English pages use no dictionary', () => {
    assert.equal(toolDict('en'), undefined);
});
