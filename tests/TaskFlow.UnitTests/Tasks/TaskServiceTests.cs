using TaskFlow.Application.Common.Exceptions;
using TaskFlow.Application.DTOs.Realtime;
using TaskFlow.Application.DTOs.Tasks;
using TaskFlow.Application.Interfaces;
using TaskFlow.Domain.Entities;
using TaskFlow.Domain.Enums;
using TaskFlow.Infrastructure.Services;
using TaskFlow.UnitTests.Infrastructure;

namespace TaskFlow.UnitTests.Tasks;

public sealed class TaskServiceTests
{
    [Fact]
    public async Task ListByProjectAsync_ReturnsTasksOrderedByStatusThenOrderIndex()
    {
        using var db = TestDbContextFactory.Create();
        var owner = SeedUser(db, "owner@test.local", "Owner");
        var project = SeedProject(db, owner.Id);
        SeedTask(db, project.Id, owner.Id, "Todo 2", TaskItemStatus.Todo, 2, DateTime.UtcNow.AddMinutes(-2));
        SeedTask(db, project.Id, owner.Id, "InProgress 0", TaskItemStatus.InProgress, 0, DateTime.UtcNow.AddMinutes(-10));
        SeedTask(db, project.Id, owner.Id, "Todo 0", TaskItemStatus.Todo, 0, DateTime.UtcNow.AddMinutes(-5));
        SeedTask(db, project.Id, owner.Id, "Todo 1", TaskItemStatus.Todo, 1, DateTime.UtcNow.AddMinutes(-1));
        await db.Context.SaveChangesAsync();

        var sut = CreateSut(db);

        var result = await sut.ListByProjectAsync(project.Id, new TaskListQuery(), owner.Id);

        Assert.Equal(
            new[] { "Todo 0", "Todo 1", "Todo 2", "InProgress 0" },
            result.Select(x => x.Title).ToArray());
    }

    [Fact]
    public async Task ListByProjectAsync_AppliesFilters()
    {
        using var db = TestDbContextFactory.Create();
        var owner = SeedUser(db, "owner@test.local", "Owner");
        var assignee = SeedUser(db, "assignee@test.local", "Assignee");
        var project = SeedProject(db, owner.Id);
        SeedTask(db, project.Id, owner.Id, "Alpha", TaskItemStatus.Todo, 0, DateTime.UtcNow, assigneeId: assignee.Id, priority: TaskPriority.High, dueDate: new DateTime(2026, 5, 1));
        SeedTask(db, project.Id, owner.Id, "Beta", TaskItemStatus.Done, 0, DateTime.UtcNow, assigneeId: owner.Id, priority: TaskPriority.Low, dueDate: new DateTime(2026, 6, 1));
        SeedTask(db, project.Id, owner.Id, "Alphabet", TaskItemStatus.Todo, 1, DateTime.UtcNow, assigneeId: assignee.Id, priority: TaskPriority.High, dueDate: new DateTime(2026, 7, 1));
        await db.Context.SaveChangesAsync();

        var sut = CreateSut(db);

        var result = await sut.ListByProjectAsync(project.Id, new TaskListQuery
        {
            Status = TaskItemStatus.Todo,
            AssigneeId = assignee.Id,
            Priority = TaskPriority.High,
            DueDateFrom = new DateTime(2026, 4, 1),
            DueDateTo = new DateTime(2026, 6, 1),
            Search = "Alpha"
        }, owner.Id);

        var item = Assert.Single(result);
        Assert.Equal("Alpha", item.Title);
    }

    [Fact]
    public async Task CreateAsync_CreatesTodoTaskAtEndOfColumn()
    {
        using var db = TestDbContextFactory.Create();
        var owner = SeedUser(db, "owner@test.local", "Owner");
        var project = SeedProject(db, owner.Id);
        SeedTask(db, project.Id, owner.Id, "Existing", TaskItemStatus.Todo, 2, DateTime.UtcNow);
        await db.Context.SaveChangesAsync();

        var sut = CreateSut(db);

        var created = await sut.CreateAsync(project.Id, new TaskCreateRequest("New task", "desc", TaskPriority.High, null, null), owner.Id);

        Assert.Equal(TaskItemStatus.Todo, created.Status);
        Assert.Equal(3, created.OrderIndex);
        Assert.Equal("New task", created.Title);

        var stored = db.Context.TaskItems.Single(t => t.Id == created.Id);
        Assert.Equal(3, stored.OrderIndex);
    }

