namespace HealthCheck.Ui.Services
{
    /// <summary>Which site this page is about. Set in appsettings.json or with StatusPage__SiteName and so on.</summary>
    public class StatusPageOptions
    {
        public string SiteName { get; set; } = "";
        public string SiteUrl { get; set; } = "";
        public string CodeUrl { get; set; } = "";
    }
}
