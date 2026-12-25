# HealthCheck

A status page that draws your day as a landscape. It checks your services once a minute, and each service's response times become a mountain ridge.

- **The mountains:** higher is slower. A steep valley down to the ground is time the service was down.
- **The sky:** it follows the visitor's clock. It turns red when something is down, amber when something is slow, and foggy when the checks have stopped.
- **The graph:** "See the numbers" turns the same ridges into a precise graph, with response times, uptime and outages. Add `#numbers` to the address to open it directly.

The page is drawn on the server, holds no live connection per visitor, and loads nothing from other sites.

## Run it

You need the [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0).

```
dotnet run --project HealthCheck.Ui
```

Or build `HealthCheck.Ui/Dockerfile` from the root of the repository.

## Say what to check

Use `appsettings.json` or environment variables:

```
HealthChecks__Apis__0__Key=Website
HealthChecks__Apis__0__Endpoint=https://example.com/
HealthChecks__Apis__0__IsEnabled=true
```

The key is the name visitors see. The first service is the ridge in front.

The site the page is about:

```
StatusPage__SiteName=example.com
StatusPage__SiteUrl=https://example.com/
StatusPage__CodeUrl=
```

Results are kept in memory for a day, so a restart clears them and the mountains grow back.

## One service or two

- **One:** run only `HealthCheck.Ui`. It does the checks itself. This is the default.
- **Two:** set `HealthCheckApi__BaseUrl` on the UI, and it reads the results from `HealthCheck.Api`.

## On Cloudflare, for free

`HealthCheck.Cloudflare` is the same page as a Cloudflare Worker. A timer runs the checks once a minute and D1 keeps the last 24 hours, so there is no server to pay for and an update keeps the history. It uses the files in `HealthCheck.Ui/wwwroot`.

```
cd HealthCheck.Cloudflare
npm install
npx wrangler d1 migrations apply health-check --local
npm run dev
```

Say what to check, and at which address, in `wrangler.jsonc`. Put your own database id there, and `npm run deploy` puts it live. Locally the timer does not run by itself: open `/cdn-cgi/handler/scheduled` for one check.

## Where things are

- `HealthCheck.Main`: the checks, their schedule and the last day of results
- `HealthCheck.Ui/Services/Landscape.cs`: turns a day of checks into ridges
- `HealthCheck.Ui/Components/StatusPage.razor`: the page
- `HealthCheck.Ui/wwwroot/status.js`: the graph, and new results every minute
- `HealthCheck.Api`: the same checks as a separate API

## License

This project is licensed under the MIT License. The typeface, Young Serif, has its own license in `HealthCheck.Ui/wwwroot/young-serif-license.txt`.
