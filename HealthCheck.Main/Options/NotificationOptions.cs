using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace HealthCheck.Main.Options
{
    public class NotificationOptions
    {
        public bool IsEnabled { get; set; }
        public SmtpOptions Smtp { get; set; }
        public long IntervalMinutes { get; set; }
        public List<string> To { get; set; }
    }
    public class SmtpOptions
    {
        public string Host { get; set; }
        public int Port { get; set; }
        public bool UseSsl { get; set; }
        public string Username { get; set; }
        public string Password { get; set; }
        public string FromAddress { get; set; }
    }
}
