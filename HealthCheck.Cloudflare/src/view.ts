// Turns the stored checks into what the page says and draws. The .NET version is HealthCheck.Ui/Services/StatusView.cs.
import { DOWN, type Check, type Service } from './checks';
import { ridges, type Ridge } from './landscape';

export type State = 'up' | 'slow' | 'down' | 'unknown';
export type Outage = { service: string; from: number; until: number | null };
export type ServiceView = { name: string; state: State; now: number; typical: number | null; slowest: number | null; uptime: string };
export type View = {
  state: State; headline: string; plain: string;
  services: ServiceView[]; outages: Outage[]; longest: Outage | null; ridges: Ridge[];
  from: number; last: number; width: number;
};
const SLOW = 3000, TOO_OLD = 4 * 60; // milliseconds; seconds, with a check every minute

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
    ridges: ridges(days, from, width),
  };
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
  const [at, ms] = checks.at(-1)!, times = checks.map((c) => c[1]).filter((t) => t !== DOWN).sort((a, b) => a - b);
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
  for (const [at, ms] of checks) {
    if (ms === DOWN) from ??= at;
    else if (from !== null) { found.push({ service, from, until: at }); from = null; }
  }
  if (from !== null) found.push({ service, from, until: null });
  return found;
}
