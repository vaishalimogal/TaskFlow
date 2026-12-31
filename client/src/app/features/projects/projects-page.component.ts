import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatTableModule } from '@angular/material/table';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { finalize } from 'rxjs';
import { ProjectsService } from '../../core/services/projects.service';
import { TeamsService } from '../../core/services/teams.service';
import { AuthService } from '../../core/services/auth.service';
import { ProjectDetailDto, ProjectListItemDto } from '../../core/models/project.models';
import { TeamListItemDto } from '../../core/models/team.models';
import { ProjectFormDialogComponent, ProjectFormDialogData } from './project-form-dialog.component';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../shared/components/confirm-dialog.component';

@Component({
  selector: 'app-projects-page',
  imports: [
    DatePipe,
    RouterLink,
    ReactiveFormsModule,
    MatCardModule,
    MatTableModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatDialogModule,
    MatSnackBarModule,
    MatTooltipModule,
  ],
  template: `
    <section class="page">
      <header class="page-header">
        <div>
          <p class="eyebrow">Workspace</p>
          <h1 class="title">Projects</h1>
          <p class="subtitle">Track delivery, ownership, and progress across your team.</p>
        </div>
        @if (canManageProjects()) {
          <button mat-flat-button type="button" (click)="openCreateDialog()">
            <mat-icon>add</mat-icon>
            New project
          </button>
        }
      </header>

      <mat-card class="panel-card">
        <div class="toolbar">
          <mat-form-field appearance="outline" class="search-field">
            <mat-label>Search projects</mat-label>
            <mat-icon matPrefix>search</mat-icon>
            <input matInput [formControl]="searchControl" (keyup.enter)="applySearch()" placeholder="Search by name" />
            @if (searchControl.value) {
              <button mat-icon-button matSuffix type="button" aria-label="Clear search" (click)="clearSearch()">
                <mat-icon>close</mat-icon>
              </button>
            }
          </mat-form-field>
          <div class="toolbar-actions">
            <button mat-stroked-button type="button" (click)="applySearch()">Search</button>
            <button mat-icon-button type="button" aria-label="Refresh projects" (click)="load()" [disabled]="loading()">
              <mat-icon>refresh</mat-icon>
            </button>
          </div>
        </div>

        @if (loading()) {
          <div class="state-block">
            <mat-spinner diameter="34"></mat-spinner>
            <p class="state-text">Loading projects…</p>
          </div>
        } @else if (error()) {
          <div class="state-block state-block-error">
            <mat-icon class="error-icon">error_outline</mat-icon>
            <div>
              <p class="state-title">Could not load projects</p>
              <p class="state-text">{{ error() }}</p>
            </div>
            <button mat-flat-button type="button" (click)="load()">Try again</button>
          </div>
        } @else if (projects().length === 0) {
          <div class="empty-state">
            <mat-icon class="empty-icon">folder_open</mat-icon>
            <p class="state-title">{{ searchApplied() ? 'No projects match your search' : 'No projects yet' }}</p>
            <p class="state-text">
              {{ searchApplied() ? 'Try a different name or clear the search filter.' : 'Projects you create or are added to will appear here.' }}
            </p>
            @if (searchApplied()) {
              <button mat-stroked-button type="button" (click)="clearSearch()">Clear search</button>
            } @else if (canManageProjects()) {
              <button mat-flat-button type="button" (click)="openCreateDialog()">
                <mat-icon>add</mat-icon>
                Create the first project
              </button>
            }
          </div>
        } @else {
          <div class="table-wrap">
            <table mat-table [dataSource]="projects()" class="projects-table">
              <ng-container matColumnDef="name">
                <th mat-header-cell *matHeaderCellDef>Project</th>
                <td mat-cell *matCellDef="let row">
                  <a class="project-link" [routerLink]="['/projects', row.id]">
                    <span class="project-name">{{ row.name }}</span>
                    <span class="project-desc">{{ row.description || 'No description' }}</span>
                  </a>
                </td>
              </ng-container>

              <ng-container matColumnDef="owner">
                <th mat-header-cell *matHeaderCellDef>Owner</th>
                <td mat-cell *matCellDef="let row">{{ row.ownerDisplayName }}</td>
              </ng-container>

              <ng-container matColumnDef="dates">
                <th mat-header-cell *matHeaderCellDef>Timeline</th>
                <td mat-cell *matCellDef="let row">
                  <span [class.muted]="!row.startDate && !row.endDate">
                    {{ formatDateRange(row.startDate, row.endDate) }}
                  </span>
                </td>
              </ng-container>

              <ng-container matColumnDef="progress">
                <th mat-header-cell *matHeaderCellDef>Progress</th>
                <td mat-cell *matCellDef="let row">
                  <div class="progress-cell">
                    <div class="progress-bar">
                      <div class="progress-fill" [style.width.%]="progressPercent(row)"></div>
                    </div>
                    <span class="progress-text">{{ row.doneTasks }}/{{ row.totalTasks }}</span>
                  </div>
                </td>
              </ng-container>

              <ng-container matColumnDef="created">
                <th mat-header-cell *matHeaderCellDef>Created</th>
                <td mat-cell *matCellDef="let row">
                  <span class="muted">{{ row.createdAt | date: 'MMM d, y' }}</span>
                </td>
              </ng-container>

              <ng-container matColumnDef="actions">
                <th mat-header-cell *matHeaderCellDef></th>
                <td mat-cell *matCellDef="let row" class="actions-cell">
                  <a mat-icon-button [routerLink]="['/projects', row.id]" matTooltip="View project" aria-label="View project">
                    <mat-icon>arrow_forward</mat-icon>
                  </a>
                  @if (canManageProjects()) {
                    <button mat-icon-button type="button" (click)="openEditDialog(row)" matTooltip="Edit project" aria-label="Edit project">
                      <mat-icon>edit</mat-icon>
                    </button>
                    <button mat-icon-button type="button" (click)="confirmDelete(row)" matTooltip="Delete project" aria-label="Delete project">
                      <mat-icon>delete</mat-icon>
                    </button>
                  }
                </td>
              </ng-container>

              <tr mat-header-row *matHeaderRowDef="displayedColumns"></tr>
              <tr mat-row *matRowDef="let row; columns: displayedColumns" class="data-row"></tr>
            </table>
          </div>

          <mat-paginator
            [length]="totalCount()"
            [pageIndex]="page() - 1"
            [pageSize]="pageSize()"
            [pageSizeOptions]="[10, 20, 50]"
            (page)="onPage($event)"
            aria-label="Select page of projects"
          ></mat-paginator>
        }
      </mat-card>
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 24px;
      max-width: 1360px;
    }

    .page-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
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
    }

    .subtitle {
      margin: 6px 0 0;
      font: var(--mat-sys-body-large);
      color: var(--mat-sys-on-surface-variant);
    }

    .panel-card {
      padding: 20px;
      border: 1px solid var(--mat-sys-outline-variant);
      box-shadow: none;
    }

    .toolbar {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 8px;
      flex-wrap: wrap;
    }

    .search-field {
      width: min(420px, 100%);
    }

    .toolbar-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      padding-top: 4px;
    }

    .state-block {
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 32px 8px;
      color: var(--mat-sys-on-surface-variant);
      flex-wrap: wrap;
    }

    .state-block-error .error-icon {
      color: var(--mat-sys-error);
      font-size: 28px;
      width: 28px;
      height: 28px;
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

    .empty-state {
      padding: 48px 16px;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 4px;
    }

    .empty-icon {
      font-size: 44px;
      width: 44px;
      height: 44px;
      color: var(--mat-sys-on-surface-variant);
      margin-bottom: 8px;
    }

    .table-wrap {
      overflow-x: auto;
    }

    .projects-table {
      width: 100%;
    }

    .project-link {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 6px 0;
      text-decoration: none;
      color: inherit;
      min-width: 220px;
    }

    .project-link:hover .project-name {
      color: var(--mat-sys-primary);
      text-decoration: underline;
    }

    .project-name {
      font: var(--mat-sys-body-large);
      color: var(--mat-sys-on-surface);
    }

    .project-desc {
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
      display: -webkit-box;
      -webkit-line-clamp: 1;
      -webkit-box-orient: vertical;
      overflow: hidden;
      max-width: 420px;
    }

    .progress-cell {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 140px;
    }

    .progress-bar {
      flex: 1;
      height: 7px;
      border-radius: 999px;
      background: var(--mat-sys-surface-container-high);
      overflow: hidden;
      min-width: 72px;
    }

    .progress-fill {
      height: 100%;
      border-radius: 999px;
      background: var(--mat-sys-primary);
      min-width: 0;
    }

    .progress-text {
      font: var(--mat-sys-label-medium);
      color: var(--mat-sys-on-surface-variant);
      white-space: nowrap;
      min-width: 36px;
    }

    .muted {
      color: var(--mat-sys-on-surface-variant);
    }

    .actions-cell {
      text-align: right;
      white-space: nowrap;
    }

    .data-row:hover {
      background: var(--mat-sys-surface-container-low);
    }

    @media (max-width: 720px) {
      .actions-cell {
        text-align: left;
      }
    }
  `,
})
export class ProjectsPageComponent implements OnInit {
  private readonly projectsService = inject(ProjectsService);
  private readonly teamsService = inject(TeamsService);
  private readonly authService = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly projects = signal<ProjectListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly page = signal(1);
  protected readonly pageSize = signal(20);
  protected readonly searchApplied = signal(false);
  protected readonly teams = signal<TeamListItemDto[]>([]);

