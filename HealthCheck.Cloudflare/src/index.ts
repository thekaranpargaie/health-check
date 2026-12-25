// The status page on Cloudflare. A timer checks every service once a minute, and a visit draws the stored day.
// Files such as the font and the styles are sent by Cloudflare itself and never reach this code.
import { WorkerEntrypoint } from 'cloudflare:workers';
import { check, load } from './checks';
import { page } from './page';
import { look, TOO_OLD } from './view';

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

const seconds = () => Math.floor(Date.now() / 1000);
const site = (env: Env) => ({ name: env.SITE_NAME, url: env.SITE_URL, code: env.CODE_URL });
const draw = async (env: Env, now: number) => page(look(env.SERVICES, await load(env.DB, env.SERVICES, now), now), site(env));

/** The page the timer drew. When that is old the timer has stopped, so it is drawn here and says so. */
async function current(env: Env): Promise<string> {
  const now = seconds();
  try {
    const saved = await env.DB.prepare('SELECT html FROM drawing WHERE at > ?').bind(now - TOO_OLD).first<{ html: string }>();
    return saved?.html ?? (await draw(env, now));
  } catch (e) {
    console.error('Loading the results failed', e); // the visitor sees no details
    return page(null, site(env));
  }
}

// A crowd shares one answer for two seconds.
let shared = { at: 0, html: '' };
async function answer(env: Env): Promise<string> {
  if (Date.now() - shared.at >= 2000) shared = { at: Date.now(), html: await current(env) };
  return shared.html;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(url.hostname)) return Response.redirect(`https://${url.host}${url.pathname}`, 301);
    if (url.pathname !== '/') return say(404, 'Nothing here. The status page is at /');
    if (request.method !== 'GET' && request.method !== 'HEAD') return say(405, 'This page only shows things.', { allow: 'GET, HEAD' });
    return new Response(await answer(env), { headers: HEADERS });
  },
  async scheduled(_, env) {
    await check(env.DB, env.SERVICES);
    await env.PAINTER.paint();
  },
} satisfies ExportedHandler<Env>;

/** Saves the finished page. A run of its own, because the free plan gives each run 10 ms. Only this Worker can call it. */
export class Painter extends WorkerEntrypoint<Env> {
  async paint(): Promise<void> {
    const now = seconds();
    await this.env.DB.prepare('INSERT OR REPLACE INTO drawing (id, at, html) VALUES (1, ?, ?)').bind(now, await draw(this.env, now)).run();
  }
}
