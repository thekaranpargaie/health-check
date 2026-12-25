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
  // The database adds the check and drops up to two old ones, so this code never has to read the whole day.
  const store = db.prepare(`INSERT INTO day (service, checks) VALUES (?1, json_array(json_array(?2, ?3)))
    ON CONFLICT (service) DO UPDATE SET checks = json_insert(CASE
      WHEN json_extract(checks, '$[1][0]') <= ?2 - ${DAY} THEN json_remove(checks, '$[1]', '$[0]')
      WHEN json_extract(checks, '$[0][0]') <= ?2 - ${DAY} THEN json_remove(checks, '$[0]')
      ELSE checks END, '$[#]', json_array(?2, ?3))`);
  await db.batch(services.map(({ name }, i) => store.bind(name, at, took[i])));
}

/** The checks of the last 24 hours, oldest first, for each service in the order of the settings. */
export async function load(db: D1Database, services: Service[], now: number): Promise<Check[][]> {
  const { results } = await db.prepare('SELECT service, checks FROM day').all<{ service: string; checks: string }>();
  return services.map(({ name }) => {
    const checks: Check[] = JSON.parse(results.find((r) => r.service === name)?.checks ?? '[]');
    let old = 0;
    while (old < checks.length && checks[old][0] <= now - DAY) old++;
    return old ? checks.slice(old) : checks;
  });
}
