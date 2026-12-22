import { site } from '../lib/site';

// Pages that are for people, not search engines.
const PRIVATE = ['/keystatic/', '/api/', '/setup/', '/go/', '/sponsor-stats/', '/account/', '/admin/'];

// Search engines and AI assistants are welcome: being found in ChatGPT, Claude, Perplexity,
// Gemini and Copilot answers helps local businesses. They get the same rules as everyone else,
// spelled out by name so a reader of this file can see they are allowed on purpose.
const AI_CRAWLERS = [
  'GPTBot', 'OAI-SearchBot', 'ChatGPT-User',
  'ClaudeBot', 'Claude-SearchBot', 'Claude-User',
  'PerplexityBot', 'Perplexity-User',
  'Google-Extended', 'Applebot-Extended', 'CCBot', 'Amazonbot', 'meta-externalagent', 'DuckAssistBot', 'MistralAI-User',
];

// SEO tool crawlers and scrapers that only use bandwidth (Martin's website standards).
const BLOCKED = ['PetalBot', 'AhrefsBot', 'SemrushBot', 'MJ12bot', 'DotBot', 'BLEXBot', 'Bytespider'];

const rules = (agents: string[], lines: string[]) => agents.map((a) => `User-agent: ${a}`).join('\n') + '\n' + lines.join('\n') + '\n';

export const GET = () =>
  new Response(
    [
      rules(BLOCKED, ['Disallow: /']),
      rules(AI_CRAWLERS, PRIVATE.map((p) => `Disallow: ${p}`)),
      rules(['*'], PRIVATE.map((p) => `Disallow: ${p}`)),
      `Sitemap: ${site.siteUrl}/sitemap-index.xml\n`,
    ].join('\n'),
    { headers: { 'Content-Type': 'text/plain' } }
  );
