using HealthCheck.Main.Models;
using HealthCheck.Main.Services;

namespace HealthCheck.Ui.Services
{
    /// <summary>Where the dashboard gets its results from.</summary>
    public interface IResultsSource
    {
        Task<IReadOnlyList<HealthCheckPingResult>> GetAsync(CancellationToken cancellationToken);
    }

    /// <summary>The checks run inside this app.</summary>
    public class LocalResults(IHealthCheckHistoryStore history) : IResultsSource
    {
        public Task<IReadOnlyList<HealthCheckPingResult>> GetAsync(CancellationToken cancellationToken) =>
            Task.FromResult(history.GetAllHistory(DateTime.UtcNow.AddDays(-1)));
    }

    /// <summary>The checks run in a separate HealthCheck.Api.</summary>
    public class ApiResults(HttpClient http) : IResultsSource
    {
        public async Task<IReadOnlyList<HealthCheckPingResult>> GetAsync(CancellationToken cancellationToken) =>
            await http.GetFromJsonAsync<List<HealthCheckPingResult>>("api/healthchecks", cancellationToken) ?? [];
    }
}
