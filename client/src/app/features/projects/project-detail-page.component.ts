import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDividerModule } from '@angular/material/divider';
import { ProjectsService } from '../../core/services/projects.service';
import { TeamsService } from '../../core/services/teams.service';
import { AuthService } from '../../core/services/auth.service';
import { ActivityService } from '../../core/services/activity.service';
import { ProjectDetailDto, ProjectMemberDto } from '../../core/models/project.models';
import { TeamListItemDto } from '../../core/models/team.models';
import { ActivityType, TaskActivityDto } from '../../core/models/activity.models';
import { ProjectFormDialogComponent, ProjectFormDialogData } from './project-form-dialog.component';
import { AddMemberDialogComponent, AddMemberDialogData } from './add-member-dialog.component';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../shared/components/confirm-dialog.component';

@Component({
  selector: 'app-project-detail-page',
  imports: [
    DatePipe,
    RouterLink,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTableModule,
    MatDialogModule,
    MatSnackBarModule,
    MatTooltipModule,
    MatDividerModule,
  ],
  template: `
    <section class="page">
      <a class="back-link" routerLink="/projects">
        <mat-icon>arrow_back</mat-icon>
        Back to projects
      </a>

      @if (loading()) {
        <div class="state-block">
          <mat-spinner diameter="36"></mat-spinner>
          <p class="state-text">Loading project…</p>
        </div>
      } @else if (error()) {
        <mat-card class="state-card state-card-error">
          <mat-icon class="state-icon error-icon">error_outline</mat-icon>
          <div class="state-copy">
            <p class="state-title">Could not load this project</p>
            <p class="state-text">{{ error() }}</p>
          </div>
          <button mat-flat-button type="button" (click)="load()">Try again</button>
        </mat-card>
      } @else if (project(); as p) {
        <header class="page-header">
          <div class="header-main">
            <p class="eyebrow">Project</p>
            <h1 class="title">{{ p.name }}</h1>
            <p class="subtitle">{{ p.description || 'No description provided.' }}</p>
          </div>
          <div class="header-actions">
            <a mat-stroked-button [routerLink]="['/projects', p.id, 'board']">
              <mat-icon>view_kanban</mat-icon>
              Board
            </a>
            @if (canManageProject(p)) {
              <button mat-stroked-button type="button" (click)="openEditDialog(p)">
                <mat-icon>edit</mat-icon>
                Edit
              </button>
              <button mat-stroked-button type="button" class="danger-button" (click)="confirmDelete(p)">
                <mat-icon>delete</mat-icon>
                Delete
              </button>
            }
          </div>
        </header>

        <div class="summary-grid">
          <mat-card class="panel-card">
            <p class="meta-label">Owner</p>
            <p class="meta-value">{{ p.ownerDisplayName }}</p>
          </mat-card>
          <mat-card class="panel-card">
            <p class="meta-label">Team</p>
            <p class="meta-value">{{ p.teamName || 'No team assigned' }}</p>
          </mat-card>
          <mat-card class="panel-card">
            <p class="meta-label">Timeline</p>
            <p class="meta-value">{{ formatDateRange(p.startDate, p.endDate) }}</p>
          </mat-card>
          <mat-card class="panel-card">
            <p class="meta-label">Progress</p>
            <p class="meta-value">{{ p.doneTasks }} / {{ p.totalTasks }} tasks done</p>
            <div class="progress-bar">
              <div class="progress-fill" [style.width.%]="progressPercent(p)"></div>
            </div>
          </mat-card>
        </div>

        <div class="content-grid">
          <mat-card class="panel-card">
            <div class="panel-header">
              <div>
                <h2 class="panel-title">Details</h2>
                <p class="panel-subtitle">Key information about this project</p>
              </div>
            </div>
            <div class="detail-list">
              <div class="detail-row">
                <span class="detail-label">Description</span>
                <span class="detail-value description-value">{{ p.description || 'No description provided.' }}</span>
              </div>
              <mat-divider></mat-divider>
              <div class="detail-row">
                <span class="detail-label">Start date</span>
                <span class="detail-value">{{ formatDate(p.startDate) }}</span>
              </div>
              <mat-divider></mat-divider>
              <div class="detail-row">
                <span class="detail-label">End date</span>
                <span class="detail-value">{{ formatDate(p.endDate) }}</span>
              </div>
              <mat-divider></mat-divider>
              <div class="detail-row">
                <span class="detail-label">Created</span>
                <span class="detail-value">{{ p.createdAt | date: 'MMM d, y, h:mm a' }}</span>
              </div>
              <mat-divider></mat-divider>
              <div class="detail-row">
                <span class="detail-label">Last updated</span>
                <span class="detail-value">{{ p.updatedAt ? (p.updatedAt | date: 'MMM d, y, h:mm a') : 'Never' }}</span>
              </div>
            </div>
          </mat-card>

          <mat-card class="panel-card">
            <div class="panel-header">
              <div>
                <h2 class="panel-title">Members</h2>
                <p class="panel-subtitle">{{ p.members.length }} {{ p.members.length === 1 ? 'person' : 'people' }} on this project</p>
              </div>
              @if (canManageProject(p)) {
                <button mat-stroked-button type="button" (click)="openAddMemberDialog(p)">
                  <mat-icon>person_add</mat-icon>
                  Add member
                </button>
              }
            </div>

            @if (p.members.length === 0) {
              <div class="empty-members">
                <mat-icon class="empty-icon">group</mat-icon>
                <p class="state-title">No members yet</p>
                <p class="state-text">Add members so they can access and collaborate on this project.</p>
              </div>
            } @else {
              <div class="table-wrap">
                <table mat-table [dataSource]="p.members" class="members-table">
                  <ng-container matColumnDef="name">
                    <th mat-header-cell *matHeaderCellDef>Member</th>
                    <td mat-cell *matCellDef="let row">
                      <div class="member-cell">
                        <span class="member-name">{{ row.displayName }}</span>
                        <span class="member-email">{{ row.email }}</span>
                      </div>
                    </td>
                  </ng-container>

                  <ng-container matColumnDef="joinedAt">
                    <th mat-header-cell *matHeaderCellDef>Joined</th>
                    <td mat-cell *matCellDef="let row">
                      <span class="muted">{{ row.joinedAt | date: 'MMM d, y' }}</span>
                    </td>
                  </ng-container>

                  <ng-container matColumnDef="actions">
                    <th mat-header-cell *matHeaderCellDef></th>
                    <td mat-cell *matCellDef="let row" class="actions-cell">
                      @if (canManageProject(p)) {
                        <button
                          mat-icon-button
                          type="button"
                          matTooltip="Remove member"
                          aria-label="Remove member"
                          (click)="confirmRemoveMember(p, row)"
                          [disabled]="removingMemberId() === row.userId"
                        >
                          <mat-icon>person_remove</mat-icon>
                        </button>
                      }
                    </td>
                  </ng-container>

                  <tr mat-header-row *matHeaderRowDef="memberColumns"></tr>
                  <tr mat-row *matRowDef="let row; columns: memberColumns"></tr>
                </table>
              </div>
            }
          </mat-card>
        </div>

        <mat-card class="panel-card">
          <div class="panel-header">
            <div>
              <h2 class="panel-title">Recent activity</h2>
              <p class="panel-subtitle">Latest updates across tasks in this project</p>
            </div>
            <button mat-stroked-button type="button" (click)="loadActivity()" [disabled]="activityLoading()">
              <mat-icon>refresh</mat-icon>
              Refresh
            </button>
          </div>

          @if (activityLoading()) {
            <div class="inline-state">
              <mat-spinner diameter="24"></mat-spinner>
              <span>Loading activity.</span>
            </div>
          } @else if (activityError()) {
            <div class="inline-state inline-state-error">
              <mat-icon>error_outline</mat-icon>
              <span>{{ activityError() }}</span>
              <button mat-button type="button" (click)="loadActivity()">Try again</button>
            </div>
          } @else if (activity().length === 0) {
            <p class="empty-activity">No activity yet.</p>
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
        </mat-card>
      }
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 20px;
      max-width: 1360px;
    }

    .back-link {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--mat-sys-primary);
      text-decoration: none;
      font: var(--mat-sys-label-large);
      width: fit-content;
    }

    .back-link:hover {
      text-decoration: underline;
    }

    .page-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }

    .header-main {
      min-width: 0;
      flex: 1;
    }

    .eyebrow {
      margin: 0 0 6px;
      font: var(--mat-sys-label-large);
      color: var(--mat-sys-primary);
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }

    .title {
      margin: 0;
      font: var(--mat-sys-headline-medium);
      color: var(--mat-sys-on-surface);
      word-break: break-word;
    }

    .subtitle {
      margin: 8px 0 0;
      font: var(--mat-sys-body-large);
      color: var(--mat-sys-on-surface-variant);
      max-width: 820px;
      white-space: pre-wrap;
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .danger-button {
      color: var(--mat-sys-error);
    }

    .state-block {
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 32px 8px;
      color: var(--mat-sys-on-surface-variant);
    }

    .state-card {
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 20px;
      flex-wrap: wrap;
    }

    .state-card-error {
      border-left: 4px solid var(--mat-sys-error);
    }

    .state-copy {
      flex: 1;
      min-width: 200px;
    }

    .state-icon {
      font-size: 28px;
      width: 28px;
      height: 28px;
    }

    .error-icon {
      color: var(--mat-sys-error);
    }

    .state-title {
      margin: 0;
      font: var(--mat-sys-title-medium);
      color: var(--mat-sys-on-surface);
    }

    .state-text {
      margin: 4px 0 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
    }

    .summary-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 16px;
    }

    .panel-card {
      padding: 20px;
      border: 1px solid var(--mat-sys-outline-variant);
      box-shadow: none;
    }

    .meta-label {
      margin: 0;
      font: var(--mat-sys-label-medium);
      color: var(--mat-sys-on-surface-variant);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .meta-value {
      margin: 8px 0 0;
      font: var(--mat-sys-title-medium);
      color: var(--mat-sys-on-surface);
      word-break: break-word;
    }

    .progress-bar {
      margin-top: 12px;
      height: 8px;
      border-radius: 999px;
      background: var(--mat-sys-surface-container-high);
      overflow: hidden;
    }

    .progress-fill {
      height: 100%;
      border-radius: 999px;
      background: var(--mat-sys-primary);
      min-width: 0;
    }

    .content-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.4fr);
      gap: 16px;
      align-items: start;
    }

    .panel-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 16px;
      flex-wrap: wrap;
    }

    .panel-title {
      margin: 0;
      font: var(--mat-sys-title-large);
      color: var(--mat-sys-on-surface);
    }

    .panel-subtitle {
      margin: 4px 0 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
    }

    .detail-list {
      display: flex;
      flex-direction: column;
    }

    .detail-row {
      display: grid;
      grid-template-columns: 140px minmax(0, 1fr);
      gap: 16px;
      padding: 14px 0;
      align-items: start;
    }

    .detail-label {
      font: var(--mat-sys-label-large);
      color: var(--mat-sys-on-surface-variant);
    }

    .detail-value {
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface);
    }

    .description-value {
      white-space: pre-wrap;
      word-break: break-word;
    }

    .table-wrap {
      overflow-x: auto;
    }

    .members-table {
      width: 100%;
    }

    .member-cell {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 6px 0;
    }

    .member-name {
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface);
    }

    .member-email {
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
    }

    .muted {
      color: var(--mat-sys-on-surface-variant);
    }

    .actions-cell {
      text-align: right;
      white-space: nowrap;
    }

    .empty-members {
      padding: 32px 16px;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
    }

    .empty-icon {
      font-size: 40px;
      width: 40px;
      height: 40px;
      color: var(--mat-sys-on-surface-variant);
      margin-bottom: 8px;
    }

    .inline-state {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
      flex-wrap: wrap;
    }

    .inline-state-error mat-icon {
      color: var(--mat-sys-error);
    }

    .empty-activity {
      margin: 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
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
      padding: 12px 0;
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

    @media (max-width: 1100px) {
      .summary-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .content-grid {
        grid-template-columns: 1fr;
      }
    }

    @media (max-width: 720px) {
      .summary-grid {
        grid-template-columns: 1fr;
      }
      .detail-row {
        grid-template-columns: 1fr;
        gap: 4px;
      }
    }
  `,
})
export class ProjectDetailPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly projectsService = inject(ProjectsService);
  private readonly teamsService = inject(TeamsService);
  private readonly authService = inject(AuthService);
  private readonly activityService = inject(ActivityService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly project = signal<ProjectDetailDto | null>(null);
  protected readonly teams = signal<TeamListItemDto[]>([]);
  protected readonly removingMemberId = signal<string | null>(null);
  protected readonly memberColumns = ['name', 'joinedAt', 'actions'];
  protected readonly activity = signal<TaskActivityDto[]>([]);
  protected readonly activityLoading = signal(false);
  protected readonly activityError = signal<string | null>(null);

  private projectId = '';

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      if (!id) {
        this.error.set('Project id is missing.');
        this.loading.set(false);
        return;
      }
      this.projectId = id;
      this.load();
    });
    this.loadTeams();
  }

  protected load(): void {
    if (!this.projectId) {
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.projectsService.getById(this.projectId).subscribe({
      next: (project) => {
        this.project.set(project);
        this.loading.set(false);
        this.loadActivity();
      },
      error: (err: unknown) => {
        this.error.set(this.extractErrorMessage(err, 'Something went wrong while loading the project.'));
        this.loading.set(false);
      },
    });
  }

  protected loadActivity(): void {
    if (!this.projectId) {
      return;
    }
    this.activityLoading.set(true);
    this.activityError.set(null);
    this.activityService.listByProject(this.projectId, { page: 1, pageSize: 20 }).subscribe({
      next: (items) => {
        this.activity.set(items);
        this.activityLoading.set(false);
      },
      error: (err: unknown) => {
        this.activityError.set(this.extractErrorMessage(err, 'Could not load project activity.'));
        this.activityLoading.set(false);
      },
    });
  }

  protected canManageProject(_project: ProjectDetailDto): boolean {
    const user = this.authService.currentUser();
    if (!user) {
      return false;
    }
    return user.roles.includes('Admin') || user.roles.includes('ProjectManager');
  }

  protected progressPercent(project: ProjectDetailDto): number {
    if (project.totalTasks <= 0) {
      return 0;
    }
    return Math.round((project.doneTasks / project.totalTasks) * 100);
  }

  protected formatDate(value: string | null): string {
    if (!value) {
      return 'Not set';
    }
    const date = new Date(value + 'T00:00:00');
    return date.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
  }

  protected formatDateRange(start: string | null, end: string | null): string {
    if (!start && !end) {
      return 'No dates set';
    }
    const format = (value: string): string => {
      const date = new Date(value + 'T00:00:00');
      return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    };
    if (start && end) {
      return `${format(start)} – ${format(end)}`;
    }
    if (start) {
      return `From ${format(start)}`;
    }
    return `Until ${format(end as string)}`;
  }

  protected openEditDialog(project: ProjectDetailDto): void {
    const ref = this.dialog.open<ProjectFormDialogComponent, ProjectFormDialogData, ProjectDetailDto | null>(
      ProjectFormDialogComponent,
      {
        width: '640px',
        maxWidth: '95vw',
        data: { mode: 'edit', project, teams: this.teams() },
      },
    );

    ref.afterClosed().subscribe((result) => {
      if (result) {
        this.project.set(result);
        this.snackBar.open('Project updated.', 'Dismiss', { duration: 3000 });
      }
    });
  }

  protected confirmDelete(project: ProjectDetailDto): void {
    const ref = this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
      width: '440px',
      maxWidth: '95vw',
      data: {
        title: 'Delete project',
        message: `Delete “${project.name}”? This removes the project and its related data. This action cannot be undone.`,
        confirmLabel: 'Delete',
        cancelLabel: 'Cancel',
        tone: 'danger',
      },
    });

    ref.afterClosed().subscribe((confirmed) => {
      if (!confirmed) {
        return;
      }
      this.projectsService.delete(project.id).subscribe({
        next: () => {
          this.snackBar.open('Project deleted.', 'Dismiss', { duration: 3000 });
          void this.router.navigate(['/projects']);
        },
        error: (err: unknown) => {
          this.snackBar.open(this.extractErrorMessage(err, 'Could not delete the project.'), 'Dismiss', { duration: 4000 });
        },
      });
    });
  }

  protected openAddMemberDialog(project: ProjectDetailDto): void {
    const ref = this.dialog.open<AddMemberDialogComponent, AddMemberDialogData, ProjectDetailDto | null>(
      AddMemberDialogComponent,
      {
        width: '520px',
        maxWidth: '95vw',
        data: {
          projectId: project.id,
          teamId: project.teamId,
          existingMemberIds: project.members.map((m) => m.userId),
        },
      },
    );

    ref.afterClosed().subscribe((result) => {
      if (result) {
        this.project.set(result);
        this.snackBar.open('Member added.', 'Dismiss', { duration: 3000 });
      }
    });
  }

  protected confirmRemoveMember(project: ProjectDetailDto, member: ProjectMemberDto): void {
    const ref = this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
      width: '440px',
      maxWidth: '95vw',
      data: {
        title: 'Remove member',
        message: `Remove ${member.displayName} from “${project.name}”? They will lose access to this project unless added again.`,
        confirmLabel: 'Remove',
        cancelLabel: 'Cancel',
        tone: 'danger',
      },
    });

    ref.afterClosed().subscribe((confirmed) => {
      if (!confirmed) {
        return;
      }
      this.removingMemberId.set(member.userId);
      this.projectsService.removeMember(project.id, member.userId).subscribe({
        next: () => {
          this.removingMemberId.set(null);
          this.snackBar.open('Member removed.', 'Dismiss', { duration: 3000 });
          this.load();
        },
        error: (err: unknown) => {
          this.removingMemberId.set(null);
          this.snackBar.open(this.extractErrorMessage(err, 'Could not remove the member.'), 'Dismiss', { duration: 4000 });
        },
      });
    });
  }

  private loadTeams(): void {
    this.teamsService.list().subscribe({
      next: (teams) => this.teams.set(teams),
      error: () => this.teams.set([]),
    });
  }

  protected describeActivity(item: TaskActivityDto): string {
    switch (item.type) {
      case ActivityType.Created:
        return 'created a task';
      case ActivityType.Updated:
        return this.describeUpdate(item);
      case ActivityType.StatusChanged:
        return this.describeStatusChange(item);
      case ActivityType.Assigned:
        return this.describeAssignment(item);
      case ActivityType.CommentAdded:
        return 'added a comment';
      case ActivityType.Deleted:
        return 'deleted a task';
      default:
        return 'updated a task';
    }
  }

  private describeUpdate(item: TaskActivityDto): string {
    if (item.oldValue && item.newValue) {
      return `updated ${item.oldValue}: ${item.newValue}`;
    }
    if (item.newValue) {
      return `updated ${item.newValue}`;
    }
    return 'updated a task';
  }

  private describeStatusChange(item: TaskActivityDto): string {
    const from = this.statusName(item.oldValue);
    const to = this.statusName(item.newValue);
    if (from && to) {
      return `moved a task from ${from} to ${to}`;
    }
    if (to) {
      return `changed a task status to ${to}`;
    }
    return 'changed a task status';
  }

  private describeAssignment(item: TaskActivityDto): string {
    if (item.newValue && item.oldValue) {
      return `changed a task assignee from ${item.oldValue} to ${item.newValue}`;
    }
    if (item.newValue) {
      return `assigned a task to ${item.newValue}`;
    }
    if (item.oldValue) {
      return `unassigned a task from ${item.oldValue}`;
    }
    return 'updated a task assignee';
  }

  private statusName(value: string | null): string | null {
    if (value === null || value === '') {
      return null;
    }
    const labels: Record<number, string> = {
      0: 'To do',
      1: 'In progress',
      2: 'In review',
      3: 'Done',
    };
    const numeric = Number(value);
    if (!Number.isNaN(numeric) && numeric in labels) {
      return labels[numeric];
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
