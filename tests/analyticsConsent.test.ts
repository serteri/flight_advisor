import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const layout = readFileSync('app/[locale]/layout.tsx', 'utf8');
const source = layout.match(/<Script id="gtag-init"[^>]*>\s*\{`([\s\S]*?)`\}/)![1].replaceAll('${GA_ID}', 'G-TEST');

// Runs the inline script against a fake page and reports what it added to it.
function run(choice: string | null, pathname = '/') {
    const added: string[] = [];
    const window: Record<string, any> = {};
    const context = vm.createContext({
        window, location: { pathname }, Date,
        localStorage: { getItem: () => choice },
        document: { createElement: () => ({}), head: { appendChild: (s: { src: string }) => added.push(s.src) } },
    });
    // In a browser window.gtag is also the global gtag.
    Object.defineProperty(context, 'gtag', { get: () => window.gtag });
    vm.runInContext(source, context);
    return { added, window };
}

test('no Google request is made before consent or after declining', () => {
    assert.doesNotMatch(layout, /src=\{`https:\/\/www\.googletagmanager/);
    for (const choice of [null, 'denied']) {
        const { added, window } = run(choice);
        assert.deepEqual(added, []);
        assert.equal(window.gtag, undefined);
    }
});

test('accepting loads the script once; a stored acceptance loads it on arrival', () => {
    const later = run(null);
    later.window.faLoadAnalytics();
    later.window.faLoadAnalytics();
    assert.deepEqual(later.added, ['https://www.googletagmanager.com/gtag/js?id=G-TEST']);
    assert.equal(run('granted').added.length, 1);
});

test('pages with a secret in the URL never load it', () => {
    assert.deepEqual(run('granted', '/ops/share/abc').added, []);
    assert.deepEqual(run('granted', '/tr/confirm-login').added, []);
});
