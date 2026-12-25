using HealthCheck.Main.Extensions;
using HealthCheck.Ui.Components;
using HealthCheck.Ui.Services;
using Microsoft.AspNetCore.Http.HttpResults;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.ConfigureKestrel(kestrel =>
{
    kestrel.AddServerHeader = false;
    kestrel.Limits.MaxRequestBodySize = 0; // nothing here accepts data
});

// Pages are finished on the server. There is no live connection per visitor, so many visitors cost little.
builder.Services.AddRazorComponents();
builder.Services.AddResponseCompression(options => options.EnableForHttps = true); // safe: the page holds no secrets and repeats no visitor input
builder.Services.AddOutputCache(); // a crowd shares one drawing
builder.Services.Configure<StatusPageOptions>(builder.Configuration.GetSection("StatusPage"));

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
    builder.Services.AddHttpClient<IResultsSource, ApiResults>(client =>
    {
        client.BaseAddress = new Uri(apiBaseUrl);
        client.Timeout = TimeSpan.FromSeconds(5);
    });
}

var app = builder.Build();

app.UseExceptionHandler(errors => errors.Run(context => context.Response.WriteAsync("Something went wrong. Try again in a minute.")));
app.Use((context, next) =>
{
    context.Response.OnStarting(() =>
    {
        var headers = context.Response.Headers;
        headers.ContentSecurityPolicy = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
        headers.XContentTypeOptions = "nosniff";
        headers.StrictTransportSecurity = "max-age=31536000";
        headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
        headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()";
        headers["Cross-Origin-Opener-Policy"] = "same-origin";
        return Task.CompletedTask;
    });
    return next();
});
app.UseResponseCompression();
app.UseStatusCodePages("text/plain", "Nothing here. The status page is at /");
app.UseStaticFiles(new StaticFileOptions { OnPrepareResponse = file => file.Context.Response.Headers.CacheControl = "public, max-age=300" });

app.UseOutputCache();

string[] reading = ["GET", "HEAD"];
app.MapMethods("/", reading, (HttpContext context) =>
{
    context.Response.Headers.CacheControl = "no-store";
    return new RazorComponentResult<StatusPage>();
}).CacheOutput(policy => policy.Expire(TimeSpan.FromSeconds(2)).SetVaryByQuery([]));
app.MapMethods("/healthz", reading, () => "ok");

app.Run();
