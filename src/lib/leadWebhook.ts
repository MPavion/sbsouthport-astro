// Sends a form submission to LEAD_WEBHOOK_URL (for example an n8n webhook that
// emails the site owner and logs the consent record to a sheet).
// If LEAD_WEBHOOK_SECRET is set, it goes in the X-Webhook-Secret header so the
// webhook can refuse anything that didn't come from this site.
// Every submission is tagged with the site name, so one webhook can serve several town sites.
import { site } from './site';

export function leadWebhook(env: Record<string, any>) {
  const url: string | undefined = env.LEAD_WEBHOOK_URL ?? import.meta.env.LEAD_WEBHOOK_URL;
  const secret: string | undefined = env.LEAD_WEBHOOK_SECRET ?? import.meta.env.LEAD_WEBHOOK_SECRET;
  return url ? (data: unknown) => postLead(url, secret, data) : null;
}

export function postLead(url: string, secret: string | undefined, data: unknown) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (secret) headers['X-Webhook-Secret'] = secret;
  return fetch(url, { method: 'POST', headers, body: JSON.stringify({ site: site.siteName, ...(data as object) }) });
}
