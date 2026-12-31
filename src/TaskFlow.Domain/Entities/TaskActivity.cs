using TaskFlow.Domain.Enums;

namespace TaskFlow.Domain.Entities;

public class TaskActivity
{
    public Guid Id { get; set; }
    public Guid TaskId { get; set; }
    public Guid ProjectId { get; set; }
    public Guid ActorId { get; set; }
    public ActivityType Type { get; set; }
    public string? OldValue { get; set; }
    public string? NewValue { get; set; }
    public DateTime CreatedAt { get; set; }

    public TaskItem Task { get; set; } = null!;
    public Project Project { get; set; } = null!;
    public ApplicationUser Actor { get; set; } = null!;
}
