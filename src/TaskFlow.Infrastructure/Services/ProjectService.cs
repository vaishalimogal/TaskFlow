using Microsoft.EntityFrameworkCore;
using TaskFlow.Application.Common.Exceptions;
using TaskFlow.Application.Common.Security;
using TaskFlow.Application.DTOs.Common;
using TaskFlow.Application.DTOs.Projects;
using TaskFlow.Application.Interfaces;
using TaskFlow.Application.Validators;
using TaskFlow.Domain.Entities;
using TaskFlow.Domain.Enums;
using TaskFlow.Infrastructure.Data;

namespace TaskFlow.Infrastructure.Services;

public sealed class ProjectService : IProjectService
{
    private readonly TaskFlowDbContext _dbContext;
    private readonly ICurrentUserService _currentUserService;
    private readonly IProjectAuthorizationService _projectAuthorizationService;

    public ProjectService(
        TaskFlowDbContext dbContext,
        ICurrentUserService currentUserService,
        IProjectAuthorizationService projectAuthorizationService)
    {
        _dbContext = dbContext;
        _currentUserService = currentUserService;
        _projectAuthorizationService = projectAuthorizationService;
    }

    public async Task<PagedResult<ProjectListItemDto>> ListAsync(ProjectListQuery query, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        var normalized = ProjectRequestValidator.NormalizeListQuery(query);

        var projects = _dbContext.Projects.AsNoTracking();

        if (!IsAdmin())
        {
            projects = projects.Where(p => p.OwnerId == currentUserId || p.Members.Any(m => m.UserId == currentUserId));
        }

        if (!string.IsNullOrWhiteSpace(normalized.Search))
        {
            var search = normalized.Search;
            projects = projects.Where(p => p.Name.Contains(search));
        }

        if (normalized.TeamId.HasValue)
        {
            projects = projects.Where(p => p.TeamId == normalized.TeamId.Value);
        }

        var totalCount = await projects.CountAsync(cancellationToken);

        var items = await projects
            .OrderByDescending(p => p.CreatedAt)
            .ThenBy(p => p.Name)
            .Skip((normalized.Page - 1) * normalized.PageSize)
            .Take(normalized.PageSize)
            .Select(p => new ProjectListItemDto(
                p.Id,
                p.Name,
                p.Description,
                p.TeamId,
                p.OwnerId,
                p.Owner.DisplayName,
                p.StartDate,
                p.EndDate,
                p.CreatedAt,
                p.Tasks.Count,
                p.Tasks.Count(t => t.Status == TaskItemStatus.Done)))
            .ToListAsync(cancellationToken);

        return new PagedResult<ProjectListItemDto>(items, normalized.Page, normalized.PageSize, totalCount);
    }

    public async Task<ProjectDetailDto> GetByIdAsync(Guid projectId, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        await EnsureCanViewProjectAsync(projectId, currentUserId, cancellationToken);

        return await GetProjectDetailAsync(projectId, cancellationToken);
    }

    public async Task<ProjectDetailDto> CreateAsync(ProjectCreateRequest request, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        EnsureCanCreateProject();
        ProjectRequestValidator.ValidateCreate(request);

        if (request.TeamId.HasValue)
        {
            await EnsureTeamExistsAsync(request.TeamId.Value, cancellationToken);
        }

        var project = new Project
        {
            Id = Guid.NewGuid(),
            Name = request.Name.Trim(),
            Description = NormalizeDescription(request.Description),
            TeamId = request.TeamId,
            OwnerId = currentUserId,
            StartDate = request.StartDate,
            EndDate = request.EndDate,
            CreatedAt = DateTime.UtcNow
        };

        _dbContext.Projects.Add(project);
        _dbContext.ProjectMembers.Add(new ProjectMember
        {
            ProjectId = project.Id,
            UserId = currentUserId,
            JoinedAt = DateTime.UtcNow
        });

        await _dbContext.SaveChangesAsync(cancellationToken);

        return await GetProjectDetailAsync(project.Id, cancellationToken);
    }

    public async Task<ProjectDetailDto> UpdateAsync(Guid projectId, ProjectUpdateRequest request, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        ProjectRequestValidator.ValidateUpdate(request);
        await EnsureCanManageProjectAsync(projectId, currentUserId, cancellationToken);

        var project = await _dbContext.Projects.FirstOrDefaultAsync(p => p.Id == projectId, cancellationToken);
        if (project is null)
        {
            throw new NotFoundAppException("Project not found.");
        }

        if (request.TeamId.HasValue)
        {
            await EnsureTeamExistsAsync(request.TeamId.Value, cancellationToken);
        }

        project.Name = request.Name.Trim();
        project.Description = NormalizeDescription(request.Description);
        project.TeamId = request.TeamId;
        project.StartDate = request.StartDate;
        project.EndDate = request.EndDate;
        project.UpdatedAt = DateTime.UtcNow;

        await _dbContext.SaveChangesAsync(cancellationToken);

        return await GetProjectDetailAsync(project.Id, cancellationToken);
    }

