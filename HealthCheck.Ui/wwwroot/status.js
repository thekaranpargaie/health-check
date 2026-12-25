// Shows times on the visitor's clock, brings in new results every minute, and turns the ridges into a graph and back.
const $ = (q, from = document) => from.querySelector(q);
const clock = (date) => new Date(date).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dayClock = (date) => (new Date(date).toDateString() === new Date().toDateString() ? '' : 'Yesterday, ') + clock(date);
const local = (page) => {
  page.querySelectorAll('time').forEach((t) => { t.textContent = (t.hasAttribute('data-day') ? dayClock : clock)(t.dateTime); });
  page.querySelectorAll('[data-time]').forEach((t) => { t.textContent = clock(t.dataset.time); });
};
const svg = (name, attributes, text = '') => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, v);
  el.textContent = text;
  return el;
};

// The graph uses this part of the picture, on the page's scale of 0 (top) to 1000 (bottom).
const TOP = 380, BASE = 930;
let day = null; // the ridges on screen, ready to draw
let progress = 0; // 0 is the landscape, 1 is the graph

function read() {
  const box = $('.ridges');
  $('#switch').hidden = !box;
  day = null;
  if (!box) return;
  const ridges = [...box.querySelectorAll('.ridge')].map((path) => {
    const points = path.getAttribute('d').match(/\d+/g).map(Number);
    const line = svg('path', { class: `line ${path.classList[1]}` });
    box.append(line);
    // "-" is down and "?" is no check: both leave the line open
    return { path, line, name: path.dataset.name, said: path.dataset.ms.split(' '), land: points.slice(2, -2).filter((_, i) => i % 2) };
  });
  const all = ridges.flatMap((r) => r.said.map(Number).filter((n) => n >= 0)).sort((a, b) => a - b);
  // One very slow check must not press the whole day flat, so it may leave the top of the graph.
  const highest = Math.max(10, Math.min(all.at(-1) ?? 0, 3 * (all[Math.floor(all.length * 0.99)] ?? 0)));
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].find((s) => highest / s <= 4);
  const max = Math.ceil(highest / step) * step;
  const y = (ms) => Math.max(BASE - (ms / max) * (BASE - TOP), TOP - 12);
  for (const r of ridges) r.graph = r.said.map((s) => (s === '-' || s === '?' ? null : y(+s)));
  day = { box, ridges, step, max, y, from: Date.parse(box.dataset.from), last: ridges[0].said.length - 1 };
  axes();
}

function axes() {
  const { step, max, y, from, last } = day, marks = $('.marks'), g = svg('g', { class: 'axes' });
  $('.axes')?.remove();
  for (let ms = 0; ms <= max; ms += step) {
    const at = `${y(ms) / 10}%`;
    g.append(svg('line', { x1: 0, x2: '100%', y1: at, y2: at }), svg('text', { class: 'ms', x: '5%', y: at, dy: -6 }, `${ms.toLocaleString()} ms`));
  }
  const most = innerWidth < 700 ? 3 : 8, every = [1, 2, 5, 10, 15, 30, 60, 120, 180, 360, 720].find((m) => last / m <= most) ?? 720;
  const start = new Date(from), midnight = new Date(from).setHours(0, 0, 0, 0);
  for (let m = every - (((start - midnight) / 60_000) % every); m < last; m += every) {
    const x = (m / last) * 100;
    if (x > 6 && x < 94) g.append(svg('text', { x: `${x}%`, y: '100%', dy: -14, 'text-anchor': 'middle' }, clock(from + m * 60_000)));
  }
  marks.append(g);
}

function draw() {
  if (!day) return;
  const base = Math.round(1000 + (BASE - 1000) * progress);
  for (const { path, line, land, graph } of day.ridges) {
    const now = land.map((y, i) => Math.round((y + ((graph[i] ?? BASE) - y) * progress) * 10) / 10);
    path.setAttribute('d', `M0 ${base}L${now.map((y, i) => `${i} ${y}`).join(' ')} ${now.length - 1} ${base}Z`);
    let open = false;
    line.setAttribute('d', now.map((y, i) => { const was = open; open = graph[i] !== null; return open ? `${was ? 'L' : 'M'}${i} ${y}` : ''; }).join(''));
  }
}

