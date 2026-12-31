using TaskFlow.Domain.Enums;

namespace TaskFlow.Domain.Entities;

public class Notification
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public NotificationType Type { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public Guid? RelatedProjectId { get; set; }
    public Guid? RelatedTaskId { get; set; }
    public bool IsRead { get; set; }
    public DateTime CreatedAt { get; set; }

    public ApplicationUser User { get; set; } = null!;
    public Project? RelatedProject { get; set; }
    public TaskItem? RelatedTask { get; set; }
}
