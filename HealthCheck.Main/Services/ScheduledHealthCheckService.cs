using HealthCheck.Main.Checks;
using HealthCheck.Main.Options;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using System.Net;
using System.Net.Mail;
using System.Text;

namespace HealthCheck.Main.Services
{
    public class ScheduledHealthCheckService : BackgroundService
    {
        private readonly IServiceProvider _serviceProvider;
        private readonly ILogger<ScheduledHealthCheckService> _logger;
        private readonly NotificationOptions _notificationOptions;

        // 1. Declare SmtpClient as a private field
        private readonly SmtpClient? _smtpClient; // only when email alerts are on

        // Polling interval (e.g. check every 1 minute)
        private readonly TimeSpan _checkInterval = TimeSpan.FromMinutes(1);
        private DateTime _lastNotificationSentAt = DateTime.MinValue;

        public ScheduledHealthCheckService(
            IServiceProvider serviceProvider,
            IOptions<HealthChecksOptions> options,
            ILogger<ScheduledHealthCheckService> logger)
        {
            _serviceProvider = serviceProvider;
            _logger = logger;
            _notificationOptions = options.Value.Notification;

            if (!_notificationOptions.IsEnabled) return;
            var smtp = _notificationOptions.Smtp;
            _smtpClient = new SmtpClient(smtp.Host, smtp.Port)
            {
                EnableSsl = smtp.UseSsl,
                Credentials = new NetworkCredential(smtp.Username, smtp.Password)
            };
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    using var scope = _serviceProvider.CreateScope();
                    var compositeHealthCheck = scope.ServiceProvider.GetRequiredService<CompositeHealthCheck>();

                    var result = await compositeHealthCheck.CheckHealthAsync(new HealthCheckContext(), stoppingToken);

                    if (result.Status != HealthStatus.Healthy)
                    {
                        _logger.LogWarning("Health check failed. Status: {Status}", result.Status);

                        if (ShouldSendNotification())
                        {
                            await SendNotificationEmailAsync(result, stoppingToken);
                            _lastNotificationSentAt = DateTime.UtcNow;
                        }
                    }
                    else
                    {
                        // Reset cooldown if service becomes healthy
                        _lastNotificationSentAt = DateTime.MinValue;
                    }
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Scheduled health check loop failed.");
                }

                await Task.Delay(_checkInterval, stoppingToken);
            }
        }

        private bool ShouldSendNotification()
        {
            if (!_notificationOptions.IsEnabled) return false;
            if (_lastNotificationSentAt == DateTime.MinValue) return true;

            var timeSinceLast = DateTime.UtcNow - _lastNotificationSentAt;
            return timeSinceLast >= TimeSpan.FromMinutes(_notificationOptions.IntervalMinutes);
        }

        private async Task SendNotificationEmailAsync(HealthCheckResult result, CancellationToken cancellationToken)
        {
            try
            {
                // --- BUILD THE EMAIL BODY ---
                var sb = new StringBuilder();
                sb.AppendLine($"Global Health Status: {result.Status.ToString().ToUpper()}");
                sb.AppendLine($"Summary: {result.Description}");
                sb.AppendLine(new string('-', 20));
                sb.AppendLine("Service Details:");
                sb.AppendLine();

                foreach (var entry in result.Data)
                {
                    var serviceName = entry.Key;
                    var statusAndDesc = entry.Value.ToString();
                    sb.AppendLine($"- {serviceName}: {statusAndDesc}");
                }

                if (result.Exception != null)
                {
                    sb.AppendLine();
                    sb.AppendLine("Root Exception:");
                    sb.AppendLine(result.Exception.Message);
                }
                // -----------------------------

                // 3. Create only the MailMessage here
                using var mailMessage = new MailMessage
                {
                    From = new MailAddress(_notificationOptions.Smtp.FromAddress),
                    Subject = $"[ALERT] Service Status: {result.Status}",
                    Body = sb.ToString(),
                    IsBodyHtml = false
                };

                _notificationOptions.To
                    .ForEach(email => mailMessage.To.Add(new MailAddress(email)));

                // 4. Use the instance field _smtpClient to send
                await _smtpClient!.SendMailAsync(mailMessage, cancellationToken);

                _logger.LogInformation("Alert email sent with detailed service breakdown.");
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to send alert email.");
            }
        }

        // 5. Override Dispose to clean up the SmtpClient
        public override void Dispose()
        {
            _smtpClient?.Dispose();
            base.Dispose();
        }
    }
}