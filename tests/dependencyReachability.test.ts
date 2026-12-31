import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// docs/SPRINT4_DEPENDENCIES.md: the open html-to-text advisories are unreachable
// only while no email is rendered or converted to plain text.
const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
    );

test('no code path asks the email renderer for plain text', () => {
    for (const file of ['app', 'lib', 'components', 'services', 'workers'].flatMap(files)) {
        assert.doesNotMatch(readFileSync(file, 'utf8'), /\bplainText\s*:|\btoPlainText\b/, file);
    }
});