    public async Task DeleteAsync(Guid projectId, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        await EnsureCanManageProjectAsync(projectId, currentUserId, cancellationToken);

        var strategy = _dbContext.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            await using var transaction = await _dbContext.Database.BeginTransactionAsync(cancellationToken);

            var project = await _dbContext.Projects.FirstOrDefaultAsync(p => p.Id == projectId, cancellationToken);
            if (project is null)
            {
                throw new NotFoundAppException("Project not found.");
            }

            await _dbContext.Notifications
                .Where(n => n.RelatedProjectId == projectId)
                .ExecuteUpdateAsync(setters => setters.SetProperty(n => n.RelatedProjectId, (Guid?)null), cancellationToken);

            await _dbContext.TaskActivities
                .Where(a => a.ProjectId == projectId)
                .ExecuteDeleteAsync(cancellationToken);

            _dbContext.Projects.Remove(project);
            await _dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        });
    }

    public async Task<ProjectDetailDto> AddMemberAsync(Guid projectId, ProjectMemberAddRequest request, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        ProjectRequestValidator.ValidateAddMember(request);
        await EnsureCanManageProjectAsync(projectId, currentUserId, cancellationToken);

        var projectExists = await _dbContext.Projects.AsNoTracking().AnyAsync(p => p.Id == projectId, cancellationToken);
        if (!projectExists)
        {
            throw new NotFoundAppException("Project not found.");
        }

        var userExists = await _dbContext.Users.AsNoTracking().AnyAsync(u => u.Id == request.UserId, cancellationToken);
        if (!userExists)
        {
            throw new NotFoundAppException("User not found.");
        }

        var alreadyMember = await _dbContext.ProjectMembers
            .AsNoTracking()
            .AnyAsync(m => m.ProjectId == projectId && m.UserId == request.UserId, cancellationToken);
        if (alreadyMember)
        {
            throw new ConflictAppException("User is already a member of this project.");
        }

        _dbContext.ProjectMembers.Add(new ProjectMember
        {
            ProjectId = projectId,
            UserId = request.UserId,
            JoinedAt = DateTime.UtcNow
        });

        await _dbContext.SaveChangesAsync(cancellationToken);

        return await GetProjectDetailAsync(projectId, cancellationToken);
    }

    public async Task RemoveMemberAsync(Guid projectId, Guid userId, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        if (userId == Guid.Empty)
        {
            throw new ValidationAppException(new Dictionary<string, string[]>
            {
                ["userId"] = ["UserId is required."]
            });
        }

        await EnsureCanManageProjectAsync(projectId, currentUserId, cancellationToken);

        var member = await _dbContext.ProjectMembers
            .FirstOrDefaultAsync(m => m.ProjectId == projectId && m.UserId == userId, cancellationToken);
        if (member is null)
        {
            var projectExists = await _dbContext.Projects.AsNoTracking().AnyAsync(p => p.Id == projectId, cancellationToken);
            if (!projectExists)
            {
                throw new NotFoundAppException("Project not found.");
            }

            throw new NotFoundAppException("Project member not found.");
        }

        _dbContext.ProjectMembers.Remove(member);
        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    private async Task<ProjectDetailDto> GetProjectDetailAsync(Guid projectId, CancellationToken cancellationToken)
    {
        var project = await _dbContext.Projects
            .AsNoTracking()
            .Where(p => p.Id == projectId)
            .Select(p => new ProjectDetailDto(
                p.Id,
                p.Name,
                p.Description,
                p.TeamId,
                p.Team != null ? p.Team.Name : null,
                p.OwnerId,
                p.Owner.DisplayName,
                p.StartDate,
                p.EndDate,
                p.CreatedAt,
                p.UpdatedAt,
                p.Tasks.Count,
                p.Tasks.Count(t => t.Status == TaskItemStatus.Done),
                p.Members
                    .OrderBy(m => m.User.DisplayName)
                    .Select(m => new ProjectMemberDto(
                        m.UserId,
                        m.User.DisplayName,
                        m.User.Email ?? string.Empty,
                        m.JoinedAt))
                    .ToList()))
            .FirstOrDefaultAsync(cancellationToken);

        if (project is null)
        {
            throw new NotFoundAppException("Project not found.");
        }

        return project;
    }

    private async Task EnsureCanViewProjectAsync(Guid projectId, Guid currentUserId, CancellationToken cancellationToken)
    {
        var exists = await _dbContext.Projects.AsNoTracking().AnyAsync(p => p.Id == projectId, cancellationToken);
        if (!exists)
        {
            throw new NotFoundAppException("Project not found.");
        }

        var canView = await _projectAuthorizationService.CanViewProjectAsync(projectId, currentUserId, cancellationToken);
        if (!canView)
        {
            throw new ForbiddenAppException("You do not have access to this project.");
        }
    }

    private async Task EnsureCanManageProjectAsync(Guid projectId, Guid currentUserId, CancellationToken cancellationToken)
    {
        var exists = await _dbContext.Projects.AsNoTracking().AnyAsync(p => p.Id == projectId, cancellationToken);
        if (!exists)
        {
            throw new NotFoundAppException("Project not found.");
        }

        var canManage = await _projectAuthorizationService.CanManageProjectAsync(projectId, currentUserId, cancellationToken);
        if (!canManage)
        {
            throw new ForbiddenAppException("You do not have permission to manage this project.");
        }
    }

    private async Task EnsureTeamExistsAsync(Guid teamId, CancellationToken cancellationToken)
    {
        var exists = await _dbContext.Teams.AsNoTracking().AnyAsync(t => t.Id == teamId, cancellationToken);
        if (!exists)
        {
            throw new ValidationAppException(new Dictionary<string, string[]>
            {
                ["teamId"] = ["Team not found."]
            });
        }
    }

    private void EnsureCanCreateProject()
    {
        if (IsAdmin() || _currentUserService.IsInRole(AppRoles.ProjectManager))
        {
            return;
        }

        throw new ForbiddenAppException("Only administrators or project managers can create projects.");
    }

    private void EnsureCurrentUser(Guid currentUserId)
    {
        if (currentUserId == Guid.Empty)
        {
            throw new UnauthorizedAppException("Invalid user context.");
        }
    }

    private bool IsAdmin()
    {
        return _currentUserService.IsInRole(AppRoles.Admin);
    }

    private static string? NormalizeDescription(string? description)
    {
        if (string.IsNullOrWhiteSpace(description))
        {
            return null;
        }

        return description.Trim();
    }
}
