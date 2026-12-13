import test from 'node:test';
import assert from 'node:assert/strict';
import { fixChars, fixName, textFixes, findFixes } from '../scripts/lib/data-check.mjs';

test('repairs characters and names from the 2024 import', () => {
  assert.equal(fixChars('St Luke\u0092s Buildings'), 'St Luke’s Buildings');
  assert.equal(fixName('\u008aKODA Approved'), 'ŠKODA Approved');
  assert.equal(fixName('Abbey Flooring  Carpets'), 'Abbey Flooring & Carpets');
  assert.equal(fixName('Auto Services MOT  & Tyre Centre'), 'Auto Services MOT & Tyre Centre');
  assert.equal(fixName('Alfs  Mep Electrical  Security'), 'Alfs  Mep Electrical  Security');
  assert.equal(fixName('John Nolan –  The Antiques Man'), 'John Nolan – The Antiques Man');
  assert.equal(fixName('Ainsley  Dale, Sand Lizards Mural'), 'Ainsley Dale, Sand Lizards Mural');
  assert.deepEqual(textFixes({ name: 'Plain Name', address: '6 St Luke\u0092s,  Hart St' }).map((f) => f.after), ['6 St Luke’s, Hart St']);
});

test('hides duplicates (keeping the fuller listing), drops bad phones and dead websites', () => {
  const L = (id, data) => ({ id, data: { status: 'live', ...data } });
  const fixes = findFixes([
    L('cafe', { name: 'Cafe', address: '1 High St', postcode: 'PR8 1AA', phone: '+44 1704 123456' }),
    L('cafe-2', { name: 'Cafe', address: '1 High St', postcode: 'PR8 1AA' }),
    L('shop', { name: 'Shop', address: '2 High St', postcode: 'PR8 1AB', phone: '+44 1704', website: 'https://shop', claimed: true }),
    L('shop-2', { name: 'Shop', address: '2 High Street', postcode: 'PR8 1AB', websiteStatus: 'dead', website: 'https://x' }),
  ]);
  assert.deepEqual(fixes.map((f) => [f.id, f.set]), [
    ['cafe-2', { status: 'hidden', duplicateOf: 'cafe' }],
    ['shop-2', { status: 'hidden', duplicateOf: 'shop' }],
    ['shop', { phone: '' }],
  ]);
});
