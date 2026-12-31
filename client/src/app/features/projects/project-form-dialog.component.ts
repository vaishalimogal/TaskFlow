import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { finalize } from 'rxjs';
import { ProjectsService } from '../../core/services/projects.service';
import {
  ProjectCreateRequest,
  ProjectDetailDto,
  ProjectUpdateRequest,
} from '../../core/models/project.models';
import { TeamListItemDto } from '../../core/models/team.models';

export interface ProjectFormDialogData {
  mode: 'create' | 'edit';
  project?: ProjectDetailDto;
  teams: TeamListItemDto[];
}

@Component({
  selector: 'app-project-form-dialog',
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
    <h2 mat-dialog-title>{{ data.mode === 'create' ? 'New project' : 'Edit project' }}</h2>
    <mat-dialog-content>
      <form [formGroup]="form" class="form" id="project-form" (ngSubmit)="submit()">
        <mat-form-field appearance="outline">
          <mat-label>Project name</mat-label>
          <input matInput formControlName="name" maxlength="200" required />
          @if (form.controls.name.hasError('required') && form.controls.name.touched) {
            <mat-error>Name is required.</mat-error>
          }
          @if (form.controls.name.hasError('maxlength')) {
            <mat-error>Name must be 200 characters or fewer.</mat-error>
          }
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Description</mat-label>
          <textarea matInput formControlName="description" rows="4" maxlength="2000"></textarea>
          <mat-hint align="end">{{ (form.controls.description.value?.length ?? 0) }}/2000</mat-hint>
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Team</mat-label>
          <mat-select formControlName="teamId">
            <mat-option [value]="null">No team</mat-option>
            @for (team of data.teams; track team.id) {
              <mat-option [value]="team.id">{{ team.name }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <div class="date-row">
          <mat-form-field appearance="outline">
            <mat-label>Start date</mat-label>
            <input matInput type="date" formControlName="startDate" />
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>End date</mat-label>
            <input matInput type="date" formControlName="endDate" />
          </mat-form-field>
        </div>

        @if (dateRangeError()) {
          <p class="form-error">{{ dateRangeError() }}</p>
        }

        @if (submitError()) {
          <p class="form-error">{{ submitError() }}</p>
        }
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="dialogRef.close(null)" [disabled]="saving()">Cancel</button>
      <button mat-flat-button type="submit" form="project-form" [disabled]="saving()">
        @if (saving()) {
          <span class="button-content">
            <mat-spinner diameter="18"></mat-spinner>
            Saving…
          </span>
        } @else {
          {{ data.mode === 'create' ? 'Create project' : 'Save changes' }}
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

    .date-row {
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

      .date-row {
        grid-template-columns: 1fr;
        gap: 8px;
      }
    }
  `,
})
export class ProjectFormDialogComponent implements OnInit {
  protected readonly dialogRef = inject(MatDialogRef<ProjectFormDialogComponent, ProjectDetailDto | null>);
  protected readonly data = inject<ProjectFormDialogData>(MAT_DIALOG_DATA);
  private readonly fb = inject(FormBuilder);
  private readonly projectsService = inject(ProjectsService);

  protected readonly saving = signal(false);
  protected readonly submitError = signal<string | null>(null);
  protected readonly dateRangeError = signal<string | null>(null);

  protected readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(200)]],
    description: ['' as string | null, [Validators.maxLength(2000)]],
    teamId: [null as string | null],
    startDate: ['' as string | null],
    endDate: ['' as string | null],
  });

  ngOnInit(): void {
    if (this.data.mode === 'edit' && this.data.project) {
      const p = this.data.project;
      this.form.patchValue({
        name: p.name,
        description: p.description ?? '',
        teamId: p.teamId,
        startDate: p.startDate ?? '',
        endDate: p.endDate ?? '',
      });
    }
  }

  protected submit(): void {
    this.submitError.set(null);
    this.dateRangeError.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    const startDate = this.normalizeDate(value.startDate);
    const endDate = this.normalizeDate(value.endDate);

    if (startDate && endDate && endDate < startDate) {
      this.dateRangeError.set('End date cannot be earlier than start date.');
      return;
    }

    const payload = {
      name: (value.name ?? '').trim(),
      description: this.normalizeDescription(value.description),
      teamId: value.teamId || null,
      startDate,
      endDate,
    };

    this.saving.set(true);

    if (this.data.mode === 'create') {
      const request: ProjectCreateRequest = payload;
      this.projectsService
        .create(request)
        .pipe(finalize(() => this.saving.set(false)))
        .subscribe({
          next: (project) => this.dialogRef.close(project),
          error: (err: unknown) => this.submitError.set(this.extractErrorMessage(err, 'Could not create the project.')),
        });
      return;
    }

    const projectId = this.data.project?.id;
    if (!projectId) {
      this.saving.set(false);
      this.submitError.set('Project information is missing.');
      return;
    }

    const request: ProjectUpdateRequest = payload;
    this.projectsService
      .update(projectId, request)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (project) => this.dialogRef.close(project),
        error: (err: unknown) => this.submitError.set(this.extractErrorMessage(err, 'Could not save changes.')),
      });
  }

  private normalizeDescription(value: string | null | undefined): string | null {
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
