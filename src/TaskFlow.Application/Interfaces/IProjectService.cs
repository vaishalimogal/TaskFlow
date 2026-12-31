using TaskFlow.Application.DTOs.Common;
using TaskFlow.Application.DTOs.Projects;

namespace TaskFlow.Application.Interfaces;

public interface IProjectService
{
    Task<PagedResult<ProjectListItemDto>> ListAsync(ProjectListQuery query, Guid currentUserId, CancellationToken cancellationToken = default);
    Task<ProjectDetailDto> GetByIdAsync(Guid projectId, Guid currentUserId, CancellationToken cancellationToken = default);
    Task<ProjectDetailDto> CreateAsync(ProjectCreateRequest request, Guid currentUserId, CancellationToken cancellationToken = default);
    Task<ProjectDetailDto> UpdateAsync(Guid projectId, ProjectUpdateRequest request, Guid currentUserId, CancellationToken cancellationToken = default);
    Task DeleteAsync(Guid projectId, Guid currentUserId, CancellationToken cancellationToken = default);
    Task<ProjectDetailDto> AddMemberAsync(Guid projectId, ProjectMemberAddRequest request, Guid currentUserId, CancellationToken cancellationToken = default);
    Task RemoveMemberAsync(Guid projectId, Guid userId, Guid currentUserId, CancellationToken cancellationToken = default);
}
