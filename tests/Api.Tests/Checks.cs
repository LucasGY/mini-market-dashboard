using Xunit;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using System.Net.Http.Json;

public class Checks : IDisposable
{
    static CancellationToken Token => TestContext.Current.CancellationToken;
    const string Get = "/api/indices", Init = "/api/snapshot/initialize", Refresh = "/api/snapshot/refresh";
    readonly string directory = Directory.CreateTempSubdirectory().FullName;
    readonly Source source = new();
    readonly Clock clock = new();
    readonly Fault fault = new();

    class Source : Generator
    {
        public int Calls;
        public Func<Sample[]>? Script;
        public override Sample[] Generate(bool initial)
        {
            Calls++;
            return Script?.Invoke() ?? base.Generate(true);
        }
    }
    class Clock : TimeProvider
    {
        public long Ms = 1797885000000;
        public override DateTimeOffset GetUtcNow() => DateTimeOffset.FromUnixTimeMilliseconds(Ms);
    }
    class Fault : SaveChangesInterceptor
    {
        public Exception? Error;
        public override ValueTask<int> SavedChangesAsync(SaveChangesCompletedEventData data, int result,
            CancellationToken cancellationToken = default) =>
            Error == null ? ValueTask.FromResult(result) : throw Error;
    }

    WebApplicationFactory<Program> Host() => new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
    {
        b.UseSetting("DatabasePath", Path.Combine(directory, "test.db"));
        b.ConfigureServices(s =>
        {
            s.AddSingleton<Generator>(source);
            s.AddSingleton<TimeProvider>(clock);
            s.ConfigureDbContext<MarketDb>(options => options.AddInterceptors(fault));
        });
    });
    public void Dispose() => Directory.Delete(directory, true);

    [Fact]
    public async Task AC01_AC02_AC06_ConcurrentInitAndRestart()
    {
        string saved;
        using (var host = Host())
        {
            using var client = host.CreateClient();
            Assert.Equal(204, (int)(await client.GetAsync(Get, Token)).StatusCode);
            Assert.Equal(409, (int)(await client.PostAsync(Refresh, null, Token)).StatusCode);
            var replies = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => client.PostAsync(Init, null, Token)));
            Assert.Single(replies, r => (int)r.StatusCode == 201);
            Assert.Equal(1, source.Calls);
            saved = await client.GetStringAsync(Get, Token);
            foreach (var reply in replies) Assert.Equal(saved, await reply.Content.ReadAsStringAsync(Token));
            Assert.Equal(2, (await client.GetFromJsonAsync<Response>(Get, Token))!.Indices.Length);
        }
        source.Script = () => throw new Exception();
        using var restarted = Host();
        using var reader = restarted.CreateClient();
        Assert.Equal(saved, await reader.GetStringAsync("/api/snapshot", Token));
        Assert.Equal(1, source.Calls);
    }

    [Theory]
    [InlineData(582000, -3)]
    [InlineData(618000, 3)]
    [InlineData(612000, 2)]
    [InlineData(599999, 0)]
    [InlineData(600030, .01)]
    [InlineData(599970, -.01)]
    public void AC03_AC04_AC05_AC08_Rounding(long level, double expected)
    {
        var result = Rules.Validate(1, 1, [new("SPX", 600000, level), new("NDX", 2000000, 1970000)]);
        Assert.Equal((decimal)expected, result.Indices[0].DailyChangePercent);
        Assert.Equal(-1.5m, result.Indices[1].DailyChangePercent);
    }

    [Fact]
    public async Task AC07_AC08_AC09_AC14_AC15_RejectInvalidCandidates()
    {
        using var host = Host();
        using var client = host.CreateClient();
        source.Script = () => [];
        Assert.Equal(500, (int)(await client.PostAsync(Init, null, Token)).StatusCode);
        source.Script = null;
        var saved = await (await client.PostAsync(Init, null, Token)).Content.ReadAsStringAsync(Token);
        var sp = new Sample("SPX", 600000, 600000);
        var nd = new Sample("NDX", 2000000, 2000000);
        Sample[][] invalid = [[sp],[sp,sp],[sp,nd with { Symbol="X" }],[sp with { Close=0 },nd],
            [sp with { Level=581999 },nd],[sp with { Level=618001 },nd]];
        foreach (var pair in invalid)
        {
            source.Script = () => pair;
            Assert.Equal(500, (int)(await client.PostAsync(Refresh, null, Token)).StatusCode);
        }
        source.Script = null;
        clock.Ms--;
        Assert.Equal(409, (int)(await client.PostAsync(Refresh, null, Token)).StatusCode);
        clock.Ms = 0;
        Assert.Equal(500, (int)(await client.PostAsync(Refresh, null, Token)).StatusCode);
        Assert.Equal(saved, await client.GetStringAsync(Get, Token));
    }

    [Fact]
    public async Task AC10_RollbackAndRecover()
    {
        string saved;
        using (var host = Host())
        {
            using var client = host.CreateClient();
            saved = await (await client.PostAsync(Init, null, Token)).Content.ReadAsStringAsync(Token);
            foreach (var ex in new Exception[] { new IOException(), new OperationCanceledException() })
            {
                fault.Error = ex;
                Assert.Equal(503, (int)(await client.PostAsync(Refresh, null, Token)).StatusCode);
                Assert.Equal(saved, await client.GetStringAsync(Get, Token));
            }
        }
        fault.Error = null;
        using var restarted = Host();
        using var reader = restarted.CreateClient();
        Assert.Equal(saved, await reader.GetStringAsync(Get, Token));
        await reader.PostAsync(Refresh, null, Token);
        Assert.Equal(2, (await reader.GetFromJsonAsync<Response>(Get, Token))!.Revision);
    }

    [Fact]
    public async Task AC13_ReadFailure()
    {
        using var host = Host();
        using var client = host.CreateClient();
        var saved = await (await client.PostAsync(Init, null, Token)).Content.ReadAsStringAsync(Token);
        using var scope = host.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<MarketDb>();
        await db.Database.ExecuteSqlRawAsync("ALTER TABLE LatestSnapshot RENAME TO Hidden", Token);
        Assert.Equal(503, (int)(await client.GetAsync(Get, Token)).StatusCode);
        Assert.Equal(1, source.Calls);
        await db.Database.ExecuteSqlRawAsync("ALTER TABLE Hidden RENAME TO LatestSnapshot", Token);
        Assert.Equal(saved, await client.GetStringAsync(Get, Token));
    }
}