    [Fact]
    public async Task MoveStatusAsync_MovesTaskAcrossColumnsAndReordersBoth()
    {
        using var db = TestDbContextFactory.Create();
        var owner = SeedUser(db, "owner@test.local", "Owner");
        var project = SeedProject(db, owner.Id);
        var todo1 = SeedTask(db, project.Id, owner.Id, "Todo 1", TaskItemStatus.Todo, 0, DateTime.UtcNow.AddMinutes(-3));
        var todo2 = SeedTask(db, project.Id, owner.Id, "Todo 2", TaskItemStatus.Todo, 1, DateTime.UtcNow.AddMinutes(-2));
        var prog1 = SeedTask(db, project.Id, owner.Id, "Prog 1", TaskItemStatus.InProgress, 0, DateTime.UtcNow.AddMinutes(-1));
        await db.Context.SaveChangesAsync();

        var notifier = new FakeRealtimeNotifier();
        var sut = CreateSut(db, notifier: notifier);

        var result = await sut.MoveStatusAsync(todo2.Id, new TaskStatusMoveRequest(TaskItemStatus.InProgress, 0), owner.Id);

        Assert.Equal(TaskItemStatus.InProgress, result.Status);
        Assert.Equal(0, result.OrderIndex);

        var tasks = db.Context.TaskItems.Where(t => t.ProjectId == project.Id).ToList();
        Assert.Equal(0, tasks.Single(t => t.Id == todo1.Id).OrderIndex);
        Assert.Equal(TaskItemStatus.Todo, tasks.Single(t => t.Id == todo1.Id).Status);
        Assert.Equal(0, tasks.Single(t => t.Id == todo2.Id).OrderIndex);
        Assert.Equal(TaskItemStatus.InProgress, tasks.Single(t => t.Id == todo2.Id).Status);
        Assert.Equal(1, tasks.Single(t => t.Id == prog1.Id).OrderIndex);
        Assert.Equal(TaskItemStatus.InProgress, tasks.Single(t => t.Id == prog1.Id).Status);

        var activity = db.Context.TaskActivities.Single(a => a.TaskId == todo2.Id && a.Type == ActivityType.StatusChanged);
        Assert.Equal(nameof(TaskItemStatus.Todo), activity.OldValue);
        Assert.Equal(nameof(TaskItemStatus.InProgress), activity.NewValue);

        var evt = Assert.Single(notifier.StatusChanged);
        Assert.Equal(todo2.Id, evt.TaskId);
        Assert.Equal(TaskItemStatus.Todo, evt.OldStatus);
        Assert.Equal(TaskItemStatus.InProgress, evt.NewStatus);
    }

    [Fact]
    public async Task MoveStatusAsync_ReordersWithinSameColumnAndClampsIndex()
    {
        using var db = TestDbContextFactory.Create();
        var owner = SeedUser(db, "owner@test.local", "Owner");
        var project = SeedProject(db, owner.Id);
        var t1 = SeedTask(db, project.Id, owner.Id, "T1", TaskItemStatus.Todo, 0, DateTime.UtcNow.AddMinutes(-3));
        var t2 = SeedTask(db, project.Id, owner.Id, "T2", TaskItemStatus.Todo, 1, DateTime.UtcNow.AddMinutes(-2));
        var t3 = SeedTask(db, project.Id, owner.Id, "T3", TaskItemStatus.Todo, 2, DateTime.UtcNow.AddMinutes(-1));
        await db.Context.SaveChangesAsync();

        var sut = CreateSut(db);

        var result = await sut.MoveStatusAsync(t1.Id, new TaskStatusMoveRequest(TaskItemStatus.Todo, 99), owner.Id);

        Assert.Equal(2, result.OrderIndex);

        var tasks = db.Context.TaskItems.Where(t => t.ProjectId == project.Id).OrderBy(t => t.OrderIndex).ToList();
        Assert.Equal(new[] { t2.Id, t3.Id, t1.Id }, tasks.Select(t => t.Id).ToArray());
        Assert.False(db.Context.TaskActivities.Any(a => a.Type == ActivityType.StatusChanged));
    }

