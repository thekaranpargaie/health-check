// Turns the stored checks into what the page says. The browser draws the ridges, because the free plan gives each run 10 ms.
// Plain loops: this runs cold every minute, and taking pairs apart is slow until it is warm. The .NET version is HealthCheck.Ui/Services/StatusView.cs.
import { DOWN, type Check, type Service } from './checks';

export type State = 'up' | 'slow' | 'down' | 'unknown';
export type Outage = { service: string; from: number; until: number | null };
export type ServiceView = { name: string; state: State; now: number; typical: number | null; slowest: number | null; uptime: string };
export type View = {
  state: State; headline: string; plain: string;
  services: ServiceView[]; outages: Outage[]; longest: Outage | null;
  /** The response times of each service for the drawing, one a minute: milliseconds, "-" when down, "?" when there was no check. */
  times: string[];
  from: number; last: number; width: number;
};
const SLOW = 3000; // milliseconds
export const TOO_OLD = 4 * 60; // seconds, with a check every minute

export function look(all: Service[], stored: Check[][], now: number): View {
  // A service with no checks yet is not shown.
  const known = all.map(({ name }, i) => ({ name, checks: stored[i] })).filter((s) => s.checks.length > 0);
  const days = known.map((s) => s.checks);
  const services = known.map((s) => one(s.name, s.checks, now));
  const outages = known.flatMap((s) => outagesOf(s.name, s.checks)).sort((a, b) => b.from - a.from);
  const from = days.length ? Math.min(...days.map((d) => d[0][0])) : 0, last = days.length ? Math.max(...days.map((d) => d.at(-1)![0])) : 0;
  const width = Math.max(1, Math.floor((last - from) / 60));
  const over = outages.filter((o) => o.until !== null);
  return {
    ...words(services), services, outages, from, last, width,
    longest: over.length ? over.reduce((a, b) => (b.until! - b.from > a.until! - a.from ? b : a)) : null,
    times: days.map((checks) => perMinute(checks, from, width + 1)),
  };
}

function perMinute(checks: Check[], from: number, count: number): string {
  const NO_CHECK = -2, values: number[] = Array(count).fill(NO_CHECK);
  for (let i = 0; i < checks.length; i++) {
    const at = Math.min(count - 1, Math.max(0, Math.floor((checks[i][0] - from) / 60))), ms = checks[i][1];
    if (values[at] !== DOWN) values[at] = ms === DOWN ? DOWN : Math.max(values[at], ms);
  }
  // Checks drift by a few seconds, so now and then a minute has none. That is not a gap.
  let said = '';
  for (let i = 0, missing = 0; i < count; i++) {
    missing = values[i] === NO_CHECK ? missing + 1 : 0;
    if (i > 0 && missing > 0 && missing < 3 && values[i - 1] !== NO_CHECK) values[i] = values[i - 1];
    said += values[i] === DOWN ? '- ' : values[i] === NO_CHECK ? '? ' : values[i] + ' ';
  }
  return said.trimEnd();
}

function words(services: ServiceView[]): Pick<View, 'state' | 'headline' | 'plain'> {
  const about = (state: State, single: string, many: string) => {
    const names = services.filter((s) => s.state === state).map((s) => s.name);
    return names.length === 1 ? `${names[0]} ${single}` : `${names.length} ${many}`;
  };
  if (!services.length) return { state: 'unknown', headline: 'Waiting for first light.', plain: 'No checks yet' };
  const has = (state: State) => services.some((s) => s.state === state);
  if (has('down')) return { state: 'down', headline: about('down', 'has gone dark.', 'services have gone dark.'), plain: about('down', 'is down', 'services are down') };
  if (has('unknown')) return { state: 'unknown', headline: 'Lost in the fog.', plain: 'The checks have stopped' };
  if (has('slow')) return { state: 'slow', headline: about('slow', 'is moving slowly.', 'services are moving slowly.'), plain: about('slow', 'is up but slow', 'services are up but slow') };
  return { state: 'up', headline: 'Clear skies.', plain: services.length === 1 ? `${services[0].name} is up` : services.length === 2 ? 'Both services are up' : `All ${services.length} services are up` };
}

function one(name: string, checks: Check[], now: number): ServiceView {
  const [at, ms] = checks.at(-1)!, all = new Float64Array(checks.length);
  let passed = 0;
  for (let i = 0; i < checks.length; i++) if (checks[i][1] !== DOWN) all[passed++] = checks[i][1];
  const times = all.subarray(0, passed).sort();
  return {
    name, now: ms,
    state: now - at > TOO_OLD ? 'unknown' : ms === DOWN ? 'down' : ms > SLOW ? 'slow' : 'up',
    typical: times[(times.length - 1) >> 1] ?? null, slowest: times.at(-1) ?? null,
    uptime: `${Math.floor((10000 * times.length) / checks.length) / 100}%`, // rounded down, so one failed check never shows as 100%
  };
}

/** Failed checks in a row are one outage. */
function outagesOf(service: string, checks: Check[]): Outage[] {
  const found: Outage[] = [];
  let from: number | null = null;
  for (let i = 0; i < checks.length; i++) {
    const at = checks[i][0];
    if (checks[i][1] === DOWN) from ??= at;
    else if (from !== null) { found.push({ service, from, until: at }); from = null; }
  }
  if (from !== null) found.push({ service, from, until: null });
  return found;
}
