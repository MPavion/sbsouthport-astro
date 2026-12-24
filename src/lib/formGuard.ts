// Spam checks shared by the forms that post straight to the server. Call it once the form is filled in correctly.
import { operator } from './site';
import { human } from './turnstile';
import { countForm } from './formLimit.mjs';

/** Returns the answer to send when the form is refused, or null when it may go through. */
export async function formGuard(request: Request, env: Record<string, any>, form: FormData, email: string): Promise<Response | null> {
  const ip = request.headers.get('CF-Connecting-IP') ?? '';
  const refuse = (text: string, status: number) =>
    new Response(text + (operator.email ? ` You can also email us at ${operator.email}.` : ''), { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  if ((await human(env, String(form.get('cf-turnstile-response') ?? ''), ip)) === false) {
    return refuse('The "are you human" check did not work. Please go back, reload the page and try again.', 400);
  }
  if (!(await countForm(env.CLAIMS ?? env.MESSAGE_LIMITS, { email, ip }))) {
    return refuse('We have had a lot of forms from you today. Please try again tomorrow.', 429);
  }
  return null;
}
