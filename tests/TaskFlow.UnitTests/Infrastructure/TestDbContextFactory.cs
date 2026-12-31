using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using TaskFlow.Domain.Entities;
using TaskFlow.Infrastructure.Data;

namespace TaskFlow.UnitTests.Infrastructure;

internal static class TestDbContextFactory
{
    public static SqliteTestDbContext Create()
    {
        var connection = new SqliteConnection("DataSource=:memory:");
        connection.Open();

        var options = new DbContextOptionsBuilder<TaskFlowDbContext>()
            .UseSqlite(connection)
            .Options;

        var context = new TestTaskFlowDbContext(options);
        context.Database.EnsureCreated();
        return new SqliteTestDbContext(context, connection);
    }
}

internal sealed class TestTaskFlowDbContext : TaskFlowDbContext
{
    public TestTaskFlowDbContext(DbContextOptions<TaskFlowDbContext> options) : base(options)
    {
    }

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        builder.Entity<TaskItem>()
            .Property(x => x.RowVersion)
            .IsRowVersion()
            .IsConcurrencyToken()
            .ValueGeneratedNever()
            .HasDefaultValue(new byte[] { 1 });
    }
}

internal sealed class SqliteTestDbContext : IDisposable
{
    public SqliteTestDbContext(TaskFlowDbContext context, SqliteConnection connection)
    {
        Context = context;
        Connection = connection;
    }

    public TaskFlowDbContext Context { get; }
    private SqliteConnection Connection { get; }

    public void Dispose()
    {
        Context.Dispose();
        Connection.Dispose();
    }
}
