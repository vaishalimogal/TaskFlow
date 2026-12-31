using TaskFlow.Application.DTOs.Teams;

namespace TaskFlow.Application.Interfaces;

public interface ITeamService
{
    Task<IReadOnlyList<TeamListItemDto>> ListAsync(Guid currentUserId, CancellationToken cancellationToken = default);
    Task<TeamDetailDto> GetByIdAsync(Guid teamId, Guid currentUserId, CancellationToken cancellationToken = default);
    Task<TeamDetailDto> CreateAsync(TeamCreateRequest request, Guid currentUserId, CancellationToken cancellationToken = default);
    Task<TeamDetailDto> UpdateAsync(Guid teamId, TeamUpdateRequest request, Guid currentUserId, CancellationToken cancellationToken = default);
    Task DeleteAsync(Guid teamId, Guid currentUserId, CancellationToken cancellationToken = default);
    Task<TeamDetailDto> AddMemberAsync(Guid teamId, TeamMemberAddRequest request, Guid currentUserId, CancellationToken cancellationToken = default);
    Task RemoveMemberAsync(Guid teamId, Guid userId, Guid currentUserId, CancellationToken cancellationToken = default);
}
