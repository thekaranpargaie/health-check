/** One check: when, in seconds, and how long it took in milliseconds. DOWN when it failed. */
export type Check = [at: number, ms: number];
export type Service = { name: string; url: string };
export const DOWN = -1;
const DAY = 24 * 60 * 60, TIMEOUT = 15_000; // slower than this counts as down

async function time(url: string): Promise<number> {
  const began = Date.now();
  try {
    const reply = await fetch(url, { cache: 'no-store', headers: { 'user-agent': 'health-check monitor' }, signal: AbortSignal.timeout(TIMEOUT) });
    await reply.arrayBuffer();
    return reply.ok ? Date.now() - began : DOWN;
  } catch {
    return DOWN;
  }
}

/** Checks every service and stores the results. A failure is tried once more first, so one lost packet is not an outage. */
export async function check(db: D1Database, services: Service[]): Promise<void> {
  const at = Math.floor(Date.now() / 1000);
  const took = await Promise.all(services.map(async ({ url }) => {
    const first = await time(url);
    if (first !== DOWN) return first;
    await scheduler.wait(2000);
    return time(url);
  }));
  const days = await load(db, services);
  await db.batch(services.map(({ name }, i) => {
    const checks = [...days[i].filter(([t]) => t > at - DAY), [at, took[i]]];
    return db.prepare('INSERT INTO day (service, checks) VALUES (?1, ?2) ON CONFLICT (service) DO UPDATE SET checks = ?2').bind(name, JSON.stringify(checks));
  }));
}

/** The stored checks of each service, oldest first, in the order of the settings. */
export async function load(db: D1Database, services: Service[]): Promise<Check[][]> {
  const { results } = await db.prepare('SELECT service, checks FROM day').all<{ service: string; checks: string }>();
  const days = new Map(results.map((r) => [r.service, JSON.parse(r.checks) as Check[]]));
  return services.map(({ name }) => days.get(name) ?? []);
}
