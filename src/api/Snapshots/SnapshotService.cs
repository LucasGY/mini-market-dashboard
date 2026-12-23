using Microsoft.EntityFrameworkCore;

public enum Operation { Read, Initialize, Refresh }

public class SnapshotService(MarketDb db, Generator generator, TimeProvider clock, ILogger<SnapshotService> logger)
{
    static readonly SemaphoreSlim Writers = new(1);

    static IResult Error(int status, string code) =>
        Results.Problem(statusCode: status, title: "Snapshot operation failed",
            extensions: new Dictionary<string, object?> { ["code"] = code });

    public async Task<IResult> Run(Operation operation, CancellationToken request)
    {
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(request);
        deadline.CancelAfter(TimeSpan.FromSeconds(5));
        var ct = deadline.Token;
        bool locked = false;
        long? revision = null;
        var failure = "storage_unavailable";
        try
        {
            if (operation != Operation.Read)
            {
                await Writers.WaitAsync(ct);
                locked = true;
            }
            var row = await db.LatestSnapshot.AsNoTracking().SingleOrDefaultAsync(ct);
            revision = row?.Revision;
            failure = "snapshot_invalid";
            var previous = row?.Read();
            if (operation == Operation.Read)
                return previous == null ? Results.NoContent() : Results.Ok(previous);
            if (operation == Operation.Initialize && previous != null) return Results.Ok(previous);
            if (operation == Operation.Refresh && previous == null) return Error(409, "snapshot_missing");

            failure = "generation_failed";
            var pair = generator.Generate(row == null);
            var now = clock.GetUtcNow().ToUnixTimeMilliseconds();
            var response = Rules.Validate((revision ?? 0) + 1, now, pair);
            if (now < row?.GeneratedAtUtcMs) return Error(409, "snapshot_conflict");

            failure = "storage_unavailable";
            if (row == null) db.Add(row = new Snapshot());
            else db.Attach(row);
            row.Revision = response.Revision;
            row.GeneratedAtUtcMs = now;
            row.SpxCloseHundredths = pair[0].Close;
            row.SpxLevelHundredths = pair[0].Level;
            row.NdxCloseHundredths = pair[1].Close;
            row.NdxLevelHundredths = pair[1].Level;
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            await db.SaveChangesAsync(ct);
            ct.ThrowIfCancellationRequested();
            await transaction.CommitAsync(ct);
            return previous == null ? Results.Created("/api/snapshot", response) : Results.Ok(response);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "{Operation} failed at revision {Revision}", operation, revision);
            if (ct.IsCancellationRequested || ex is OperationCanceledException) return Error(503, "operation_timeout");
            if (ex is DbUpdateConcurrencyException) return Error(409, "snapshot_conflict");
            return Error(failure == "storage_unavailable" ? 503 : 500, failure);
        }
        finally { if (locked) Writers.Release(); }
    }
}
