import { Component, OnInit, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { finalize } from 'rxjs';
import { ProjectsService } from '../../core/services/projects.service';
import { TeamsService } from '../../core/services/teams.service';
import { TeamMemberDto } from '../../core/models/team.models';
import { ProjectDetailDto } from '../../core/models/project.models';

export interface AddMemberDialogData {
  projectId: string;
  teamId: string | null;
  existingMemberIds: string[];
}

interface MemberOption {
  userId: string;
  label: string;
}

@Component({
  selector: 'app-add-member-dialog',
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
    <h2 mat-dialog-title>Add member</h2>
    <mat-dialog-content>
      <div class="content">
        @if (loadingTeam()) {
          <div class="loading-row">
            <mat-spinner diameter="22"></mat-spinner>
            <span>Loading team members…</span>
          </div>
        }

        @if (teamMembers().length > 0) {
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Select a team member</mat-label>
            <mat-select [formControl]="selectedUserId">
              @for (member of availableMembers(); track member.userId) {
                <mat-option [value]="member.userId">{{ member.label }}</mat-option>
              }
            </mat-select>
            @if (availableMembers().length === 0) {
              <mat-hint>All team members are already in this project.</mat-hint>
            }
          </mat-form-field>
          <p class="divider-text">or enter a user ID manually</p>
        } @else if (!loadingTeam() && data.teamId) {
          <p class="hint">No team members could be loaded. You can add a member by user ID.</p>
        } @else if (!loadingTeam() && !data.teamId) {
          <p class="hint">This project has no team assigned. Enter the user ID to add.</p>
        }

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>User ID</mat-label>
          <input matInput [formControl]="manualUserId" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
          <mat-hint>Use this when the person is not listed above.</mat-hint>
        </mat-form-field>

        @if (submitError()) {
          <p class="error">{{ submitError() }}</p>
        }
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="dialogRef.close(null)" [disabled]="saving()">Cancel</button>
      <button mat-flat-button type="button" (click)="submit()" [disabled]="saving()">
        @if (saving()) {
          <span class="button-content">
            <mat-spinner diameter="18"></mat-spinner>
            Adding…
          </span>
        } @else {
          Add member
        }
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .content {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding-top: 8px;
      min-width: min(480px, 80vw);
    }

    .full-width {
      width: 100%;
    }

    .loading-row {
      display: flex;
      align-items: center;
      gap: 12px;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
      padding: 4px 0;
    }

    .divider-text {
      margin: 4px 0;
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
    }

    .hint {
      margin: 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
    }

    .error {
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
      .content {
        min-width: 0;
      }
    }
  `,
})
export class AddMemberDialogComponent implements OnInit {
  protected readonly dialogRef = inject(MatDialogRef<AddMemberDialogComponent, ProjectDetailDto | null>);
  protected readonly data = inject<AddMemberDialogData>(MAT_DIALOG_DATA);
  private readonly projectsService = inject(ProjectsService);
  private readonly teamsService = inject(TeamsService);

  protected readonly loadingTeam = signal(false);
  protected readonly saving = signal(false);
  protected readonly submitError = signal<string | null>(null);
  protected readonly teamMembers = signal<TeamMemberDto[]>([]);

  protected readonly selectedUserId = new FormControl<string | null>(null);
  protected readonly manualUserId = new FormControl('', {
    nonNullable: true,
    validators: [Validators.maxLength(64)],
  });

  ngOnInit(): void {
    if (this.data.teamId) {
      this.loadTeam(this.data.teamId);
    }
  }

  protected availableMembers(): MemberOption[] {
    const existing = new Set(this.data.existingMemberIds);
    return this.teamMembers()
      .filter((m) => !existing.has(m.userId))
      .map((m) => ({ userId: m.userId, label: `${m.displayName} (${m.email})` }));
  }

  protected submit(): void {
    this.submitError.set(null);
    const manual = this.manualUserId.value.trim();
    const selected = this.selectedUserId.value;
    const userId = manual.length > 0 ? manual : selected;

    if (!userId) {
      this.submitError.set('Select a team member or enter a user ID.');
      return;
    }

    this.saving.set(true);
    this.projectsService
      .addMember(this.data.projectId, { userId })
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (project) => this.dialogRef.close(project),
        error: (err: unknown) => this.submitError.set(this.extractErrorMessage(err, 'Could not add the member.')),
      });
  }

  private loadTeam(teamId: string): void {
    this.loadingTeam.set(true);
    this.teamsService.getById(teamId).subscribe({
      next: (team) => {
        this.teamMembers.set(team.members);
        this.loadingTeam.set(false);
      },
      error: () => {
        this.teamMembers.set([]);
        this.loadingTeam.set(false);
      },
    });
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