let frame = 0;
function show(numbers, move = true) {
  root.dataset.view = numbers ? 'numbers' : 'land';
  const button = $('#switch');
  button.textContent = numbers ? 'Back to the landscape' : 'See the numbers';
  button.setAttribute('aria-expanded', numbers);
  cancelAnimationFrame(frame);
  const from = progress, to = numbers ? 1 : 0, began = performance.now();
  const time = move && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 800 : 0;
  const tick = (now) => {
    const t = time ? Math.min(1, Math.max(0, now - began) / time) : 1;
    progress = from + (to - from) * (1 - (1 - t) ** 3);
    draw();
    if (t < 1) frame = requestAnimationFrame(tick);
  };
  tick(began);
}
const go = (numbers) => {
  history.replaceState(null, '', numbers ? '#numbers' : location.pathname);
  scrollTo(0, 0);
  show(numbers);
};
$('#switch').addEventListener('click', () => go(root.dataset.view !== 'numbers'));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && root.dataset.view === 'numbers') go(false); });
addEventListener('hashchange', () => show(location.hash === '#numbers'));
addEventListener('resize', () => { if (day) axes(); });

// Pointing at the picture, or tapping it, reads out that minute.
const tip = document.createElement('div');
tip.id = 'tip';
tip.hidden = true;
tip.setAttribute('aria-hidden', 'true'); // the table says the same
document.body.append(tip);
function point(e) {
  const scene = e.target.closest?.('.scene'), box = scene?.getBoundingClientRect();
  tip.hidden = !day || !box || e.clientY - box.top < box.height * 0.34;
  if (tip.hidden) return;
  const at = Math.round(((e.clientX - box.left) / box.width) * day.last);
  const rows = day.ridges.toReversed().map((r) => {
    const row = document.createElement('span'), s = r.said[at];
    row.textContent = `${r.name}: ${s === '-' ? 'down' : s === '?' ? 'no check' : `${(+s).toLocaleString()} ms`}`;
    return row;
  });
  const words = document.createElement('div');
  words.append(clock(day.from + at * 60_000), ...rows);
  tip.replaceChildren(words);
  const x = box.left + (at / day.last) * box.width;
  tip.style.left = `${x}px`;
  tip.style.top = `${box.top + scrollY + box.height * 0.34}px`;
  tip.style.height = `${box.height * 0.6}px`;
  tip.classList.toggle('left', x + words.offsetWidth + 24 > document.documentElement.clientWidth);
}
document.addEventListener('pointermove', point);
document.addEventListener('pointerdown', point);
document.documentElement.addEventListener('pointerleave', () => { tip.hidden = true; });

const EVERY = 60_000;
let last = Date.now();
async function refresh() {
  if (document.hidden) return;
  last = Date.now();
  paintSky();
  try {
    const reply = await fetch('/', { signal: AbortSignal.timeout(10_000) });
    if (!reply.ok) throw new Error(reply.status);
    const page = new DOMParser().parseFromString(await reply.text(), 'text/html');
    const now = $('main', page), before = $('main');
    if (!now) throw new Error('not the status page');
    local(now);
    tip.hidden = true;
    before.replaceWith(now);
    if (document.body.dataset.state !== page.body.dataset.state) $('#news').textContent = page.title; // read aloud only when it changes
    document.body.dataset.state = page.body.dataset.state;
    document.title = page.title;
    $('link[rel=icon]').href = $('link[rel=icon]', page).getAttribute('href');
    read();
    show(root.dataset.view === 'numbers', false);
  } catch {
    $('#offline').hidden = false;
  }
}

local(document);
read();
show(root.dataset.view === 'numbers', false);
setInterval(refresh, EVERY);
document.addEventListener('visibilitychange', () => { if (Date.now() - last > EVERY) refresh(); });
