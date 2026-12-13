import test from 'node:test';
import assert from 'node:assert/strict';
import { websiteText, cleanLine } from '../scripts/lib/describe.mjs';

test('websiteText keeps the business’s own words', () => {
  const html = `<html><head><title>Smith &amp; Sons Plumbing</title><meta name="description" content="Boiler repairs, bathroom fitting and emergency plumbing in Southport."></head>
  <body><nav><p>Home About Contact us today please</p></nav><script>var x = "<p>nope</p>"</script>
  <h1>Plumbing and heating across Southport and Formby</h1><p>We accept cookies on this website to make it work.</p></body></html>`;
  const t = websiteText(html);
  assert.match(t, /Title: Smith & Sons Plumbing/);
  assert.match(t, /Boiler repairs/);
  assert.match(t, /Formby/);
  assert.doesNotMatch(t, /cookies|nope|Contact us today/);
  assert.equal(websiteText('<html><title>Home</title></html>'), '');
});

test('cleanLine drops unusable or salesy answers', () => {
  assert.equal(cleanLine('Boiler repairs, bathroom fitting and emergency plumbing in Southport'), 'Boiler repairs, bathroom fitting and emergency plumbing in Southport.');
  assert.equal(cleanLine('"Family-run bakery selling bread, cakes and sandwiches."'), 'Family-run bakery selling bread, cakes and sandwiches.');
  assert.equal(cleanLine('NONE'), '');
  assert.equal(cleanLine('The best plumber in Southport for all your needs.'), '');
  assert.equal(cleanLine('I cannot tell from the text what they do.'), '');
  assert.equal(cleanLine('Visit www.example.com for more.'), '');
  assert.equal(cleanLine('Plumber.'), '');
  assert.equal(cleanLine('This business does not appear to be a painter, but rather a gaming website. NONE.'), '');
});
