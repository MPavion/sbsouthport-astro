import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mailer } from '../src/lib/mailer.mjs';

const env = { MAIL_WEBHOOK_URL: 'https://n8n.example/hook', LEAD_WEBHOOK_SECRET: 's3' };
const emails = [{ id: 'a', to: 'a@x.co.uk', subject: 'S', text: 'T' }, { id: 'b', to: 'b@x.co.uk', subject: 'S', text: 'T' }];
const reply = (body, status = 200) => async () => new Response(JSON.stringify(body), { status });

test('not set up without a webhook address or a secret', () => {
  assert.equal(mailer({}, 'SB'), null);
  assert.equal(mailer({ MAIL_WEBHOOK_URL: env.MAIL_WEBHOOK_URL }, 'SB'), null);
});

test('sends the secret and site name, and reports only the emails that went', async () => {
  let req;
  const send = mailer(env, 'SB', async (url, init) => { req = { url, ...init }; return new Response(JSON.stringify({ results: [{ id: 'a', ok: true }, { id: 'b', ok: false }, { id: 'zz', ok: true }] })); });
  assert.deepEqual([...await send(emails)], ['a']);
  assert.equal(req.headers['X-Webhook-Secret'], 's3');
  assert.deepEqual(JSON.parse(req.body), { site: 'SB', emails });
});

test('a failed, refused or odd answer counts as not sent', async () => {
  for (const f of [reply({}, 500), reply({}, 403), reply({ message: 'Workflow started' }), reply({ results: 'x' }), async () => { throw new Error('down'); }]) {
    assert.equal((await mailer(env, 'SB', f)(emails)).size, 0);
  }
});
