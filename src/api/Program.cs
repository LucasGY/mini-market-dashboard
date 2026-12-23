using Microsoft.EntityFrameworkCore;
using Microsoft.Data.Sqlite;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<Generator>();
builder.Services.AddScoped<SnapshotService>();
builder.Services.AddDbContext<MarketDb>((services, options) =>
{
    var file = services.GetRequiredService<IConfiguration>()["DatabasePath"]
        ?? Path.Combine(builder.Environment.ContentRootPath, "data", "dashboard.db");
    Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(file))!);
    options.UseSqlite(new SqliteConnectionStringBuilder { DataSource = file, DefaultTimeout = 2 }.ToString());
});
var app = builder.Build();
using (var scope = app.Services.CreateScope())
    scope.ServiceProvider.GetRequiredService<MarketDb>().Database.Migrate();

app.Use(async (context, next) =>
{
    context.Response.Headers.CacheControl = "no-store";
    await next();
});
foreach (var path in new[] { "/api/snapshot", "/api/indices" })
    app.MapGet(path, (SnapshotService service, CancellationToken ct) => service.Run(Operation.Read, ct));
app.MapPost("/api/snapshot/initialize", (SnapshotService service, CancellationToken ct) => service.Run(Operation.Initialize, ct));
app.MapPost("/api/snapshot/refresh", (SnapshotService service, CancellationToken ct) => service.Run(Operation.Refresh, ct));
app.Run();

public partial class Program { }
