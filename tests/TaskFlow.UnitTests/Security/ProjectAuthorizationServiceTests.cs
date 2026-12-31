using Microsoft.AspNetCore.Identity;
using TaskFlow.Application.Common.Security;
using TaskFlow.Domain.Entities;
using TaskFlow.Domain.Enums;
using TaskFlow.Infrastructure.Security;
using TaskFlow.UnitTests.Infrastructure;

namespace TaskFlow.UnitTests.Security;

public sealed class ProjectAuthorizationServiceTests
{
    [Fact]
    public async Task CanViewProjectAsync_AdminCanViewExistingProject()
    {
        using var db = TestDbContextFactory.Create();
        var admin = await SeedUserAsync(db, "admin@test.local", "Admin", AppRoles.Admin);
        var owner = await SeedUserAsync(db, "owner@test.local", "Owner", AppRoles.ProjectManager);
        var project = SeedProject(db, ownerId: owner.Id);

        var sut = new ProjectAuthorizationService(db.Context);

        var result = await sut.CanViewProjectAsync(project.Id, admin.Id);

        Assert.True(result);
    }

    [Fact]
    public async Task CanViewProjectAsync_ReturnsFalseForMissingProjectOrInactiveUser()
    {
        using var db = TestDbContextFactory.Create();
        var admin = await SeedUserAsync(db, "admin@test.local", "Admin", AppRoles.Admin, isActive: false);
        var owner = await SeedUserAsync(db, "owner@test.local", "Owner", AppRoles.ProjectManager);
        var project = SeedProject(db, ownerId: owner.Id);

        var sut = new ProjectAuthorizationService(db.Context);

        Assert.False(await sut.CanViewProjectAsync(project.Id, admin.Id));
        Assert.False(await sut.CanViewProjectAsync(Guid.NewGuid(), (await SeedUserAsync(db, "admin2@test.local", "Admin2", AppRoles.Admin)).Id));
    }

    [Fact]
    public async Task CanManageProjectAsync_ProjectManagerMustBeOwnerOrMember()
    {
        using var db = TestDbContextFactory.Create();
        var pmOwner = await SeedUserAsync(db, "pm-owner@test.local", "PM Owner", AppRoles.ProjectManager);
        var pmMember = await SeedUserAsync(db, "pm-member@test.local", "PM Member", AppRoles.ProjectManager);
        var pmOutsider = await SeedUserAsync(db, "pm-outsider@test.local", "PM Outsider", AppRoles.ProjectManager);
        var member = await SeedUserAsync(db, "member@test.local", "Member", AppRoles.TeamMember);

        var project = SeedProject(db, ownerId: pmOwner.Id);
        db.Context.ProjectMembers.Add(new ProjectMember { ProjectId = project.Id, UserId = pmMember.Id, JoinedAt = DateTime.UtcNow });
        await db.Context.SaveChangesAsync();

        var sut = new ProjectAuthorizationService(db.Context);

        Assert.True(await sut.CanManageProjectAsync(project.Id, pmOwner.Id));
        Assert.True(await sut.CanManageProjectAsync(project.Id, pmMember.Id));
        Assert.False(await sut.CanManageProjectAsync(project.Id, pmOutsider.Id));
        Assert.False(await sut.CanManageProjectAsync(project.Id, member.Id));
    }

    [Fact]
    public async Task CanUpdateTaskStatusAsync_AllowsAssigneeTeamMemberButNotUnassignedMember()
    {
        using var db = TestDbContextFactory.Create();
        var pm = await SeedUserAsync(db, "pm@test.local", "PM", AppRoles.ProjectManager);
        var assignee = await SeedUserAsync(db, "assignee@test.local", "Assignee", AppRoles.TeamMember);
        var otherMember = await SeedUserAsync(db, "other@test.local", "Other", AppRoles.TeamMember);
        var outsider = await SeedUserAsync(db, "outsider@test.local", "Outsider", AppRoles.TeamMember);

        var project = SeedProject(db, ownerId: pm.Id);
        db.Context.ProjectMembers.AddRange(
            new ProjectMember { ProjectId = project.Id, UserId = assignee.Id, JoinedAt = DateTime.UtcNow },
            new ProjectMember { ProjectId = project.Id, UserId = otherMember.Id, JoinedAt = DateTime.UtcNow });
        var task = SeedTask(db, project.Id, assignee.Id, pm.Id);
        await db.Context.SaveChangesAsync();

        var sut = new ProjectAuthorizationService(db.Context);

        Assert.True(await sut.CanUpdateTaskStatusAsync(task.Id, pm.Id));
        Assert.True(await sut.CanUpdateTaskStatusAsync(task.Id, assignee.Id));
        Assert.False(await sut.CanUpdateTaskStatusAsync(task.Id, otherMember.Id));
        Assert.False(await sut.CanUpdateTaskStatusAsync(task.Id, outsider.Id));
    }

