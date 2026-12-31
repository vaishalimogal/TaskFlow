import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { finalize } from 'rxjs';
import { TasksService } from '../../core/services/tasks.service';
import {
  TASK_PRIORITY_LABELS,
  TASK_PRIORITIES,
  TaskCreateRequest,
  TaskDetailDto,
  TaskPriority,
  TaskUpdateRequest,
} from '../../core/models/task.models';

export interface TaskFormDialogData {
  mode: 'create' | 'edit';
  projectId: string;
  members: { userId: string; displayName: string }[];
  task?: TaskDetailDto;
}

@Component({
  selector: 'app-task-form-dialog',
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatProgressSpinnerModule,
  ],
  template: `
    <h2 mat-dialog-title>{{ data.mode === 'create' ? 'New task' : 'Edit task' }}</h2>
    <mat-dialog-content>
      <form [formGroup]="form" class="form" id="task-form" (ngSubmit)="submit()">
        <mat-form-field appearance="outline">
          <mat-label>Title</mat-label>
          <input matInput formControlName="title" maxlength="200" required />
          @if (form.controls.title.hasError('required') && form.controls.title.touched) {
            <mat-error>Title is required.</mat-error>
          }
          @if (form.controls.title.hasError('maxlength')) {
            <mat-error>Title must be 200 characters or fewer.</mat-error>
          }
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Description</mat-label>
          <textarea matInput formControlName="description" rows="4" maxlength="4000"></textarea>
          <mat-hint align="end">{{ (form.controls.description.value?.length ?? 0) }}/4000</mat-hint>
        </mat-form-field>

        <div class="field-row">
          <mat-form-field appearance="outline">
            <mat-label>Priority</mat-label>
            <mat-select formControlName="priority">
              @for (priority of priorities; track priority) {
                <mat-option [value]="priority">{{ priorityLabels[priority] }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Due date</mat-label>
            <input matInput type="date" formControlName="dueDate" />
          </mat-form-field>
        </div>

        <mat-form-field appearance="outline">
          <mat-label>Assignee</mat-label>
          <mat-select formControlName="assigneeId">
            <mat-option [value]="null">Unassigned</mat-option>
            @for (member of data.members; track member.userId) {
              <mat-option [value]="member.userId">{{ member.displayName }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        @if (submitError()) {
          <p class="form-error">{{ submitError() }}</p>
        }
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="dialogRef.close(null)" [disabled]="saving()">Cancel</button>
      <button mat-flat-button type="submit" form="task-form" [disabled]="saving()">
        @if (saving()) {
          <span class="button-content">
            <mat-spinner diameter="18"></mat-spinner>
            Saving
          </span>
        } @else {
          {{ data.mode === 'create' ? 'Create task' : 'Save changes' }}
        }
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .form {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding-top: 8px;
      min-width: min(560px, 80vw);
    }

    .field-row {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;
    }

    .form-error {
      margin: 0;
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-error);
    }

    .button-content {
      display: inline-flex;
      align-items: center;
      gap: 10px;
    }

    @media (max-width: 640px) {
      .form {
        min-width: 0;
      }

      .field-row {
        grid-template-columns: 1fr;
        gap: 8px;
      }
    }
  `,
})
export class TaskFormDialogComponent implements OnInit {
  protected readonly dialogRef = inject(MatDialogRef<TaskFormDialogComponent, TaskDetailDto | null>);
  protected readonly data = inject<TaskFormDialogData>(MAT_DIALOG_DATA);
  private readonly fb = inject(FormBuilder);
  private readonly tasksService = inject(TasksService);

  protected readonly saving = signal(false);
  protected readonly submitError = signal<string | null>(null);
  protected readonly priorities = TASK_PRIORITIES;
  protected readonly priorityLabels = TASK_PRIORITY_LABELS;

  protected readonly form = this.fb.group({
    title: ['', [Validators.required, Validators.maxLength(200)]],
    description: ['' as string | null, [Validators.maxLength(4000)]],
    priority: [TaskPriority.Medium as TaskPriority],
    dueDate: ['' as string | null],
    assigneeId: [null as string | null],
  });

  ngOnInit(): void {
    if (this.data.mode === 'edit' && this.data.task) {
      const task = this.data.task;
      this.form.patchValue({
        title: task.title,
        description: task.description ?? '',
        priority: task.priority,
        dueDate: task.dueDate ?? '',
        assigneeId: task.assigneeId,
      });
    }
  }

  protected submit(): void {
    this.submitError.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    const title = (value.title ?? '').trim();
    const description = this.normalizeText(value.description);
    const dueDate = this.normalizeDate(value.dueDate);
    const priority = value.priority ?? TaskPriority.Medium;
    const assigneeId = value.assigneeId || null;

    this.saving.set(true);

    if (this.data.mode === 'create') {
      const request: TaskCreateRequest = { title, description, priority, assigneeId, dueDate };
      this.tasksService
        .create(this.data.projectId, request)
        .pipe(finalize(() => this.saving.set(false)))
        .subscribe({
          next: (task) => this.dialogRef.close(task),
          error: (err: unknown) => this.submitError.set(this.extractErrorMessage(err, 'Could not create the task.')),
        });
      return;
    }

    const taskId = this.data.task?.id;
    if (!taskId) {
      this.saving.set(false);
      this.submitError.set('Task information is missing.');
      return;
    }

    const request: TaskUpdateRequest = { title, description, priority, dueDate };
    this.tasksService.update(taskId, request).subscribe({
      next: (task) => {
        const previousAssignee = this.data.task?.assigneeId ?? null;
        if (assigneeId !== previousAssignee) {
          this.tasksService
            .assign(taskId, { assigneeId })
            .pipe(finalize(() => this.saving.set(false)))
            .subscribe({
              next: (assigned) => this.dialogRef.close(assigned),
              error: (err: unknown) =>
                this.submitError.set(this.extractErrorMessage(err, 'Task was saved but assignee could not be updated.')),
            });
          return;
        }
        this.saving.set(false);
        this.dialogRef.close(task);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.submitError.set(this.extractErrorMessage(err, 'Could not save changes.'));
      },
    });
  }

  private normalizeText(value: string | null | undefined): string | null {
    const trimmed = (value ?? '').trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private normalizeDate(value: string | null | undefined): string | null {
    const trimmed = (value ?? '').trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private extractErrorMessage(err: unknown, fallback: string): string {
    if (typeof err === 'object' && err !== null) {
      const maybe = err as { error?: { detail?: string; title?: string; errors?: Record<string, string[]> } };
      const detail = maybe.error?.detail;
      if (typeof detail === 'string' && detail.trim().length > 0) {
        return detail;
      }
      const errors = maybe.error?.errors;
      if (errors) {
        const first = Object.values(errors).flat().find((m) => typeof m === 'string' && m.trim().length > 0);
        if (first) {
          return first;
        }
      }
      const title = maybe.error?.title;
      if (typeof title === 'string' && title.trim().length > 0) {
        return title;
      }
    }
    return fallback;
  }
}
