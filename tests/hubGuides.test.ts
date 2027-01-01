import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findAirport } from '@/lib/connections/airports';
import { EXAMPLE_LAYOVER, exampleLayover, HUB_FACTS, hubAnswer } from '@/lib/connections/hubGuides';

const HOSTS: Record<string, string> = {
    IST: 'www.istairport.com', DXB: 'www.dubaiairports.ae', SIN: 'www.changiairport.com', DOH: 'www.dohahamadairport.com',
};

test('every hub fact links to that airport’s own website in three languages', () => {
    assert.deepEqual(Object.keys(HUB_FACTS).sort(), Object.keys(HOSTS).sort());
    for (const [iata, facts] of Object.entries(HUB_FACTS)) {
        assert.ok(findAirport(iata), iata);
        for (const fact of facts) {
            assert.equal(new URL(fact.href).host, HOSTS[iata]);
            for (const locale of ['en', 'tr', 'de'] as const) assert.ok(fact.text[locale].length > 20, `${iata} ${locale}`);
        }
    }
});

test('the 90-minute answer states the same numbers as the checker', () => {
    for (const iata of Object.keys(HUB_FACTS)) {
        const one = exampleLayover(iata, 'SINGLE_TICKET');
        const self = exampleLayover(iata, 'SELF_TRANSFER');
        for (const locale of ['en', 'tr', 'de']) {
            const { question, answer } = hubAnswer(iata, findAirport(iata)!.name, locale);
            assert.ok(question.includes(String(EXAMPLE_LAYOVER)));
            assert.ok(answer.includes(String(one.requiredMinutes)) && answer.includes(String(self.requiredMinutes)));
        }
    }
});
