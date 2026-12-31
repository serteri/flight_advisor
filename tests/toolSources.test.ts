import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AIRPORTS, AIRPORT_SOURCES } from '@/lib/connections/airports';
import { buildPlaybook, JURISDICTIONS } from '@/lib/rescue/engine';

test('every jurisdiction shows a source over https', () => {
    for (const jurisdiction of JURISDICTIONS) {
        const { sources } = buildPlaybook({ disruptionType: 'CANCELLED', jurisdiction, ticketType: 'SINGLE_TICKET' }).rights;
        assert.ok(sources.length > 0, jurisdiction);
        for (const source of sources) assert.ok(source.href.startsWith('https://') && source.label);
    }
});

test('ten listed hubs link to their own airport', () => {
    const codes = Object.keys(AIRPORT_SOURCES);
    assert.equal(codes.length, 10);
    for (const code of codes) assert.ok(AIRPORTS.some((a) => a.iata === code), code);
});
