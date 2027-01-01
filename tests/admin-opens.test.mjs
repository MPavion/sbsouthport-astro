// The admin (Keystatic) refuses to open an entry holding any field or value its form doesn't know, and shows
// "Field validation failed". This reads every entry the way the admin does, so that never reaches the live site.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

// The scheduled jobs run the tests without installing packages, so there this check is skipped.
const { runnerImport } = await import('vite').catch(() => ({}));
if (!runnerImport) test('admin opens every entry', { skip: 'packages not installed' }, () => {});
else {
const { createReader } = await import('@keystatic/core/reader');
const root = fileURLToPath(new URL('..', import.meta.url));
const { default: config } = (await runnerImport(`${root}keystatic.config.ts`, { root, configFile: false, logLevel: 'error' })).module;
const reader = createReader(root, { ...config, storage: { kind: 'local' } });

for (const key of Object.keys(config.singletons)) {
  test(`admin opens "${config.singletons[key].label}"`, async () => {
    assert.ok(await reader.singletons[key].read(), 'its file is missing');
  });
}

for (const key of Object.keys(config.collections)) {
  test(`admin opens every entry in "${config.collections[key].label}"`, async () => {
    const problems = [];
    for (const slug of await reader.collections[key].list()) {
      try { await reader.collections[key].read(slug); } catch (e) { problems.push(e.message); }
    }
    assert.equal(problems.length, 0, problems.slice(0, 10).join('\n'));
  });
}

test('listing file names are plain web addresses', async () => {
  assert.deepEqual((await reader.collections.listings.list()).filter((s) => !/^[a-z0-9-]+$/.test(s)), []);
});
}