    [Fact]
    public async Task MoveOrderAsync_UsesExistingStatus()
    {
        using var db = TestDbContextFactory.Create();
        var owner = SeedUser(db, "owner@test.local", "Owner");
        var project = SeedProject(db, owner.Id);
        var t1 = SeedTask(db, project.Id, owner.Id, "T1", TaskItemStatus.InReview, 0, DateTime.UtcNow.AddMinutes(-2));
        var t2 = SeedTask(db, project.Id, owner.Id, "T2", TaskItemStatus.InReview, 1, DateTime.UtcNow.AddMinutes(-1));
        await db.Context.SaveChangesAsync();

        var sut = CreateSut(db);

        var result = await sut.MoveOrderAsync(t2.Id, new TaskOrderMoveRequest(0), owner.Id);

        Assert.Equal(TaskItemStatus.InReview, result.Status);
        Assert.Equal(0, result.OrderIndex);
        Assert.Equal(1, db.Context.TaskItems.Single(t => t.Id == t1.Id).OrderIndex);
    }

    [Fact]
    public async Task MoveStatusAsync_ThrowsForbiddenWhenUserCannotUpdateStatus()
    {
        using var db = TestDbContextFactory.Create();
        var owner = SeedUser(db, "owner@test.local", "Owner");
        var project = SeedProject(db, owner.Id);
        var task = SeedTask(db, project.Id, owner.Id, "T1", TaskItemStatus.Todo, 0, DateTime.UtcNow);
        await db.Context.SaveChangesAsync();

        var sut = CreateSut(db, auth: new FakeProjectAuthorizationService(canView: true, canManage: false, canUpdateStatus: false));

        await Assert.ThrowsAsync<ForbiddenAppException>(() =>
            sut.MoveStatusAsync(task.Id, new TaskStatusMoveRequest(TaskItemStatus.Done, 0), owner.Id));
    }

    [Fact]
    public async Task CreateAsync_ThrowsValidationWhenAssigneeNotProjectMember()
    {
        using var db = TestDbContextFactory.Create();
        var owner = SeedUser(db, "owner@test.local", "Owner");
        var outsider = SeedUser(db, "outsider@test.local", "Outsider");
        var project = SeedProject(db, owner.Id);
        await db.Context.SaveChangesAsync();

        var sut = CreateSut(db);

        var ex = await Assert.ThrowsAsync<ValidationAppException>(() =>
            sut.CreateAsync(project.Id, new TaskCreateRequest("New task", null, TaskPriority.Medium, outsider.Id, null), owner.Id));

        Assert.Contains("assigneeId", ex.Errors.Keys);
    }

    private static TaskService CreateSut(
        SqliteTestDbContext db,
        IProjectAuthorizationService? auth = null,
        ITaskFlowRealtimeNotifier? notifier = null)
    {
        return new TaskService(
            db.Context,
            auth ?? new FakeProjectAuthorizationService(canView: true, canManage: true, canUpdateStatus: true),
            notifier ?? new FakeRealtimeNotifier());
    }

    private static ApplicationUser SeedUser(SqliteTestDbContext db, string email, string displayName)
    {
        var user = new ApplicationUser
        {
            Id = Guid.NewGuid(),
            UserName = email,
            NormalizedUserName = email.ToUpperInvariant(),
            Email = email,
            NormalizedEmail = email.ToUpperInvariant(),
            DisplayName = displayName,
            IsActive = true,
            CreatedAt = DateTime.UtcNow,
            SecurityStamp = Guid.NewGuid().ToString()
        };
        db.Context.Users.Add(user);
        return user;
    }

    private static Project SeedProject(SqliteTestDbContext db, Guid ownerId)
    {
        var project = new Project
        {
            Id = Guid.NewGuid(),
            Name = "Project",
            OwnerId = ownerId,
            CreatedAt = DateTime.UtcNow
        };
        db.Context.Projects.Add(project);
        return project;
    }