  protected readonly searchControl = new FormControl('', { nonNullable: true });
  protected readonly displayedColumns = ['name', 'owner', 'dates', 'progress', 'created', 'actions'];

  ngOnInit(): void {
    this.load();
    this.loadTeams();
  }

  protected canManageProjects(): boolean {
    const roles = this.authService.currentUser()?.roles ?? [];
    return roles.includes('Admin') || roles.includes('ProjectManager');
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);

    this.projectsService
      .list({
        page: this.page(),
        pageSize: this.pageSize(),
        search: this.searchControl.value.trim() || undefined,
      })
      .subscribe({
        next: (result) => {
          this.projects.set(result.items);
          this.totalCount.set(result.totalCount);
          this.page.set(result.page);
          this.pageSize.set(result.pageSize);
          this.searchApplied.set(this.searchControl.value.trim().length > 0);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('Something went wrong while loading projects. Please try again.');
          this.loading.set(false);
        },
      });
  }

  protected applySearch(): void {
    this.page.set(1);
    this.load();
  }

  protected clearSearch(): void {
    this.searchControl.setValue('');
    this.page.set(1);
    this.load();
  }

  protected onPage(event: PageEvent): void {
    this.page.set(event.pageIndex + 1);
    this.pageSize.set(event.pageSize);
    this.load();
  }

  protected progressPercent(project: ProjectListItemDto): number {
    if (project.totalTasks <= 0) {
      return 0;
    }
    return Math.round((project.doneTasks / project.totalTasks) * 100);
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

  protected openCreateDialog(): void {
    const ref = this.dialog.open<ProjectFormDialogComponent, ProjectFormDialogData, ProjectDetailDto | null>(
      ProjectFormDialogComponent,
      {
        width: '640px',
        maxWidth: '95vw',
        data: { mode: 'create', teams: this.teams() },
      },
    );

    ref.afterClosed().subscribe((result) => {
      if (result) {
        this.snackBar.open('Project created.', 'Dismiss', { duration: 3000 });
        this.load();
      }
    });
  }

  protected openEditDialog(project: ProjectListItemDto): void {
    this.projectsService.getById(project.id).subscribe({
      next: (detail) => {
        const ref = this.dialog.open<ProjectFormDialogComponent, ProjectFormDialogData, ProjectDetailDto | null>(
          ProjectFormDialogComponent,
          {
            width: '640px',
            maxWidth: '95vw',
            data: { mode: 'edit', project: detail, teams: this.teams() },
          },
        );

        ref.afterClosed().subscribe((result) => {
          if (result) {
            this.snackBar.open('Project updated.', 'Dismiss', { duration: 3000 });
            this.load();
          }
        });
      },
      error: () => {
        this.snackBar.open('Could not load project details for editing.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  protected confirmDelete(project: ProjectListItemDto): void {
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
          const nextPage = this.projects().length === 1 && this.page() > 1 ? this.page() - 1 : this.page();
          this.page.set(nextPage);
          this.load();
        },
        error: (err: unknown) => {
          this.snackBar.open(this.extractErrorMessage(err, 'Could not delete the project.'), 'Dismiss', { duration: 4000 });
        },
      });
    });
  }

  private loadTeams(): void {
    this.teamsService.list().subscribe({
      next: (teams) => this.teams.set(teams),
      error: () => {
        this.teams.set([]);
      },
    });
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
