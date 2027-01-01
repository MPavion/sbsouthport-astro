import test from 'node:test';
import assert from 'node:assert/strict';
import { emailsFromHtml, bestEmail, socialsFromHtml, contactLinks, legalLinks, hasContactForm, phonesFromHtml, isMobile, activeOfficers, ownerFromHtml, feedLink, headlinesFromFeed, normaliseName, organisationTypeFor, isOwnSite, isPublicHttpUrl } from '../scripts/lib/enrich-core.mjs';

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

test('finds the news feed but not the comments feed', () => {
  const html = '<link rel="alternate" type="application/rss+xml" title="Comments Feed" href="https://acme.co.uk/comments/feed/"><link rel="alternate" type="application/rss+xml" href="/feed/">';
  assert.equal(feedLink(html, 'https://acme.co.uk/'), 'https://acme.co.uk/feed/');
  assert.equal(feedLink('<p>no feed</p>', 'https://acme.co.uk/'), null);
});

test('takes recent headlines only, newest first', () => {
  const now = Date.parse('2026-12-01');
  const rss = `<rss><channel>
    <item><title><![CDATA[Old news]]></title><link>https://acme.co.uk/old</link><pubDate>Mon, 01 Jan 2024 10:00:00 +0000</pubDate></item>
    <item><title>Winter offer &amp; more</title><link>https://acme.co.uk/winter</link><pubDate>Sat, 01 Nov 2026 10:00:00 +0000</pubDate><description>Long article text</description></item>
    <item><title>New van</title><link>https://acme.co.uk/van</link><pubDate>Sun, 15 Nov 2026 10:00:00 +0000</pubDate></item>
  </channel></rss>`;
  assert.deepEqual(headlinesFromFeed(rss, 3, now), [
    { title: 'New van', url: 'https://acme.co.uk/van', date: '2026-11-15' },
    { title: 'Winter offer & more', url: 'https://acme.co.uk/winter', date: '2026-11-01' },
  ]);
  const atom = '<feed><entry><title>Hello</title><link href="https://acme.co.uk/hello"/><updated>2026-11-20T09:00:00Z</updated></entry></feed>';
  assert.equal(headlinesFromFeed(atom, 3, now)[0].url, 'https://acme.co.uk/hello');
  const coded = atom.replaceAll('https://acme.co.uk/hello', 'https://acme.co.uk/hello?a=1&#038;b=2').replace(/<link[^>]*>/, '<link>https://acme.co.uk/hello?a=1&#038;b=2</link>');
  assert.equal(headlinesFromFeed(coded, 3, now)[0].url, 'https://acme.co.uk/hello?a=1&b=2');
});

test('ignores empty or broken mailto links', () => {
  assert.deepEqual(emailsFromHtml('<a href="mailto:">Email</a><a href="mailto:%E0%A4%A">x</a><a href="mailto:info">y</a>'), []);
  assert.equal(bestEmail(['info'], 'https://acme.co.uk'), 'info'); // never throws
});

test('finds Cloudflare-hidden, schema.org and {at} emails, skips jobs@ and privacy@', async () => {
  const { decodeCfEmail, likelyContactPages } = await import('../scripts/lib/enrich-core.mjs');
  assert.equal(decodeCfEmail('2a43444c456a4b49474f044945045f41'), 'info@acme.co.uk');
  const e = emailsFromHtml(`<a href="/cdn-cgi/l/email-protection#2a43444c456a4b49474f044945045f41">[email&#160;protected]</a>
    <script type="application/ld+json">{"email":"mailto:Hello@Shop.co.uk"}</script> jobs@shop.co.uk privacy@shop.co.uk bob {at} shop {dot} co {dot} uk`);
  assert.deepEqual(e.sort(), ['bob@shop.co.uk', 'hello@shop.co.uk', 'info@acme.co.uk']);
  assert.deepEqual(likelyContactPages('https://a.co.uk/home'), ['https://a.co.uk/contact', 'https://a.co.uk/contact-us', 'https://a.co.uk/about', 'https://a.co.uk/about-us']);
  assert.deepEqual(contactLinks(`<a href="/about">About</a><a href="/contact-us">Get in touch</a>`, 'https://a.co.uk/'), ['https://a.co.uk/contact-us', 'https://a.co.uk/about']);
});

test('UK VAT numbers: check digits, both formulas, and picking them out of pages', async () => {
  const { ukVatChecksumOk, vatNumbersFromHtml } = await import('../scripts/lib/enrich-core.mjs');
  assert.equal(ukVatChecksumOk('123456782'), true); // 1234567: weighted sum 112 + 82 = 194 = 2 x 97
  assert.equal(ukVatChecksumOk('123456727'), true); // newer 9755 rule: 112 + 55 + 27 = 194
  assert.equal(ukVatChecksumOk('123456783'), false);
  assert.equal(ukVatChecksumOk('000000000'), false);
  assert.deepEqual(vatNumbersFromHtml('<footer>Registered in England 01234567. VAT No: GB 123 4567 82</footer>'), ['123456782']);
  assert.deepEqual(vatNumbersFromHtml('<p>VAT Reg. 123456782</p><p>VAT registration number GB123456782</p>'), ['123456782']);
  assert.deepEqual(vatNumbersFromHtml('<p>Call 01704 553557 81 or VAT number 123 4567 89</p>'), []); // bad check digits
  assert.deepEqual(vatNumbersFromHtml('<p>Prices include VAT. Order 553557881.</p>'.replace('VAT. ', 'VAT. ' + 'x'.repeat(50))), []);
});
