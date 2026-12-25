using System.Globalization;
using HealthCheck.Main.Models;

namespace HealthCheck.Ui.Services
{
    public enum State { Up, Slow, Down, Unknown }

    public record Incident(string Service, DateTime From, DateTime? Until);

    /// <param name="TypicalMs">The middle response time of the day. Null when no check has passed.</param>
    public record ServiceView(string Name, State State, int DurationMs, int? TypicalMs, int? SlowestMs, string Uptime);

    /// <summary>Turns the stored results into what the page says and draws.</summary>
    public class StatusView
    {
        private const int SlowMs = 3000;
        private static readonly TimeSpan TooOld = TimeSpan.FromMinutes(4); // checks run every minute

        public IReadOnlyList<ServiceView> Services { get; }
        public IReadOnlyList<Incident> Incidents { get; }
        public IReadOnlyList<Ridge> Ridges { get; } = [];
        public DateTime From { get; }
        public DateTime LastCheck { get; }
        public int Width { get; } = 1;

        public StatusView(IReadOnlyList<HealthCheckPingResult> results, DateTime now)
        {
            var groups = results.GroupBy(r => r.ServiceKey).Select(g => g.OrderBy(r => r.Timestamp).ToList()).ToList();
            Services = groups.Select(g => View(g, now)).ToList();
            Incidents = groups.SelectMany(IncidentsOf).OrderByDescending(p => p.From).ToList();
            if (results.Count == 0) return;
            From = results.Min(r => r.Timestamp);
            LastCheck = results.Max(r => r.Timestamp);
            Width = Landscape.Width(From, LastCheck);
            Ridges = Landscape.Ridges(groups, From, Width);
        }

        public State State =>
            Services.Count == 0 ? State.Unknown
            : Services.Any(s => s.State == State.Down) ? State.Down
            : Services.Any(s => s.State == State.Unknown) ? State.Unknown
            : Services.Any(s => s.State == State.Slow) ? State.Slow
            : State.Up;

        public string Headline => State switch
        {
            State.Up => "Clear skies.",
            State.Down => About(State.Down, "has gone dark.", "services have gone dark."),
            State.Slow => About(State.Slow, "is moving slowly.", "services are moving slowly."),
            _ => Services.Count == 0 ? "Waiting for first light." : "Lost in the fog.",
        };

        /// <summary>The same in plain words, for the tab title and the line under the headline.</summary>
        public string Plain => State switch
        {
            State.Up => Services.Count == 1 ? $"{Services[0].Name} is up" : Services.Count == 2 ? "Both services are up" : $"All {Services.Count} services are up",
            State.Down => About(State.Down, "is down", "services are down"),
            State.Slow => About(State.Slow, "is up but slow", "services are up but slow"),
            _ => Services.Count == 0 ? "No checks yet" : "The checks have stopped",
        };

        /// <summary>The longest finished outage, named on the picture.</summary>
        public Incident? Longest => Incidents.Where(i => i.Until is not null).MaxBy(i => i.Until - i.From);

        public double Minute(DateTime at) => (at - From).TotalMinutes;

        private string About(State state, string one, string many)
        {
            var names = Services.Where(s => s.State == state).Select(s => s.Name).ToList();
            return names.Count == 1 ? $"{names[0]} {one}" : $"{names.Count} {many}";
        }

        private static State Of(HealthCheckPingResult r) => !r.IsHealthy ? State.Down : r.DurationMs > SlowMs ? State.Slow : State.Up;

        private static ServiceView View(List<HealthCheckPingResult> all, DateTime now)
        {
            var latest = all[^1];
            var state = now - latest.Timestamp > TooOld ? State.Unknown : Of(latest);
            // Rounded down, so one failed check never shows as 100%.
            var uptime = Math.Floor(10000.0 * all.Count(r => r.IsHealthy) / all.Count) / 100;
            var times = all.Where(r => r.IsHealthy).Select(r => r.DurationMs).Order().ToList();
            return new ServiceView(latest.ServiceKey, state, latest.DurationMs, times.Count == 0 ? null : times[times.Count / 2], times.Count == 0 ? null : times[^1],
                uptime.ToString("0.##", CultureInfo.InvariantCulture) + "%");
        }

        // Failed checks in a row are one incident.
        private static IEnumerable<Incident> IncidentsOf(List<HealthCheckPingResult> all)
        {
            DateTime? from = null;
            foreach (var r in all)
            {
                if (!r.IsHealthy) from ??= r.Timestamp;
                else if (from is { } start) { yield return new Incident(r.ServiceKey, start, r.Timestamp); from = null; }
            }
            if (from is { } open) yield return new Incident(all[^1].ServiceKey, open, null);
        }
    }
}
