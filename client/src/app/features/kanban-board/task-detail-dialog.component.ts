import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TaskDetailDto, TASK_PRIORITY_LABELS, TASK_STATUS_LABELS, TaskStatus } from '../../core/models/task.models';
import { TaskCommentDto } from '../../core/models/comment.models';
import { ActivityType, TaskActivityDto } from '../../core/models/activity.models';
import { TaskCommentsService } from '../../core/services/task-comments.service';
import { ActivityService } from '../../core/services/activity.service';
import { SignalRService } from '../../core/services/signalr.service';

export interface TaskDetailDialogData {
  task: TaskDetailDto;
  canManage: boolean;
}

export type TaskDetailDialogResult = { action: 'edit' | 'delete' } | null;

@Component({
  selector: 'app-task-detail-dialog',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatDividerModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
  ],
  template: `
    <div class="dialog-header">
      <div class="header-main">
        <p class="eyebrow">Task</p>
        <h2 mat-dialog-title class="title">{{ data.task.title }}</h2>
      </div>
      <div class="header-badges">
        <span class="badge" [attr.data-status]="data.task.status">{{ statusLabels[data.task.status] }}</span>
        <span class="badge priority" [attr.data-priority]="data.task.priority">{{ priorityLabels[data.task.priority] }}</span>
      </div>
    </div>

    <mat-dialog-content class="content">
      <div class="meta-grid">
        <div class="meta-item">
          <p class="meta-label">Assignee</p>
          <p class="meta-value">{{ data.task.assigneeDisplayName || 'Unassigned' }}</p>
        </div>
        <div class="meta-item">
          <p class="meta-label">Due date</p>
          <p class="meta-value" [class.overdue]="isOverdue(data.task.dueDate, data.task.status)">{{ formatDueDate(data.task.dueDate) }}</p>
        </div>
        <div class="meta-item">
          <p class="meta-label">Project</p>
          <p class="meta-value">{{ data.task.projectName }}</p>
        </div>
        <div class="meta-item">
          <p class="meta-label">Created by</p>
          <p class="meta-value">{{ data.task.createdByDisplayName }}</p>
        </div>
      </div>

      <mat-divider></mat-divider>

      <div class="section">
        <p class="section-label">Description</p>
        <p class="description">{{ data.task.description || 'No description.' }}</p>
      </div>

      <mat-divider></mat-divider>

      <div class="section">
        <p class="section-label">Comments</p>

        @if (commentsLoading()) {
          <div class="inline-state">
            <mat-spinner diameter="22"></mat-spinner>
            <span>Loading comments.</span>
          </div>
        } @else if (commentsError()) {
          <div class="inline-state inline-state-error">
            <mat-icon>error_outline</mat-icon>
            <span>{{ commentsError() }}</span>
            <button mat-button type="button" (click)="loadComments()">Try again</button>
          </div>
        } @else if (comments().length === 0) {
          <p class="empty-text">No comments yet.</p>
        } @else {
          <div class="comment-list">
            @for (comment of comments(); track comment.id) {
              <article class="comment-item">
                <div class="comment-header">
                  <span class="comment-author">{{ comment.authorDisplayName }}</span>
                  <span class="comment-time">{{ comment.createdAt | date: 'MMM d, y, h:mm a' }}</span>
                </div>
                <p class="comment-body">{{ comment.body }}</p>
              </article>
            }
          </div>
        }

        <div class="comment-form">
          <mat-form-field appearance="outline" class="comment-field">
            <mat-label>Add a comment</mat-label>
            <textarea
              matInput
              [formControl]="commentControl"
              rows="3"
              maxlength="2000"
              placeholder="Share an update or ask a question"
            ></textarea>
            <mat-hint align="end">{{ commentControl.value.length }}/2000</mat-hint>
          </mat-form-field>
          <div class="comment-form-actions">
            @if (commentSubmitError()) {
              <p class="form-error">{{ commentSubmitError() }}</p>
            }
            <button
              mat-flat-button
              type="button"
              (click)="submitComment()"
              [disabled]="commentControl.invalid || submittingComment()"
            >
              {{ submittingComment() ? 'Posting...' : 'Post comment' }}
            </button>
          </div>
        </div>
      </div>

      <mat-divider></mat-divider>

      <div class="section">
        <p class="section-label">Activity</p>
        @if (activityLoading()) {
          <div class="inline-state">
            <mat-spinner diameter="22"></mat-spinner>
            <span>Loading activity.</span>
          </div>
        } @else if (activityError()) {
          <div class="inline-state inline-state-error">
            <mat-icon>error_outline</mat-icon>
            <span>{{ activityError() }}</span>
            <button mat-button type="button" (click)="loadActivity()">Try again</button>
          </div>
        } @else if (activity().length === 0) {
          <p class="empty-text">No activity yet.</p>
        } @else {
          <div class="activity-list">
            @for (item of activity(); track item.id) {
              <div class="activity-item">
                <div class="activity-main">
                  <span class="activity-actor">{{ item.actorDisplayName }}</span>
                  <span class="activity-text">{{ describeActivity(item) }}</span>
                </div>
                <span class="activity-time">{{ item.createdAt | date: 'MMM d, y, h:mm a' }}</span>
              </div>
            }
          </div>
        }
      </div>

      <mat-divider></mat-divider>

      <div class="timestamps">
        <span>Created {{ data.task.createdAt | date: 'MMM d, y, h:mm a' }}</span>
        <span>Updated {{ data.task.updatedAt | date: 'MMM d, y, h:mm a' }}</span>
      </div>
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      @if (data.canManage) {
        <button mat-button type="button" class="danger-button" (click)="close({ action: 'delete' })">
          <mat-icon>delete</mat-icon>
          Delete
        </button>
        <button mat-stroked-button type="button" (click)="close({ action: 'edit' })">
          <mat-icon>edit</mat-icon>
          Edit
        </button>
      }
      <button mat-flat-button type="button" (click)="close(null)">Close</button>
    </mat-dialog-actions>
  `,
  styles: `
    .dialog-header {
      padding: 20px 24px 0;
      display: flex;
      justify-content: space-between;
      gap: 16px;
      align-items: flex-start;
      flex-wrap: wrap;
    }

    .header-main {
      min-width: 0;
      flex: 1;
    }

    .eyebrow {
      margin: 0 0 4px;
      font: var(--mat-sys-label-medium);
      color: var(--mat-sys-primary);
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }

    .title {
      margin: 0;
      padding: 0;
      font: var(--mat-sys-headline-small);
      color: var(--mat-sys-on-surface);
      line-height: 1.3;
      word-break: break-word;
    }

    .header-badges {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      padding-top: 4px;
    }

    .badge {
      display: inline-flex;
      align-items: center;
      padding: 4px 10px;
      border-radius: 999px;
      font: var(--mat-sys-label-medium);
      background: var(--mat-sys-surface-container-high);
      color: var(--mat-sys-on-surface-variant);
      white-space: nowrap;
    }

    .badge[data-status='0'] {
      background: var(--mat-sys-surface-container-high);
      color: var(--mat-sys-on-surface-variant);
    }

    .badge[data-status='1'] {
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
    }

    .badge[data-status='2'] {
      background: var(--mat-sys-tertiary-container);
      color: var(--mat-sys-on-tertiary-container);
    }

    .badge[data-status='3'] {
      background: var(--mat-sys-secondary-container);
      color: var(--mat-sys-on-secondary-container);
    }

    .priority[data-priority='2'] {
      background: #f9ece6;
      color: #8a3a1d;
    }

    .priority[data-priority='3'] {
      background: var(--mat-sys-error-container);
      color: var(--mat-sys-on-error-container);
    }

    .content {
      display: flex;
      flex-direction: column;
      gap: 16px;
      padding-top: 16px;
      min-width: min(620px, 80vw);
    }

    .meta-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;
    }

    .meta-label {
      margin: 0;
      font: var(--mat-sys-label-medium);
      color: var(--mat-sys-on-surface-variant);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .meta-value {
      margin: 4px 0 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface);
      word-break: break-word;
    }

    .meta-value.overdue {
      color: var(--mat-sys-error);
    }

    .section {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .section-label {
      margin: 0;
      font: var(--mat-sys-title-small);
      color: var(--mat-sys-on-surface);
    }

    .description {
      margin: 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
      white-space: pre-wrap;
      word-break: break-word;
      line-height: 1.5;
    }

    .inline-state {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
      flex-wrap: wrap;
    }

    .inline-state-error mat-icon {
      color: var(--mat-sys-error);
    }

    .empty-text {
      margin: 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
    }

    .comment-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .comment-item {
      padding: 12px 14px;
      border-radius: 8px;
      background: var(--mat-sys-surface-container-low);
      border: 1px solid var(--mat-sys-outline-variant);
    }

    .comment-header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 6px;
    }

    .comment-author {
      font: var(--mat-sys-label-large);
      color: var(--mat-sys-on-surface);
    }

    .comment-time {
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
    }

    .comment-body {
      margin: 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
      white-space: pre-wrap;
      word-break: break-word;
      line-height: 1.5;
    }

    .comment-form {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-top: 4px;
    }

    .comment-field {
      width: 100%;
    }

    .comment-form-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 12px;
      flex-wrap: wrap;
    }

    .form-error {
      margin: 0;
      margin-right: auto;
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-error);
    }

    .activity-list {
      display: flex;
      flex-direction: column;
    }

    .activity-item {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      padding: 10px 0;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }

    .activity-item:last-child {
      border-bottom: 0;
      padding-bottom: 0;
    }

    .activity-item:first-of-type {
      padding-top: 0;
    }

    .activity-main {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
      min-width: 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
    }

    .activity-actor {
      font-weight: 600;
      color: var(--mat-sys-on-surface);
    }

    .activity-text {
      word-break: break-word;
    }

    .activity-time {
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
      white-space: nowrap;
      flex-shrink: 0;
    }

    .timestamps {
      display: flex;
      gap: 16px;
      flex-wrap: wrap;
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
    }

    .danger-button {
      color: var(--mat-sys-error);
      margin-right: auto;
    }

    @media (max-width: 640px) {
      .content {
        min-width: 0;
      }

      .meta-grid {
        grid-template-columns: 1fr;
      }

      .activity-item {
        flex-direction: column;
        gap: 4px;
      }
    }
  `,
})
export class TaskDetailDialogComponent implements OnInit {
  protected readonly dialogRef = inject(MatDialogRef<TaskDetailDialogComponent, TaskDetailDialogResult>);
  protected readonly data = inject<TaskDetailDialogData>(MAT_DIALOG_DATA);
  private readonly commentsService = inject(TaskCommentsService);
  private readonly activityService = inject(ActivityService);
  private readonly signalRService = inject(SignalRService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly statusLabels = TASK_STATUS_LABELS;
  protected readonly priorityLabels = TASK_PRIORITY_LABELS;

  protected readonly comments = signal<TaskCommentDto[]>([]);
  protected readonly commentsLoading = signal(true);
  protected readonly commentsError = signal<string | null>(null);
  protected readonly submittingComment = signal(false);
  protected readonly commentSubmitError = signal<string | null>(null);

  protected readonly activity = signal<TaskActivityDto[]>([]);
  protected readonly activityLoading = signal(true);
  protected readonly activityError = signal<string | null>(null);

  protected readonly commentControl = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(2000)],
  });

  ngOnInit(): void {
    this.loadComments();
    this.loadActivity();

    this.signalRService.taskCommentAdded$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => {
        if (event.taskId !== this.data.task.id) {
          return;
        }
        this.loadComments(false);
        this.loadActivity(false);
      });
  }

  protected loadComments(showLoading = true): void {
    if (showLoading) {
      this.commentsLoading.set(true);
    }
    this.commentsError.set(null);
    this.commentsService.list(this.data.task.id).subscribe({
      next: (comments) => {
        this.comments.set(comments);
        this.commentsLoading.set(false);
      },
      error: (err: unknown) => {
        this.commentsError.set(this.extractErrorMessage(err, 'Could not load comments.'));
        this.commentsLoading.set(false);
      },
    });
  }

  protected loadActivity(showLoading = true): void {
    if (showLoading) {
      this.activityLoading.set(true);
    }
    this.activityError.set(null);
    this.activityService.listByTask(this.data.task.id).subscribe({
      next: (items) => {
        this.activity.set(items);
        this.activityLoading.set(false);
      },
      error: (err: unknown) => {
        this.activityError.set(this.extractErrorMessage(err, 'Could not load activity.'));
        this.activityLoading.set(false);
      },
    });
  }

  protected submitComment(): void {
    const body = this.commentControl.value.trim();
    if (!body || this.submittingComment()) {
      this.commentControl.setValue(body);
      this.commentControl.markAsTouched();
      return;
    }

    this.submittingComment.set(true);
    this.commentSubmitError.set(null);
    this.commentsService.create(this.data.task.id, { body }).subscribe({
      next: (comment) => {
        this.comments.update((items) => {
          if (items.some((item) => item.id === comment.id)) {
            return items;
          }
          return [...items, comment];
        });
        this.commentControl.setValue('');
        this.commentControl.markAsPristine();
        this.commentControl.markAsUntouched();
        this.submittingComment.set(false);
        this.loadActivity(false);
      },
      error: (err: unknown) => {
        this.commentSubmitError.set(this.extractErrorMessage(err, 'Could not post the comment.'));
        this.submittingComment.set(false);
      },
    });
  }

  protected describeActivity(item: TaskActivityDto): string {
    switch (item.type) {
      case ActivityType.Created:
        return 'created this task';
      case ActivityType.Updated:
        return this.describeUpdate(item);
      case ActivityType.StatusChanged:
        return this.describeStatusChange(item);
      case ActivityType.Assigned:
        return this.describeAssignment(item);
      case ActivityType.CommentAdded:
        return 'added a comment';
      case ActivityType.Deleted:
        return 'deleted this task';
      default:
        return 'updated this task';
    }
  }

  protected close(result: TaskDetailDialogResult): void {
    this.dialogRef.close(result);
  }

  protected formatDueDate(value: string | null): string {
    if (!value) {
      return 'No due date';
    }
    const date = new Date(value + 'T00:00:00');
    return date.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
  }

  protected isOverdue(value: string | null, status: number): boolean {
    if (!value || status === TaskStatus.Done) {
      return false;
    }
    const today = new Date();
    const due = new Date(value + 'T00:00:00');
    today.setHours(0, 0, 0, 0);
    return due < today;
  }

  private describeUpdate(item: TaskActivityDto): string {
    if (item.oldValue && item.newValue) {
      return `updated ${item.oldValue}: ${item.newValue}`;
    }
    if (item.newValue) {
      return `updated ${item.newValue}`;
    }
    return 'updated this task';
  }

  private describeStatusChange(item: TaskActivityDto): string {
    const from = this.statusName(item.oldValue);
    const to = this.statusName(item.newValue);
    if (from && to) {
      return `moved this task from ${from} to ${to}`;
    }
    if (to) {
      return `changed the status to ${to}`;
    }
    return 'changed the task status';
  }

  private describeAssignment(item: TaskActivityDto): string {
    if (item.newValue && item.oldValue) {
      return `changed the assignee from ${item.oldValue} to ${item.newValue}`;
    }
    if (item.newValue) {
      return `assigned this task to ${item.newValue}`;
    }
    if (item.oldValue) {
      return `unassigned this task from ${item.oldValue}`;
    }
    return 'updated the assignee';
  }

  private statusName(value: string | null): string | null {
    if (value === null || value === '') {
      return null;
    }
    const numeric = Number(value);
    if (!Number.isNaN(numeric) && numeric in TASK_STATUS_LABELS) {
      return TASK_STATUS_LABELS[numeric as TaskStatus];
    }
    return value;
  }

  private extractErrorMessage(err: unknown, fallback: string): string {
    if (typeof err === 'object' && err !== null) {
      const maybe = err as { error?: { detail?: string; title?: string } };
      const detail = maybe.error?.detail;
      if (typeof detail === 'string' && detail.trim().length > 0) {
        return detail;
      }
      const title = maybe.error?.title;
      if (typeof title === 'string' && title.trim().length > 0) {
        return title;
      }
    }
    return fallback;
  }
}
