// The page. The .NET version is HealthCheck.Ui/Components/StatusPage.razor, and both use the files in HealthCheck.Ui/wwwroot.
// Here status.js also draws the ridges.
import type { Outage, ServiceView, View } from './view';

class Html { constructor(readonly text: string) {} }
type Part = Html | Html[] | string | number | false;
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const part = (p: Part): string => (p === false ? '' : Array.isArray(p) ? p.map(part).join('') : p instanceof Html ? p.text : escape(String(p)));
/** Everything put into the page is escaped, unless it is itself made with html``. */
const html = (text: TemplateStringsArray, ...parts: Part[]) => new Html(text.reduce((all, t, i) => all + part(parts[i - 1]) + t));

const iso = (at: number) => new Date(at * 1000).toISOString().slice(0, 19) + 'Z';
const utc = (at: number) => `${iso(at).slice(11, 16)} UTC`;
// UTC from here. status.js shows it in the visitor's own time, and with day it says when that was yesterday.
const time = (at: number, day = false) => (day ? html`<time datetime="${iso(at)}" data-day>${utc(at)}</time>` : html`<time datetime="${iso(at)}">${utc(at)}</time>`);
const minutes = (seconds: number) => { const n = Math.max(1, Math.round(seconds / 60)); return n === 1 ? '1 minute' : `${n} minutes`; };
// Commas by hand: loading a language for it would use up a visit's time limit.
const ms = (n: number | null) => (n === null ? 'None' : `${String(n).replace(/\B(?=(\d{3})+$)/g, ',')} ms`);
const now = (s: ServiceView) => (s.state === 'down' ? 'Down' : s.state === 'unknown' ? 'No check' : ms(s.now));
const round = (n: number) => Math.round(n * 100) / 100;

let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const STARS = Array.from({ length: 80 }, () => html`<circle cx="${round(random() * 100)}%" cy="${round(random() * 58)}%" r="${round(0.5 + random())}"/>`); // the same sky every night

function said(v: View): Html {
  if (!v.services.length) return html`The first results appear here in about a minute.`;
  if (v.state === 'unknown') return html`${v.plain}. The last one ran at ${time(v.last)}.`;
  const open = v.outages.filter((o) => o.until === null);
  if (v.state !== 'down' || open.length !== 1) return html`${v.plain}. Checked at ${time(v.last)}.`;
  const up = v.services.filter((s) => s.state === 'up' || s.state === 'slow');
  return html`Down since ${time(open[0].from)}. ${up.length === 0 ? '' : up.length === 1 ? `${up[0].name} is still up.` : `The other ${up.length} are still up.`}`;
}

function picture(v: View): Html {
  const x = (at: number) => Math.max(0, (at - v.from) / 60), o = v.longest;
  return html`<svg class="ridges" viewBox="0 0 ${v.width} 1000" preserveAspectRatio="none" aria-hidden="true" data-from="${iso(v.from)}">
${v.outages.map((o) => html`<rect class="outage" x="${round(x(o.from))}" y="380" width="${round(Math.max(0, x(o.until ?? v.last) - x(o.from)))}" height="550"/>`)}
${v.times.map((ms, i) => html`<path class="ridge r${Math.min(i, 4)}" data-name="${v.services[i].name}" data-ms="${new Html(ms)}"/>`).reverse()}
</svg>
<svg class="marks" aria-hidden="true">${o !== null && html`<text class="valley" x="${round(Math.min(68, Math.max(32, (50 * (x(o.from) + x(o.until!))) / v.width)))}%" y="100%" dy="-22" text-anchor="middle">${o.service} down ${minutes(o.until! - o.from)}, <tspan data-time="${iso(o.from)}">${utc(o.from)}</tspan></text>`}</svg>
<p class="ends">${time(v.from, true)}${v.state === 'unknown' ? time(v.last, true) : html`<span>Now</span>`}</p>`;
}

const outage = (o: Outage) => html`<li><span data-state="${o.until === null ? 'down' : 'over'}">${o.service} ${o.until === null ? 'is down' : 'was down'}</span>
${o.until === null ? html`<span>Since ${time(o.from, true)}</span>` : html`<span>${time(o.from, true)} to ${time(o.until)}, ${minutes(o.until - o.from)}</span>`}</li>`;

const numbers = (v: View) => html`<div class="numbers" id="numbers">
<div class="table" role="region" aria-label="Response times" tabindex="0"><table>
<caption class="sr">Response times and uptime since ${time(v.from, true)}</caption>
<thead><tr><th scope="col">Service</th><th scope="col">Now</th><th scope="col">Typical</th><th scope="col">Slowest</th><th scope="col">Uptime</th></tr></thead>
<tbody>${v.services.map((s, i) => html`<tr><th scope="row"><i class="r${Math.min(i, 4)}"></i>${s.name}</th><td data-state="${s.state}">${s.state === 'slow' && html`<span class="slow">Slow, </span>`}${now(s)}</td><td>${ms(s.typical)}</td><td>${ms(s.slowest)}</td><td>${s.uptime}</td></tr>`)}</tbody>
</table></div>
<h2>Outages</h2>
${v.outages.length ? html`<ul>${v.outages.slice(0, 10).map(outage)}</ul>` : html`<p>None since ${time(v.from, true)}.</p>`}
</div>`;

/** @param v Null when the results could not be loaded. */
export function page(v: View | null, site: { name: string; url: string; code: string }): string {
  const state = v?.state ?? 'unknown', any = v !== null && v.services.length > 0;
  return html`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${v?.plain ?? 'Status is unavailable'}, ${site.name} status</title>
<meta name="description" content="Live status of ${site.name}, checked every minute and drawn as a landscape.">
<script src="/sky.js"></script>
<link rel="preload" href="/young-serif.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/status.css">
<link rel="icon" href="/${state}.svg" type="image/svg+xml">
<script src="/status.js" defer></script>
</head>
<body data-state="${state}">
<header><span>Health Check</span><button id="switch" type="button" aria-expanded="false" hidden>See the numbers</button></header>
<main>
<div class="scene">
<div class="sky" aria-hidden="true"><svg class="stars">${STARS}</svg><div class="sun"></div></div>
${any && picture(v)}
<div class="words"><h1>${v?.headline ?? 'Lost in the fog.'}</h1>
<p>${v ? said(v) : 'The results could not be loaded. This page tries again every minute.'}</p>
<p id="offline" hidden>This page lost its connection. What you see may be out of date.</p></div>
</div>
${any && numbers(v)}
</main>
<footer><span>One check a minute. History covers 24 hours.</span>
${site.url !== '' && html`<a href="${site.url}">Go to ${site.name}</a>`}
${site.code !== '' && html`<a href="${site.code}">Source code</a>`}</footer>
<p id="news" class="sr" role="status"></p>
</body>
</html>`.text;
}
