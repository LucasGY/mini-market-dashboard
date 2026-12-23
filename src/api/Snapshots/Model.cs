using Microsoft.EntityFrameworkCore;

public sealed class Snapshot
{
    public int Id { get; init; } = 1;
    public long Revision { get; set; }
    public long GeneratedAtUtcMs { get; set; }
    public long SpxCloseHundredths { get; set; }
    public long SpxLevelHundredths { get; set; }
    public long NdxCloseHundredths { get; set; }
    public long NdxLevelHundredths { get; set; }

    public Response Read() => Rules.Validate(Revision, GeneratedAtUtcMs,
        [new("SPX", SpxCloseHundredths, SpxLevelHundredths),
         new("NDX", NdxCloseHundredths, NdxLevelHundredths)]);
}

public class MarketDb(DbContextOptions<MarketDb> options) : DbContext(options)
{
    public DbSet<Snapshot> LatestSnapshot => Set<Snapshot>();
    protected override void OnModelCreating(ModelBuilder builder)
    {
        var row = builder.Entity<Snapshot>();
        row.Property(x => x.Id).ValueGeneratedNever();
        row.Property(x => x.Revision).IsConcurrencyToken();
        row.ToTable("LatestSnapshot", t =>
        {
            t.HasCheckConstraint("Singleton", "Id = 1 AND Revision > 0 AND GeneratedAtUtcMs > 0");
            foreach (var key in new[] { "Spx", "Ndx" })
                t.HasCheckConstraint(key, $"{key}CloseHundredths > 0 AND 100 * {key}LevelHundredths BETWEEN 97 * {key}CloseHundredths AND 103 * {key}CloseHundredths");
        });
    }
}

public record Sample(string Symbol, long Close, long Level);
public record Observation(string Symbol, string Name, decimal Level, decimal DailyChangePercent);
public record Response(long Revision, DateTime GeneratedAtUtc, Observation[] Indices);

public static class Rules
{
    public const long Spx = 600000, Ndx = 2000000;
    public static Response Validate(long revision, long ms, Sample[] pair)
    {
        if (revision is <= 0 or > 9007199254740991 || ms is <= 0 or > 253402300799999 ||
            pair is not [{ Symbol: "SPX", Close: Spx }, { Symbol: "NDX", Close: Ndx }])
            throw new InvalidDataException();
        return new(revision, DateTimeOffset.FromUnixTimeMilliseconds(ms).UtcDateTime,
            pair.Select(x =>
            {
                if (x.Level < x.Close * 97 / 100 || x.Level > x.Close * 103 / 100)
                    throw new InvalidDataException();
                var change = Math.Round((x.Level - x.Close) * 100m / x.Close, 2, MidpointRounding.AwayFromZero);
                return new Observation(x.Symbol, x.Symbol == "SPX" ? "S&P 500" : "Nasdaq-100",
                    x.Level / 100m, change == 0 ? 0 : change);
            }).ToArray());
    }
}

public class Generator
{
    public virtual Sample[] Generate(bool initial) =>
        [new("SPX", Rules.Spx, initial ? 612000 : Next(Rules.Spx)),
         new("NDX", Rules.Ndx, initial ? 1970000 : Next(Rules.Ndx))];

    static long Next(long close) => Random.Shared.NextInt64(close * 97 / 100, close * 103 / 100 + 1);
}
