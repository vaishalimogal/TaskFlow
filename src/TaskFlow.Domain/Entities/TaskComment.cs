namespace TaskFlow.Domain.Entities;

public class TaskComment
{
    public Guid Id { get; set; }
    public Guid TaskId { get; set; }
    public Guid AuthorId { get; set; }
    public string Body { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }

    public TaskItem Task { get; set; } = null!;
    public ApplicationUser Author { get; set; } = null!;
}
