import test from 'node:test';
import assert from 'node:assert/strict';
import { emailsFromHtml, bestEmail, socialsFromHtml, contactLinks, legalLinks, hasContactForm, phonesFromHtml, isMobile, activeOfficers, ownerFromHtml, normaliseName, organisationTypeFor, isOwnSite, isPublicHttpUrl } from '../scripts/lib/enrich-core.mjs';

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

test('finds same-site privacy and terms pages', () => {
  const l = legalLinks(`<a href="/privacy-policy/">Privacy Policy</a><a href="/terms">Terms &amp; Conditions</a><a href="https://cookieyes.com/privacy">Privacy</a><a href="/shop">Shop</a>`, 'https://acme.co.uk/');
  assert.deepEqual(l, ['https://acme.co.uk/privacy-policy/', 'https://acme.co.uk/terms']);
});

test('spots contact forms but not search or newsletter forms', () => {
  assert.ok(hasContactForm('<form action="/send"><input name="email"><textarea name="message"></textarea></form>'));
  assert.ok(hasContactForm('<div class="wpcf7"><form></form></div>'));
  assert.ok(!hasContactForm('<form role="search"><input name="s"></form><form><input type="email" name="newsletter"></form>'));
});

test('finds UK phone numbers and tells mobiles apart', () => {
  const p = phonesFromHtml(`<a href="tel:+447700900123">Call</a> Office: 01704 123 456 or +44 (0)151 496 0000.
    Company no. 01234567 <script>var t="07999999999"</script>`);
  assert.deepEqual(p, ['07700 900123', '01704 123456', '01514 960000']);
  assert.ok(isMobile('07700 900123'));
  assert.ok(!isMobile('01704 123456'));
});

test('takes current directors from Companies House, not resigned or corporate ones', () => {
  const o = activeOfficers([
    { name: "O'BRIEN, Mary-Jane", officer_role: 'director' },
    { name: 'SMITH, John', officer_role: 'director', resigned_on: '2020-01-01' },
    { name: 'ACME SECRETARIES LTD', officer_role: 'corporate-secretary' },
  ]);
  assert.deepEqual(o, [{ name: "Mary-Jane O'Brien", role: 'director' }]);
});

test('finds an owner or manager named on a website', () => {
  assert.deepEqual(ownerFromHtml('<p>Owner: <b>Jane Smith</b></p>'), { name: 'Jane Smith', role: 'owner' });
  assert.deepEqual(ownerFromHtml('<h3>Tom Jones</h3><p>Managing Director</p>'), { name: 'Tom Jones', role: 'managing director' });
  assert.equal(ownerFromHtml('<p>Our manager will call you back.</p>'), null);
});

test('does not take ordinary words as a name', () => {
  assert.equal(ownerFromHtml('<p>Ask the owner: they will help.</p>'), null);
  assert.deepEqual(ownerFromHtml('<p>OWNER - Dave Brown</p>'), { name: 'Dave Brown', role: 'owner' });
});
