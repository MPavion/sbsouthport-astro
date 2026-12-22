// Sends the site's own emails (visitor messages to businesses, claim codes) through an n8n webhook,
// which passes them to a dedicated mailbox over SMTP (n8n/send-emails.json). No email provider key lives here.
//
// Settings (Cloudflare → Pages project → Settings → Variables and secrets):
//   MAIL_WEBHOOK_URL     the n8n webhook. Without it nothing is emailed.
//   MAIL_WEBHOOK_SECRET  sent in the X-Webhook-Secret header (falls back to LEAD_WEBHOOK_SECRET).
//                        Required: a mail webhook without a password could be used by anyone to send email.
//
// The webhook answers { results: [{ id, ok }] } once each email has been handed to the mail server.

/** Sending ten emails one by one takes a while; after this we stop waiting. */
export const MAIL_TIMEOUT_MS = 45_000;

/**
 * Returns a send function, or null if emailing is not set up.
 * send(emails) takes [{ id, to, subject, text, replyTo? }] and returns the Set of ids that were sent.
 */
export function mailer(env, siteName, fetchFn = fetch) {
  const url = env.MAIL_WEBHOOK_URL;
  const secret = env.MAIL_WEBHOOK_SECRET || env.LEAD_WEBHOOK_SECRET;
  if (!url || !secret) return null;
  return async (emails) => {
    try {
      const r = await fetchFn(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Webhook-Secret': secret },
        body: JSON.stringify({ site: siteName, emails }),
        signal: AbortSignal.timeout(MAIL_TIMEOUT_MS),
      });
      if (!r.ok) {
        console.error('Mail webhook error', r.status);
        return new Set();
      }
      const { results } = await r.json();
      const asked = new Set(emails.map((e) => e.id));
      return new Set((Array.isArray(results) ? results : []).filter((x) => x?.ok === true && asked.has(x.id)).map((x) => x.id));
    } catch (err) {
      console.error('Mail webhook error', String(err).slice(0, 200));
      return new Set();
    }
  };
}
