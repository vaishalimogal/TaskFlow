using TaskFlow.Domain.Enums;

namespace TaskFlow.Application.DTOs.Dashboard;

public sealed record DashboardSummaryDto(
    int TotalProjects,
    int TotalTasks,
    int TodoTasks,
    int InProgressTasks,
    int InReviewTasks,
    int DoneTasks,
    int OverdueTasks,
    int MyAssignedTasks,
    IReadOnlyList<DashboardRecentTaskDto> RecentTasks);

public sealed record DashboardRecentTaskDto(
    Guid Id,
    Guid ProjectId,
    string ProjectName,
    string Title,
    TaskItemStatus Status,
    TaskPriority Priority,
    DateTime? DueDate,
    DateTime UpdatedAt);
