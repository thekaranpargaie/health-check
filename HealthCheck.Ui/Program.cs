using HealthCheck.Main.Extensions;
using HealthCheck.Ui.Components;
using HealthCheck.Ui.Services;

namespace HealthCheck.Ui
{
    public class Program
    {
        public static void Main(string[] args)
        {
            var builder = WebApplication.CreateBuilder(args);

            // Add services to the container.
            builder.Services.AddRazorComponents()
                .AddInteractiveServerComponents();
            // With HealthCheckApi__BaseUrl the results come from a separate HealthCheck.Api.
            // Without it, this app runs the checks itself, so one service is enough.
            var apiBaseUrl = builder.Configuration["HealthCheckApi:BaseUrl"];
            if (string.IsNullOrWhiteSpace(apiBaseUrl))
            {
                builder.Services.AddHealthCheck(builder.Configuration);
                builder.Services.AddSingleton<IResultsSource, LocalResults>();
            }
            else
            {
                builder.Services.AddHttpClient<IResultsSource, ApiResults>(client => client.BaseAddress = new Uri(apiBaseUrl));
            }

            var app = builder.Build();

            // Configure the HTTP request pipeline.
            if (!app.Environment.IsDevelopment())
            {
                app.UseExceptionHandler("/Error");
                // The default HSTS value is 30 days. You may want to change this for production scenarios, see https://aka.ms/aspnetcore-hsts.
                app.UseHsts();
            }

            app.UseHttpsRedirection();

            app.UseStaticFiles();
            app.UseAntiforgery();

            app.MapRazorComponents<App>()
                .AddInteractiveServerRenderMode();

            app.Run();
        }
    }
}
