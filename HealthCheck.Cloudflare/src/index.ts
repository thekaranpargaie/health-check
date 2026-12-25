// The status page on Cloudflare. A timer checks every service once a minute, and a visit draws the stored day.
// Files such as the font and the styles are sent by Cloudflare itself and never reach this code.
import { check, DOWN, load, type Check } from './checks';
import { page } from './page';
import { look } from './view';

const HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'no-store',
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'strict-transport-security': 'max-age=31536000',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'cross-origin-opener-policy': 'same-origin',
};
const say = (status: number, text: string, more = {}) => new Response(text, { status, headers: { ...HEADERS, 'content-type': 'text/plain; charset=utf-8', ...more } });

// The free plan gives a visit 10 ms of computing, and starting up has its own, larger allowance.
// So a made-up day is drawn once at the start, and the first visitor gets code that is already warm.
const practice: Check[] = Array.from({ length: 1440 }, (_, i) => [i * 60, i % 97 ? 200 + (i % 60) : DOWN]);
for (let i = 0; i < 3; i++) page(look([{ name: 'a', url: '' }, { name: 'b', url: '' }], [practice, practice], 86_400), { name: '', url: '', code: '' });

// A crowd shares one drawing for two seconds.
let drawn = { at: 0, html: '' };

async function draw(env: Env): Promise<string> {
  const now = Date.now();
  if (now - drawn.at < 2000) return drawn.html;
  let view = null;
  try {
    view = look(env.SERVICES, await load(env.DB, env.SERVICES), Math.floor(now / 1000));
  } catch (e) {
    console.error('Loading the results failed', e); // the visitor sees no details
  }
  drawn = { at: now, html: page(view, { name: env.SITE_NAME, url: env.SITE_URL, code: env.CODE_URL }) };
  return drawn.html;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(url.hostname)) return Response.redirect(`https://${url.host}${url.pathname}`, 301);
    if (url.pathname !== '/') return say(404, 'Nothing here. The status page is at /');
    if (request.method !== 'GET' && request.method !== 'HEAD') return say(405, 'This page only shows things.', { allow: 'GET, HEAD' });
    return new Response(await draw(env), { headers: HEADERS });
  },
  scheduled: (_, env) => check(env.DB, env.SERVICES),
} satisfies ExportedHandler<Env>;
