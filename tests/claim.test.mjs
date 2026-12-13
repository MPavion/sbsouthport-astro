import test from 'node:test';
import assert from 'node:assert/strict';
import { maskEmail, claimDomain, emailAtDomain, officerMatch, newCode, isEmail } from '../scripts/lib/claim.mjs';

test('masks the listing email', () => {
  assert.equal(maskEmail('info@acme.co.uk'), 'i•••@acme.co.uk');
  assert.equal(maskEmail('bad'), '');
});

test('claim domain is the business site, never free mail or a site that is not theirs', () => {
  assert.equal(claimDomain('https://www.acme.co.uk/contact'), 'acme.co.uk');
  assert.equal(claimDomain('https://gmail.com'), null);
  assert.equal(claimDomain('https://facebook.com/acme', (u) => u.includes('facebook')), null);
  assert.equal(claimDomain(''), null);
});

test('email must be at the domain or a subdomain', () => {
  assert.ok(emailAtDomain('Jo@acme.co.uk', 'acme.co.uk'));
  assert.ok(emailAtDomain('jo@mail.acme.co.uk', 'acme.co.uk'));
  assert.ok(!emailAtDomain('jo@notacme.co.uk', 'acme.co.uk'));
  assert.ok(!emailAtDomain('jo@acme.co.uk.evil.com', 'acme.co.uk'));
});

test('officer name hint needs first and last name', () => {
  assert.equal(officerMatch('Jane Smith', 'John Brown, Jane Mary Smith'), 'Jane Mary Smith');
  assert.equal(officerMatch('Jane', 'Jane Mary Smith'), null);
  assert.equal(officerMatch('Jane Jones', 'Jane Mary Smith'), null);
});

test('codes are six digits', () => {
  assert.equal(newCode(42), '000042');
  assert.match(newCode(), /^\d{6}$/);
  assert.ok(isEmail('a@b.co') && !isEmail('a@b'));
});
