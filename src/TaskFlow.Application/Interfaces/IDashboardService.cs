using TaskFlow.Application.DTOs.Dashboard;

namespace TaskFlow.Application.Interfaces;

public interface IDashboardService
{
    Task<DashboardSummaryDto> GetSummaryAsync(Guid currentUserId, CancellationToken cancellationToken = default);
}
