using System.Text;
using HealthCheck.Main.Models;

namespace HealthCheck.Ui.Services
{
    /// <summary>
    /// One service's day as a mountain ridge, one point a minute. Higher is slower, and a valley down to the ground is time it was down.
    /// Coordinates: x is minutes since the start, y runs from 0 (top) to 1000 (bottom).
    /// </summary>
    /// <param name="Path">The ridge as an SVG path, closed along the bottom.</param>
    /// <param name="Values">The real response times for the graph: milliseconds, "-" when down, "?" when there was no check.</param>
    public record Ridge(string Service, string Path, string Values);

    public static class Landscape
    {
        private const int Down = -1, NoCheck = -2;
        private const double Ground = 60, Low = 110, Height = 270;

        /// <summary>How many steps the picture is wide. At least one, so a single check still draws flat ground.</summary>
        public static int Width(DateTime from, DateTime until) => Math.Max(1, (int)(until - from).TotalMinutes);

        public static IReadOnlyList<Ridge> Ridges(IReadOnlyList<List<HealthCheckPingResult>> services, DateTime from, int width)
        {
            var step = services.Count < 2 ? 0 : Math.Min(110, 240.0 / (services.Count - 1)); // each ridge stands behind the one before
            return services.Select((checks, i) =>
            {
                var values = PerMinute(checks, from, width + 1);
                return new Ridge(checks[0].ServiceKey, Path(Heights(values, i * step)),
                    string.Join(' ', values.Select(v => v switch { Down => "-", NoCheck => "?", _ => v.ToString() })));
            }).ToList();
        }

        private static int[] PerMinute(List<HealthCheckPingResult> checks, DateTime from, int count)
        {
            var values = new int[count];
            Array.Fill(values, NoCheck);
            foreach (var c in checks)
            {
                var at = Math.Clamp((int)(c.Timestamp - from).TotalMinutes, 0, count - 1);
                if (values[at] != Down) values[at] = c.IsHealthy ? Math.Max(values[at], c.DurationMs) : Down;
            }
            // Checks drift by a few seconds, so now and then a minute has none. That is not a gap.
            for (int i = 1, missing = 0; i < count; i++)
            {
                missing = values[i] == NoCheck ? missing + 1 : 0;
                if (missing is 1 or 2 && values[i - 1] != NoCheck) values[i] = values[i - 1];
            }
            return values;
        }

        private static double[] Heights(int[] values, double lift)
        {
            var n = values.Length;
            var reach = Math.Max(1, (int)(n * .018));
            // Twice over, so the hilltops are round.
            var smooth = Average(Average(values.Select(v => (double)v).ToArray(), reach), reach);
            for (var i = 0; i < n; i++)
                if (values[i] >= 0) smooth[i] = smooth[i] * .96 + values[i] * .04; // a little rock on the slopes
            var sorted = smooth.Where(s => s >= 0).Order().ToArray();
            var flat = sorted.Length == 0;
            double low = flat ? 0 : sorted[0], high = flat ? 1 : sorted[(int)((sorted.Length - 1) * .98)];
            // Measured against the service's own day. A steady service stays a plain, so small noise is not made into Alps.
            var range = Math.Max(Math.Max(high - low, flat ? 1 : sorted[sorted.Length / 2] * .4), 1);

            var toOutage = Distance(values, Down);
            var toNothing = Distance(values, NoCheck);
            var slope = Math.Max(1, n * .012);

            return smooth.Select((s, i) =>
            {
                var ridge = Low + lift + (s < 0 ? 0 : Math.Clamp((s - low) / range, 0, 1.15)) * Height * Ease(toNothing[i] / (slope * 4)); // a service that joined later rises from the plain
                return Ground + (ridge - Ground) * Ease(toOutage[i] / slope);
            }).ToArray();
        }

        private static double Ease(double t) => t >= 1 ? 1 : t * t * (3 - 2 * t);

        /// <summary>The average around each point. Negative values are not times, so they are left out.</summary>
        private static double[] Average(double[] values, int reach)
        {
            var averages = new double[values.Length];
            double before = -1;
            for (var i = 0; i < values.Length; i++)
            {
                double sum = 0; var known = 0;
                for (var j = Math.Max(0, i - reach); j <= Math.Min(values.Length - 1, i + reach); j++)
                    if (values[j] >= 0) { sum += values[j]; known++; }
                averages[i] = before = known > 0 ? sum / known : before;
            }
            return averages;
        }

        /// <summary>How many minutes each point is from the nearest one with this value.</summary>
        private static int[] Distance(int[] values, int what)
        {
            var n = values.Length;
            var distance = new int[n];
            for (int i = 0, d = 9 * n; i < n; i++) distance[i] = d = values[i] == what ? 0 : d + 1;
            for (int i = n - 1, d = 9 * n; i >= 0; i--) distance[i] = Math.Min(distance[i], d = values[i] == what ? 0 : d + 1);
            return distance;
        }

        private static string Path(double[] heights)
        {
            var path = new StringBuilder("M0 1000L");
            for (var i = 0; i < heights.Length; i++) path.Append(i).Append(' ').Append((int)(1000 - heights[i])).Append(' ');
            return path.Append(heights.Length - 1).Append(" 1000Z").ToString();
        }
    }
}
