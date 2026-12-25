// One service's day as a mountain ridge, one point a minute. Higher is slower, and a valley down to the ground is time it was down.
// x is minutes since the start, y runs from 0 (top) to 1000 (bottom). The .NET version is HealthCheck.Ui/Services/Landscape.cs.
import { DOWN, type Check } from './checks';

const NO_CHECK = -2, GROUND = 60, LOW = 110, HEIGHT = 270;
export type Ridge = { path: string; values: string };

export function ridges(days: Check[][], from: number, width: number): Ridge[] {
  const step = days.length < 2 ? 0 : Math.min(110, 240 / (days.length - 1)); // each ridge stands behind the one before
  return days.map((checks, i) => {
    const values = perMinute(checks, from, width + 1), y = heights(values, i * step);
    return { path: `M0 1000L${y.map((h, x) => `${x} ${Math.floor(1000 - h)}`).join(' ')} ${width} 1000Z`, values: values.map((v) => (v === DOWN ? '-' : v === NO_CHECK ? '?' : v)).join(' ') };
  });
}

function perMinute(checks: Check[], from: number, count: number): number[] {
  const values: number[] = Array(count).fill(NO_CHECK);
  for (const [t, ms] of checks) {
    const at = Math.min(count - 1, Math.max(0, Math.floor((t - from) / 60)));
    if (values[at] !== DOWN) values[at] = ms === DOWN ? DOWN : Math.max(values[at], ms);
  }
  // Checks drift by a few seconds, so now and then a minute has none. That is not a gap.
  for (let i = 1, missing = 0; i < count; i++) {
    missing = values[i] === NO_CHECK ? missing + 1 : 0;
    if (missing > 0 && missing < 3 && values[i - 1] !== NO_CHECK) values[i] = values[i - 1];
  }
  return values;
}

function heights(values: number[], lift: number): number[] {
  const n = values.length, reach = Math.max(1, Math.floor(n * 0.018));
  // Twice over, so the hilltops are round. Then a little rock on the slopes.
  const smooth = average(average(values, reach), reach).map((s, i) => (values[i] >= 0 ? s * 0.96 + values[i] * 0.04 : s));
  const sorted = Float64Array.from(smooth.filter((s) => s >= 0)).sort();
  const low = sorted[0] ?? 0, high = sorted[Math.floor((sorted.length - 1) * 0.98)] ?? 1;
  // Measured against the service's own day. A steady service stays a plain, so small noise is not made into Alps.
  const range = Math.max(high - low, (sorted[sorted.length >> 1] ?? 1) * 0.4, 1);
  const toOutage = distance(values, DOWN), toNothing = distance(values, NO_CHECK), slope = Math.max(1, n * 0.012);
  return smooth.map((s, i) => {
    // A service that joined later rises from the plain.
    const ridge = LOW + lift + (s < 0 ? 0 : Math.min(1.15, Math.max(0, (s - low) / range))) * HEIGHT * ease(toNothing[i] / (slope * 4));
    return GROUND + (ridge - GROUND) * ease(toOutage[i] / slope);
  });
}

const ease = (t: number) => (t >= 1 ? 1 : t * t * (3 - 2 * t));

/** The average around each point. Negative values are not times, so they are left out. */
function average(values: number[], reach: number): number[] {
  let sum = 0, known = 0, before = -1;
  const add = (v: number | undefined, sign: number) => { if (v !== undefined && v >= 0) { sum += sign * v; known += sign; } };
  for (let j = 0; j < reach; j++) add(values[j], 1);
  return values.map((_, i) => {
    add(values[i + reach], 1);
    add(values[i - reach - 1], -1);
    return (before = known > 0 ? sum / known : before);
  });
}

/** How many minutes each point is from the nearest one with this value. */
function distance(values: number[], what: number): number[] {
  const n = values.length, far: number[] = Array(n);
  for (let i = 0, d = 9 * n; i < n; i++) far[i] = d = values[i] === what ? 0 : d + 1;
  for (let i = n - 1, d = 9 * n; i >= 0; i--) far[i] = Math.min(far[i], (d = values[i] === what ? 0 : d + 1));
  return far;
}