    [Fact]
    public async Task CanCommentOnTaskAsync_MirrorsStatusPermissionRules()
    {
        using var db = TestDbContextFactory.Create();
        var admin = await SeedUserAsync(db, "admin@test.local", "Admin", AppRoles.Admin);
        var assignee = await SeedUserAsync(db, "assignee@test.local", "Assignee", AppRoles.TeamMember);
        var other = await SeedUserAsync(db, "other@test.local", "Other", AppRoles.TeamMember);
        var owner = await SeedUserAsync(db, "owner@test.local", "Owner", AppRoles.ProjectManager);

        var project = SeedProject(db, ownerId: owner.Id);
        db.Context.ProjectMembers.Add(new ProjectMember { ProjectId = project.Id, UserId = assignee.Id, JoinedAt = DateTime.UtcNow });
        var task = SeedTask(db, project.Id, assignee.Id, admin.Id);
        await db.Context.SaveChangesAsync();

        var sut = new ProjectAuthorizationService(db.Context);

        Assert.True(await sut.CanCommentOnTaskAsync(task.Id, admin.Id));
        Assert.True(await sut.CanCommentOnTaskAsync(task.Id, assignee.Id));
        Assert.False(await sut.CanCommentOnTaskAsync(task.Id, other.Id));
        Assert.False(await sut.CanCommentOnTaskAsync(Guid.NewGuid(), admin.Id));
    }

    private static async Task<ApplicationUser> SeedUserAsync(
        SqliteTestDbContext db,
        string email,
        string displayName,
        string role,
        bool isActive = true)
    {
        var roleEntity = await db.Context.Roles.FindAsync(NormalizeRoleId(role));
        if (roleEntity is null)
        {
            roleEntity = new IdentityRole<Guid>
            {
                Id = NormalizeRoleId(role),
                Name = role,
                NormalizedName = role.ToUpperInvariant(),
                ConcurrencyStamp = Guid.NewGuid().ToString()
            };
            db.Context.Roles.Add(roleEntity);
        }

        var user = new ApplicationUser
        {
            Id = Guid.NewGuid(),
            UserName = email,
            NormalizedUserName = email.ToUpperInvariant(),
            Email = email,
            NormalizedEmail = email.ToUpperInvariant(),
            DisplayName = displayName,
            IsActive = isActive,
            CreatedAt = DateTime.UtcNow,
            SecurityStamp = Guid.NewGuid().ToString()
        };

        db.Context.Users.Add(user);
        db.Context.UserRoles.Add(new IdentityUserRole<Guid> { UserId = user.Id, RoleId = roleEntity.Id });
        await db.Context.SaveChangesAsync();
        return user;
    }

    private static Guid NormalizeRoleId(string role)
    {
        return role switch
        {
            AppRoles.Admin => Guid.Parse("00000000-0000-0000-0000-000000000001"),
            AppRoles.ProjectManager => Guid.Parse("00000000-0000-0000-0000-000000000002"),
            AppRoles.TeamMember => Guid.Parse("00000000-0000-0000-0000-000000000003"),
            _ => Guid.NewGuid()
        };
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
        db.Context.SaveChanges();
        return project;
    }

    private static TaskItem SeedTask(SqliteTestDbContext db, Guid projectId, Guid? assigneeId, Guid createdById)
    {
        var task = new TaskItem
        {
            Id = Guid.NewGuid(),
            ProjectId = projectId,
            Title = "Task",
            Status = TaskItemStatus.Todo,
            Priority = TaskPriority.Medium,
            AssigneeId = assigneeId,
            CreatedById = createdById,
            OrderIndex = 0,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };
        db.Context.TaskItems.Add(task);
        db.Context.SaveChanges();
        return task;
    }
}
