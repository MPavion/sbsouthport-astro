import test from 'node:test';
import assert from 'node:assert/strict';
import { withStatus, setListingStatus } from '../src/lib/listingStatus.mjs';

const file = (status) => JSON.stringify({ name: 'Café Ü', status, categories: ['cafes'] }, null, 2) + '\n';

test('withStatus keeps the Keystatic layout and only changes status', () => {
  const out = withStatus(file('hidden'), 'live');
  assert.equal(out, file('live'));
  assert.equal(withStatus(file('live'), 'live'), null);
});

test('setListingStatus reads the branch, the files, and writes one commit', async () => {
  const calls = [];
  const files = { a: file('hidden'), b: file('live') };
  globalThis.fetch = async (url, init) => {
    const { query, variables } = JSON.parse(init.body);
    calls.push(query);
    const reply = (data) => new Response(JSON.stringify({ data }), { status: 200 });
    if (query.includes('ref(qualifiedName')) return reply({ repository: { ref: { target: { oid: 'abc' } } } });
    if (query.startsWith('mutation')) {
      const { input } = variables;
      assert.equal(input.expectedHeadOid, 'abc');
      assert.equal(input.fileChanges.additions.length, 1);
      assert.equal(input.fileChanges.additions[0].path, 'src/content/listings/a.json');
      const text = new TextDecoder().decode(Uint8Array.from(atob(input.fileChanges.additions[0].contents), (c) => c.charCodeAt(0)));
      assert.equal(text, file('live'));
      assert.match(input.message.headline, /Set 1 listing to Live/);
      return reply({ createCommitOnBranch: { commit: { oid: 'def', url: 'u' } } });
    }
    assert.match(query, /"abc:src\/content\/listings\/a.json"/);
    return reply({ repository: { f0: { text: files.a }, f1: { text: files.b }, f2: null } });
  };
  const out = await setListingStatus({ token: 't', repo: 'o/r', slugs: ['a', 'b', 'gone'], status: 'live' });
  assert.deepEqual(out.changed, ['a']);
  assert.deepEqual(out.unchanged, ['b']);
  assert.deepEqual(out.missing, ['gone']);
  assert.equal(out.commit.oid, 'def');
  assert.equal(calls.length, 3);
});

test('setListingStatus refuses unknown statuses', async () => {
  await assert.rejects(setListingStatus({ token: 't', repo: 'o/r', slugs: ['a'], status: 'deleted' }));
});