    private static TaskItem SeedTask(
        SqliteTestDbContext db,
        Guid projectId,
        Guid createdById,
        string title,
        TaskItemStatus status,
        int orderIndex,
        DateTime createdAt,
        Guid? assigneeId = null,
        TaskPriority priority = TaskPriority.Medium,
        DateTime? dueDate = null)
    {
        var task = new TaskItem
        {
            Id = Guid.NewGuid(),
            ProjectId = projectId,
            Title = title,
            Status = status,
            Priority = priority,
            AssigneeId = assigneeId,
            CreatedById = createdById,
            OrderIndex = orderIndex,
            DueDate = dueDate,
            CreatedAt = createdAt,
            UpdatedAt = createdAt
        };
        db.Context.TaskItems.Add(task);
        return task;
    }

    private sealed class FakeProjectAuthorizationService : IProjectAuthorizationService
    {
        private readonly bool _canView;
        private readonly bool _canManage;
        private readonly bool _canUpdateStatus;

        public FakeProjectAuthorizationService(bool canView, bool canManage, bool canUpdateStatus)
        {
            _canView = canView;
            _canManage = canManage;
            _canUpdateStatus = canUpdateStatus;
        }

        public Task<bool> CanViewProjectAsync(Guid projectId, Guid userId, CancellationToken cancellationToken = default) => Task.FromResult(_canView);
        public Task<bool> CanManageProjectAsync(Guid projectId, Guid userId, CancellationToken cancellationToken = default) => Task.FromResult(_canManage);
        public Task<bool> CanManageTasksAsync(Guid projectId, Guid userId, CancellationToken cancellationToken = default) => Task.FromResult(_canManage);
        public Task<bool> CanUpdateTaskStatusAsync(Guid taskId, Guid userId, CancellationToken cancellationToken = default) => Task.FromResult(_canUpdateStatus);
        public Task<bool> CanCommentOnTaskAsync(Guid taskId, Guid userId, CancellationToken cancellationToken = default) => Task.FromResult(_canUpdateStatus);
    }

    private sealed class FakeRealtimeNotifier : ITaskFlowRealtimeNotifier
    {
        public List<TaskCreatedRealtimeDto> Created { get; } = new();
        public List<TaskUpdatedRealtimeDto> Updated { get; } = new();
        public List<TaskStatusChangedRealtimeDto> StatusChanged { get; } = new();
        public List<TaskAssignedRealtimeDto> Assigned { get; } = new();
        public List<TaskDeletedRealtimeDto> Deleted { get; } = new();
        public List<TaskCommentAddedRealtimeDto> Comments { get; } = new();
        public List<NotificationReceivedRealtimeDto> Notifications { get; } = new();

        public Task NotifyTaskCreatedAsync(TaskCreatedRealtimeDto payload, CancellationToken cancellationToken = default)
        {
            Created.Add(payload);
            return Task.CompletedTask;
        }

        public Task NotifyTaskUpdatedAsync(TaskUpdatedRealtimeDto payload, CancellationToken cancellationToken = default)
        {
            Updated.Add(payload);
            return Task.CompletedTask;
        }

        public Task NotifyTaskStatusChangedAsync(TaskStatusChangedRealtimeDto payload, CancellationToken cancellationToken = default)
        {
            StatusChanged.Add(payload);
            return Task.CompletedTask;
        }

        public Task NotifyTaskAssignedAsync(TaskAssignedRealtimeDto payload, CancellationToken cancellationToken = default)
        {
            Assigned.Add(payload);
            return Task.CompletedTask;
        }

        public Task NotifyTaskDeletedAsync(TaskDeletedRealtimeDto payload, CancellationToken cancellationToken = default)
        {
            Deleted.Add(payload);
            return Task.CompletedTask;
        }

        public Task NotifyTaskCommentAddedAsync(TaskCommentAddedRealtimeDto payload, CancellationToken cancellationToken = default)
        {
            Comments.Add(payload);
            return Task.CompletedTask;
        }

        public Task NotifyNotificationReceivedAsync(NotificationReceivedRealtimeDto payload, CancellationToken cancellationToken = default)
        {
            Notifications.Add(payload);
            return Task.CompletedTask;
        }
    }
}
