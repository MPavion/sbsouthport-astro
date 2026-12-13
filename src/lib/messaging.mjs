// Shared rules for "Message several businesses at once".
// Used by the category and listing pages (who can be ticked), the build script (who the
// server may send to) and the /api/message endpoint (checks and email text). No DOM, no I/O,
// so the tests can run it directly.

/** Most businesses one visitor can tick at once (Martin: 10, the same as the daily limit). */
export const MAX_RECIPIENTS = 10;
export const MAX_MESSAGE = 2000;
export const MAX_LINKS = 1;
/** Business emails one sender address may send per day (Martin's rule), counted per business, not per message. */
export const EMAIL_DAILY_LIMIT = 10;
/** Same, per visitor IP, so changing the email address doesn't get round it. */
export const IP_DAILY_LIMIT = 20;

/** How many business emails are left today, given what each key has used. */
export function remainingToday(used) {
  return Math.max(0, Math.min(EMAIL_DAILY_LIMIT - (used.email ?? 0), IP_DAILY_LIMIT - (used.ip ?? 0)));
}
export const CONSENT_VERSION = '2026-12-12';

export function consentText(siteName) {
  return `Send my name, contact details and message to the businesses I have chosen so they can reply to me. ${siteName} keeps a copy for 12 months to stop misuse.`;
}

/**
 * True if the listing can be sent a message: live, has an email that did not fail the check,
 * and the owner has not asked us to stop.
 */
export function canMessage(d) {
  if (!d || d.status && d.status !== 'live') return false;
  if (d.messagesOptOut) return false;
  // Beaches, parks and memorials: nobody to message, even if an email was found for the council or a friends group.
  if (d.publicPlace) return false;
  const email = String(d.email ?? '').trim();
  if (!isEmail(email)) return false;
  return !['invalid', 'bounced'].includes(String(d.emailStatus ?? '').toLowerCase());
}

export function isEmail(s) {
  return /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/i.test(String(s ?? '').trim());
}

const countLinks = (s) => (String(s).match(/https?:\/\/|www\./gi) ?? []).length;
const clean = (s, max) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);
const oneLine = (s, max) => clean(s, max).replace(/\s+/g, ' ');

/**
 * Checks a submission. `recipients` maps slug → { name, email, phone, contactFormUrl }.
 * Returns { ok: true, data } or { ok: false, error } with a message fit to show the visitor.
 */
export function validateMessage(input, recipients) {
  const name = oneLine(input.name, 100);
  const email = oneLine(input.email, 200);
  const phone = oneLine(input.phone, 40);
  const postcode = oneLine(input.postcode, 10).toUpperCase();
  const message = clean(input.message, MAX_MESSAGE + 1);
  const slugs = [...new Set((Array.isArray(input.businesses) ? input.businesses : []).map((s) => String(s)))];

  if (!name) return { ok: false, error: 'Please give your name.' };
  if (!isEmail(email)) return { ok: false, error: 'Please give an email address the businesses can reply to.' };
  if (phone && !/^[+\d][\d\s()-]{6,}$/.test(phone)) return { ok: false, error: 'Please check your phone number, or leave it blank.' };
  if (message.length < 10) return { ok: false, error: 'Please write a little more about what you need.' };
  if (message.length > MAX_MESSAGE) return { ok: false, error: `Please keep your message under ${MAX_MESSAGE} characters.` };
  if (countLinks(message) > MAX_LINKS) return { ok: false, error: 'Please take out the web links. Businesses are more likely to reply to a plain message.' };
  if (input.consent !== 'yes' && input.consent !== true) return { ok: false, error: 'Please tick the box so we can pass your message on.' };
  if (!slugs.length) return { ok: false, error: 'Please choose at least one business.' };
  if (slugs.length > MAX_RECIPIENTS) return { ok: false, error: `You can send one message to up to ${MAX_RECIPIENTS} businesses at a time.` };
  const unknown = slugs.filter((s) => !recipients[s]);
  if (unknown.length === slugs.length) return { ok: false, error: 'Those businesses can no longer take messages through us. Please call them instead.' };

  return { ok: true, data: { name, email, phone, postcode, message, slugs, unknown } };
}

/** The email each business receives. Plain text: it reads well everywhere and is less likely to be marked as spam. */
export function businessEmail({ siteName, siteUrl, business, slug, data, others }) {
  const lines = [
    `Hello ${business},`,
    '',
    `${data.name} found your business on ${siteName} and sent you this message${others > 0 ? ` (it also went to ${others} other local ${others === 1 ? 'business' : 'businesses'})` : ''}. Reply to this email to answer them directly.`,
    '',
    '----------',
    data.message,
    '----------',
    '',
    `Name: ${data.name}`,
    `Email: ${data.email}`,
    data.phone ? `Phone: ${data.phone}` : '',
    data.postcode ? `Postcode: ${data.postcode}` : '',
    '',
    `Why you got this: your business is listed on ${siteName} (${siteUrl}/listing/${slug}/). We pass on messages from people looking for local businesses. It costs you nothing and we take no commission.`,
    `To change your listing or stop these messages, use ${siteUrl}/contact/ and give your business name.`,
  ];
  return {
    subject: `Enquiry from ${data.name} via ${siteName}`,
    text: lines.filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n'),
  };
}

/** The copy the visitor receives. */
export function visitorEmail({ siteName, siteUrl, data, sent, notSent }) {
  const lines = [
    `Hello ${data.name},`,
    '',
    `Here is a copy of the message you sent through ${siteName}.`,
    '',
    `Sent to: ${sent.map((b) => b.name).join(', ')}`,
    notSent.length ? `Not sent (please contact them directly): ${notSent.map((b) => b.name + (b.phone ? ` on ${b.phone}` : '')).join(', ')}` : '',
    '',
    '----------',
    data.message,
    '----------',
    '',
    'The businesses will reply to you directly. We do not add you to any mailing list.',
    `If you did not send this, you can ignore this email. We will not contact you again. ${siteUrl}/privacy/`,
  ];
  return {
    subject: `Your message to ${sent.length} ${sent.length === 1 ? 'business' : 'businesses'} on ${siteName}`,
    text: lines.filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n'),
  };
}
