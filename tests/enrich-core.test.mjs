import test from 'node:test';
import assert from 'node:assert/strict';
import { emailsFromHtml, bestEmail, socialsFromHtml, contactLinks, normaliseName, organisationTypeFor, isOwnSite, isPublicHttpUrl } from '../scripts/lib/enrich-core.mjs';

test('finds mailto and visible emails, drops junk', () => {
  const html = `<a href="mailto:Info@JoesPlumbing.co.uk?subject=hi">Email</a> or sales [at] joesplumbing.co.uk
    <img src="logo@2x.png"> <script>var x="err@sentry.io"</script> noreply@joesplumbing.co.uk`;
  const e = emailsFromHtml(html);
  assert.ok(e.includes('info@joesplumbing.co.uk'));
  assert.ok(e.includes('sales@joesplumbing.co.uk'));
  assert.ok(!e.some((x) => x.includes('sentry') || x.includes('png') || x.startsWith('noreply')));
});

test('prefers a role address on the website domain', () => {
  const pick = bestEmail(['joe.bloggs@gmail.com', 'jo@acme.co.uk', 'hello@acme.co.uk'], 'https://www.acme.co.uk/');
  assert.equal(pick, 'hello@acme.co.uk');
  assert.equal(bestEmail(['owner@gmail.com'], 'https://acme.co.uk'), 'owner@gmail.com');
  assert.equal(bestEmail([], 'https://acme.co.uk'), null);
});

test('finds social profiles but not share buttons', () => {
  const s = socialsFromHtml(`<a href="https://www.facebook.com/sharer/sharer.php?u=x"></a><a href="https://www.facebook.com/JoesPlumbing?ref=1"></a>
    <a href="https://instagram.com/joes_plumbing/"></a><a href="https://twitter.com/intent/tweet"></a>`);
  assert.equal(s.facebook, 'https://www.facebook.com/JoesPlumbing');
  assert.equal(s.instagram, 'https://instagram.com/joes_plumbing/');
  assert.equal(s.twitter, undefined);
});

test('finds same-site contact pages only', () => {
  const l = contactLinks(`<a href="/contact-us/">Contact</a><a href="https://other.com/contact">Contact</a><a href="/shop">Shop</a>`, 'https://acme.co.uk/');
  assert.deepEqual(l, ['https://acme.co.uk/contact-us/']);
});

test('name matching and organisation types follow Martin\'s Leads rules', () => {
  assert.equal(normaliseName('TRUE POT LIMITED'), normaliseName('True Pot Ltd'));
  assert.equal(organisationTypeFor('ltd'), 'company');
  assert.equal(organisationTypeFor('ltd', 'Southport Food Bank CIC'), 'cic');
  assert.equal(organisationTypeFor('limited-partnership'), null);
});

test('own-site and public-URL checks', () => {
  assert.equal(isOwnSite('https://www.facebook.com/joes'), false);
  assert.equal(isOwnSite('https://joesplumbing.co.uk'), true);
  assert.equal(isPublicHttpUrl('http://127.0.0.1/admin'), false);
  assert.equal(isPublicHttpUrl('http://192.168.1.4'), false);
  assert.equal(isPublicHttpUrl('ftp://acme.co.uk'), false);
  assert.equal(isPublicHttpUrl('https://acme.co.uk'), true);
});
