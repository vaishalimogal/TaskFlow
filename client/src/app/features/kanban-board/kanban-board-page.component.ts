import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup, moveItemInArray, transferArrayItem } from '@angular/cdk/drag-drop';
import { Component, DestroyRef, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { forkJoin } from 'rxjs';
import { ProjectsService } from '../../core/services/projects.service';
import { TasksService } from '../../core/services/tasks.service';
import { AuthService } from '../../core/services/auth.service';
import { SignalRService } from '../../core/services/signalr.service';
import { ProjectDetailDto, ProjectListItemDto } from '../../core/models/project.models';
import {
  TASK_PRIORITY_LABELS,
  TASK_PRIORITIES,
  TASK_STATUS_LABELS,
  TASK_STATUSES,
  TaskDetailDto,
  TaskListItemDto,
  TaskPriority,
  TaskStatus,
} from '../../core/models/task.models';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../shared/components/confirm-dialog.component';
import { TaskFormDialogComponent, TaskFormDialogData } from './task-form-dialog.component';
import { TaskDetailDialogComponent, TaskDetailDialogData, TaskDetailDialogResult } from './task-detail-dialog.component';

interface BoardColumn {
  status: TaskStatus;
  label: string;
}

@Component({
  selector: 'app-kanban-board-page',
  imports: [
    CdkDropListGroup,
    CdkDropList,
    CdkDrag,
    RouterLink,
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatSnackBarModule,
    MatTooltipModule,
  ],
  template: `
    <section class="page">
      <header class="page-header">
        <div class="header-main">
          <a class="back-link" [routerLink]="project() ? ['/projects', project()!.id] : ['/projects']">
            <mat-icon>arrow_back</mat-icon>
            {{ project() ? 'Back to project' : 'Projects' }}
          </a>
          <p class="eyebrow">Board</p>
          <h1 class="title">{{ project()?.name || 'Project board' }}</h1>
          <p class="subtitle">
            @if (project()) {
              Move work across stages, keep priorities visible, and track what is due.
            } @else {
              Choose a project to open its board.
            }
          </p>
        </div>
        <div class="header-actions">
          @if (project()) {
            <button mat-flat-button type="button" (click)="openCreateDialog()">
              <mat-icon>add</mat-icon>
              Add task
            </button>
          }
        </div>
      </header>

      @if (!projectId()) {
        <mat-card class="panel-card selector-card">
          <div class="selector-copy">
            <p class="section-title">Select a project</p>
            <p class="section-subtitle">The board shows tasks for one project at a time.</p>
          </div>
          @if (projectsLoading()) {
            <div class="state-inline">
              <mat-spinner diameter="28"></mat-spinner>
              <span>Loading projects.</span>
            </div>
          } @else if (projectsError()) {
            <div class="state-inline state-inline-error">
              <mat-icon>error_outline</mat-icon>
              <span>{{ projectsError() }}</span>
              <button mat-stroked-button type="button" (click)="loadProjects()">Try again</button>
            </div>
          } @else if (availableProjects().length === 0) {
            <p class="empty-hint">No projects available yet. Create or join a project first.</p>
            <a mat-stroked-button routerLink="/projects">Go to projects</a>
          } @else {
            <mat-form-field appearance="outline" class="project-select">
              <mat-label>Project</mat-label>
              <mat-select [value]="selectedProjectId()" (selectionChange)="onProjectSelected($event.value)">
                @for (p of availableProjects(); track p.id) {
                  <mat-option [value]="p.id">{{ p.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          }
        </mat-card>
      } @else {
        <mat-card class="panel-card filters-card">
          <div class="filters-row">
            <mat-form-field appearance="outline" class="filter-search">
              <mat-label>Search tasks</mat-label>
              <mat-icon matPrefix>search</mat-icon>
              <input matInput [formControl]="searchControl" placeholder="Title or description" />
              @if (searchTerm()) {
                <button mat-icon-button matSuffix type="button" aria-label="Clear search" (click)="searchControl.setValue('')">
                  <mat-icon>close</mat-icon>
                </button>
              }
            </mat-form-field>

            <mat-form-field appearance="outline" class="filter-field">
              <mat-label>Priority</mat-label>
              <mat-select [formControl]="priorityControl">
                <mat-option [value]="'all'">All priorities</mat-option>
                @for (priority of priorities; track priority) {
                  <mat-option [value]="priority">{{ priorityLabels[priority] }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline" class="filter-field">
              <mat-label>Assignee</mat-label>
              <mat-select [formControl]="assigneeControl">
                <mat-option [value]="'all'">All assignees</mat-option>
                <mat-option [value]="'unassigned'">Unassigned</mat-option>
                @for (member of members(); track member.userId) {
                  <mat-option [value]="member.userId">{{ member.displayName }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <button mat-icon-button type="button" class="refresh-button" matTooltip="Refresh board" aria-label="Refresh board" (click)="loadBoard()" [disabled]="loading()">
              <mat-icon>refresh</mat-icon>
            </button>
          </div>
          @if (filtersActive()) {
            <p class="filter-note">Drag and drop is paused while filters are active. Clear filters to reorder tasks.</p>
          }
        </mat-card>

        @if (loading()) {
          <div class="state-block">
            <mat-spinner diameter="36"></mat-spinner>
            <p class="state-text">Loading board.</p>
          </div>
        } @else if (error()) {
          <mat-card class="state-card state-card-error">
            <mat-icon class="state-icon error-icon">error_outline</mat-icon>
            <div class="state-copy">
              <p class="state-title">Could not load the board</p>
              <p class="state-text">{{ error() }}</p>
            </div>
            <button mat-flat-button type="button" (click)="loadBoard()">Try again</button>
          </mat-card>
        } @else {
          <div class="board" cdkDropListGroup>
            @for (column of columns; track column.status) {
              <section class="column">
                <div class="column-header">
                  <div class="column-header-main">
                    <span class="column-dot" [attr.data-status]="column.status"></span>
                    <h2 class="column-title">{{ column.label }}</h2>
                  </div>
                  <span class="column-count">{{ visibleTasks(column.status).length }}</span>
                </div>

                <div
                  class="column-body"
                  cdkDropList
                  [id]="columnId(column.status)"
                  [cdkDropListData]="columnTasks(column.status)"
                  [cdkDropListConnectedTo]="connectedDropLists"
                  (cdkDropListDropped)="onDrop($event, column.status)"
                >
                  @for (task of visibleTasks(column.status); track task.id) {
                    <article
                      class="task-card"
                      cdkDrag
                      [cdkDragData]="task"
                      [cdkDragDisabled]="filtersActive() || movingTaskId() === task.id"
                      (click)="openTaskDetail(task)"
                      (keydown.enter)="openTaskDetail(task)"
                      (keydown.space)="$event.preventDefault(); openTaskDetail(task)"
                      tabindex="0"
                    >
                      <div class="task-card-top">
                        <p class="task-title">{{ task.title }}</p>
                        <span class="priority-badge" [attr.data-priority]="task.priority">{{ priorityLabels[task.priority] }}</span>
                      </div>
                      @if (task.description) {
                        <p class="task-description">{{ task.description }}</p>
                      }
                      <div class="task-meta">
                        <span class="meta-item" [class.overdue]="isOverdue(task.dueDate, task.status)">
                          <mat-icon>event</mat-icon>
                          {{ formatDueDate(task.dueDate) }}
                        </span>
                        <span class="meta-item assignee">
                          <span class="assignee-avatar">{{ assigneeInitial(task.assigneeDisplayName) }}</span>
                          <span class="assignee-name">{{ task.assigneeDisplayName || 'Unassigned' }}</span>
                        </span>
                      </div>
                    </article>
                  } @empty {
                    <div class="column-empty">
                      <p class="column-empty-title">{{ filtersActive() ? 'No matching tasks' : 'No tasks here' }}</p>
                      <p class="column-empty-text">{{ filtersActive() ? 'Try a different filter.' : emptyColumnMessage(column.status) }}</p>
                    </div>
                  }
                </div>
              </section>
            }
          </div>
        }
      }
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 20px;
      max-width: 1680px;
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
    }

    .back-link {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--mat-sys-primary);
      text-decoration: none;
      font: var(--mat-sys-label-large);
      width: fit-content;
      margin-bottom: 10px;
    }

    .back-link:hover {
      text-decoration: underline;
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

    .header-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .panel-card {
      padding: 20px;
      border: 1px solid var(--mat-sys-outline-variant);
      box-shadow: none;
    }

    .selector-card {
      display: flex;
      flex-direction: column;
      gap: 16px;
      max-width: 720px;
    }

    .section-title {
      margin: 0;
      font: var(--mat-sys-title-large);
      color: var(--mat-sys-on-surface);
    }

    .section-subtitle {
      margin: 4px 0 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
    }

    .project-select {
      width: min(420px, 100%);
    }

    .empty-hint {
      margin: 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
    }

    .filters-card {
      padding: 16px 20px 4px;
    }

    .filters-row {
      display: flex;
      align-items: flex-start;
      gap: 16px;
      flex-wrap: wrap;
    }

    .filter-search {
      flex: 1 1 260px;
      min-width: 220px;
    }

    .filter-field {
      width: 200px;
      flex: 0 1 200px;
    }

    .refresh-button {
      margin-top: 8px;
    }

    .filter-note {
      margin: 0 0 12px;
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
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

    .state-inline {
      display: flex;
      align-items: center;
      gap: 12px;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-medium);
      flex-wrap: wrap;
    }

    .state-inline-error mat-icon {
      color: var(--mat-sys-error);
    }

    .board {
      display: grid;
      grid-template-columns: repeat(4, minmax(260px, 1fr));
      gap: 16px;
      align-items: stretch;
      overflow-x: auto;
      padding-bottom: 8px;
    }

    .column {
      display: flex;
      flex-direction: column;
      min-width: 260px;
      background: var(--mat-sys-surface-container-low);
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 12px;
      min-height: 520px;
    }

    .column-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 16px 16px 12px;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }

    .column-header-main {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }

    .column-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--mat-sys-outline);
      flex-shrink: 0;
    }

    .column-dot[data-status='0'] {
      background: #7a7f87;
    }

    .column-dot[data-status='1'] {
      background: #2f6feb;
    }

    .column-dot[data-status='2'] {
      background: #8a5a00;
    }

    .column-dot[data-status='3'] {
      background: #2e7d4f;
    }

    .column-title {
      margin: 0;
      font: var(--mat-sys-title-medium);
      color: var(--mat-sys-on-surface);
    }

    .column-count {
      min-width: 28px;
      height: 28px;
      padding: 0 8px;
      border-radius: 999px;
      background: var(--mat-sys-surface-container-high);
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-label-medium);
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .column-body {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 12px;
      flex: 1;
      min-height: 120px;
    }

    .task-card {
      background: var(--mat-sys-surface);
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 10px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      cursor: pointer;
      transition: box-shadow 120ms ease, border-color 120ms ease;
    }

    .task-card:hover {
      border-color: var(--mat-sys-outline);
    }

    .task-card:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
    }

    .task-card.cdk-drag-disabled {
      cursor: pointer;
    }

    .task-card-top {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
    }

    .task-title {
      margin: 0;
      font: var(--mat-sys-title-small);
      color: var(--mat-sys-on-surface);
      line-height: 1.35;
      word-break: break-word;
      flex: 1;
    }

    .priority-badge {
      display: inline-flex;
      align-items: center;
      padding: 3px 8px;
      border-radius: 999px;
      font: var(--mat-sys-label-small);
      white-space: nowrap;
      flex-shrink: 0;
      background: var(--mat-sys-surface-container-high);
      color: var(--mat-sys-on-surface-variant);
    }

    .priority-badge[data-priority='1'] {
      background: #e8f0fb;
      color: #1f4f8f;
    }

    .priority-badge[data-priority='2'] {
      background: #f9ece6;
      color: #8a3a1d;
    }

    .priority-badge[data-priority='3'] {
      background: var(--mat-sys-error-container);
      color: var(--mat-sys-on-error-container);
    }

    .task-description {
      margin: 0;
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      line-height: 1.45;
    }

    .task-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      margin-top: 2px;
    }

    .meta-item {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font: var(--mat-sys-label-small);
      color: var(--mat-sys-on-surface-variant);
      min-width: 0;
    }

    .meta-item mat-icon {
      font-size: 16px;
      width: 16px;
      height: 16px;
    }

    .meta-item.overdue {
      color: var(--mat-sys-error);
    }

    .assignee {
      margin-left: auto;
    }

    .assignee-avatar {
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: var(--mat-sys-secondary-container);
      color: var(--mat-sys-on-secondary-container);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 10px;
      font-weight: 600;
      flex-shrink: 0;
    }

    .assignee-name {
      max-width: 120px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .column-empty {
      padding: 24px 12px;
      text-align: center;
      border: 1px dashed var(--mat-sys-outline-variant);
      border-radius: 8px;
      margin-top: 4px;
    }

    .column-empty-title {
      margin: 0;
      font: var(--mat-sys-label-large);
      color: var(--mat-sys-on-surface-variant);
    }

    .column-empty-text {
      margin: 4px 0 0;
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
    }

    .cdk-drag-preview {
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.16);
      border-radius: 10px;
      border: 1px solid var(--mat-sys-outline-variant);
      background: var(--mat-sys-surface);
      padding: 14px;
    }

    .cdk-drag-placeholder {
      opacity: 0.25;
    }

    .cdk-drag-animating {
      transition: transform 200ms ease;
    }

    .column-body.cdk-drop-list-dragging .task-card:not(.cdk-drag-placeholder) {
      transition: transform 200ms ease;
    }

    @media (max-width: 1200px) {
      .board {
        grid-template-columns: repeat(2, minmax(260px, 1fr));
      }
    }

    @media (max-width: 720px) {
      .board {
        grid-template-columns: 1fr;
      }

      .column {
        min-height: 280px;
      }

      .filter-field {
        width: 100%;
        flex: 1 1 100%;
      }
    }
  `,
})
export class KanbanBoardPageComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly projectsService = inject(ProjectsService);
  private readonly tasksService = inject(TasksService);
  private readonly authService = inject(AuthService);
  private readonly signalRService = inject(SignalRService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  private joinedProjectId: string | null = null;

  protected readonly columns: BoardColumn[] = [
    { status: TaskStatus.Todo, label: TASK_STATUS_LABELS[TaskStatus.Todo] },
    { status: TaskStatus.InProgress, label: TASK_STATUS_LABELS[TaskStatus.InProgress] },
    { status: TaskStatus.InReview, label: TASK_STATUS_LABELS[TaskStatus.InReview] },
    { status: TaskStatus.Done, label: TASK_STATUS_LABELS[TaskStatus.Done] },
  ];
  protected readonly priorities = TASK_PRIORITIES;
  protected readonly priorityLabels = TASK_PRIORITY_LABELS;
  protected readonly connectedDropLists = TASK_STATUSES.map((status) => this.columnId(status));

  protected readonly projectId = signal<string | null>(null);
  protected readonly project = signal<ProjectDetailDto | null>(null);
  protected readonly tasks = signal<TaskListItemDto[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly movingTaskId = signal<string | null>(null);

  protected readonly availableProjects = signal<ProjectListItemDto[]>([]);
  protected readonly projectsLoading = signal(false);
  protected readonly projectsError = signal<string | null>(null);
  protected readonly selectedProjectId = signal<string | null>(null);

  protected readonly searchControl = new FormControl('', { nonNullable: true });
  protected readonly priorityControl = new FormControl<TaskPriority | 'all'>('all', { nonNullable: true });
  protected readonly assigneeControl = new FormControl<string | 'all' | 'unassigned'>('all', { nonNullable: true });
  protected readonly searchTerm = signal('');
  protected readonly priorityFilter = signal<TaskPriority | 'all'>('all');
  protected readonly assigneeFilter = signal<string | 'all' | 'unassigned'>('all');

  protected readonly filtersActive = computed(() => {
    return this.searchTerm().trim().length > 0 || this.priorityFilter() !== 'all' || this.assigneeFilter() !== 'all';
  });

  protected readonly members = computed(() => this.project()?.members ?? []);

  ngOnInit(): void {
    this.searchControl.valueChanges.subscribe((value) => this.searchTerm.set(value));
    this.priorityControl.valueChanges.subscribe((value) => this.priorityFilter.set(value));
    this.assigneeControl.valueChanges.subscribe((value) => this.assigneeFilter.set(value));
    this.bindRealtimeEvents();

    this.route.paramMap.subscribe((params) => {
      const id = params.get('id') ?? params.get('projectId');
      if (id) {
        this.setProject(id);
        return;
      }
      const queryId = this.route.snapshot.queryParamMap.get('projectId');
      if (queryId) {
        this.setProject(queryId);
        return;
      }
      this.projectId.set(null);
      this.project.set(null);
      this.tasks.set([]);
      void this.syncProjectGroup(null);
      this.loadProjects();
    });

    this.route.queryParamMap.subscribe((params) => {
      if (this.route.snapshot.paramMap.get('id') ?? this.route.snapshot.paramMap.get('projectId')) {
        return;
      }
      const queryId = params.get('projectId');
      if (queryId) {
        this.setProject(queryId);
        return;
      }
      if (!this.projectId()) {
        void this.syncProjectGroup(null);
        this.loadProjects();
      }
    });
  }

  ngOnDestroy(): void {
    const projectId = this.joinedProjectId;
    this.joinedProjectId = null;
    if (projectId) {
      void this.signalRService.leaveProject(projectId);
    }
  }

  protected columnId(status: TaskStatus): string {
    return `board-column-${status}`;
  }

  protected columnTasks(status: TaskStatus): TaskListItemDto[] {
    return this.tasks()
      .filter((task) => task.status === status)
      .sort((a, b) => a.orderIndex - b.orderIndex || a.createdAt.localeCompare(b.createdAt));
  }

  protected visibleTasks(status: TaskStatus): TaskListItemDto[] {
    const search = this.searchTerm().trim().toLowerCase();
    const priority = this.priorityFilter();
    const assignee = this.assigneeFilter();
    return this.columnTasks(status).filter((task) => {
      if (search) {
        const haystack = `${task.title} ${task.description ?? ''}`.toLowerCase();
        if (!haystack.includes(search)) {
          return false;
        }
      }
      if (priority !== 'all' && task.priority !== priority) {
        return false;
      }
      if (assignee === 'unassigned' && task.assigneeId !== null) {
        return false;
      }
      if (assignee !== 'all' && assignee !== 'unassigned' && task.assigneeId !== assignee) {
        return false;
      }
      return true;
    });
  }

  protected onProjectSelected(projectId: string): void {
    this.selectedProjectId.set(projectId);
    void this.router.navigate(['/board'], { queryParams: { projectId } });
    this.setProject(projectId);
  }

  protected loadProjects(): void {
    if (this.projectsLoading()) {
      return;
    }
    this.projectsLoading.set(true);
    this.projectsError.set(null);
    this.projectsService.list({ page: 1, pageSize: 100 }).subscribe({
      next: (result) => {
        this.availableProjects.set(result.items);
        this.projectsLoading.set(false);
      },
      error: (err: unknown) => {
        this.projectsError.set(this.extractErrorMessage(err, 'Could not load projects.'));
        this.projectsLoading.set(false);
      },
    });
  }

  protected loadBoard(): void {
    const projectId = this.projectId();
    if (!projectId) {
      return;
    }
    this.loading.set(true);
    this.error.set(null);

    forkJoin({
      project: this.projectsService.getById(projectId),
      tasks: this.tasksService.listByProject(projectId),
    }).subscribe({
      next: ({ project, tasks }) => {
        this.project.set(project);
        this.tasks.set(this.sortTasks(tasks));
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(this.extractErrorMessage(err, 'Something went wrong while loading the board.'));
        this.loading.set(false);
      },
    });
  }

  protected openCreateDialog(): void {
    const project = this.project();
    if (!project) {
      return;
    }
    const ref = this.dialog.open<TaskFormDialogComponent, TaskFormDialogData, TaskDetailDto | null>(TaskFormDialogComponent, {
      width: '640px',
      maxWidth: '95vw',
      data: {
        mode: 'create',
        projectId: project.id,
        members: project.members.map((member) => ({ userId: member.userId, displayName: member.displayName })),
      },
    });

    ref.afterClosed().subscribe((result) => {
      if (result) {
        this.snackBar.open('Task created.', 'Dismiss', { duration: 3000 });
        this.loadBoard();
      }
    });
  }

  protected openTaskDetail(task: TaskListItemDto): void {
    const project = this.project();
    if (!project) {
      return;
    }
    this.tasksService.getById(task.id).subscribe({
      next: (detail) => {
        const ref = this.dialog.open<TaskDetailDialogComponent, TaskDetailDialogData, TaskDetailDialogResult>(
          TaskDetailDialogComponent,
          {
            width: '760px',
            maxWidth: '95vw',
            data: { task: detail, canManage: this.canManageTasks() },
          },
        );
        ref.afterClosed().subscribe((result) => {
          if (!result) {
            return;
          }
          if (result.action === 'edit') {
            this.openEditDialog(detail);
          }
          if (result.action === 'delete') {
            this.confirmDelete(detail);
          }
        });
      },
      error: (err: unknown) => {
        this.snackBar.open(this.extractErrorMessage(err, 'Could not load task details.'), 'Dismiss', { duration: 4000 });
      },
    });
  }

  protected onDrop(event: CdkDragDrop<TaskListItemDto[]>, targetStatus: TaskStatus): void {
    if (this.filtersActive()) {
      return;
    }

    const moved = event.item.data as TaskListItemDto;
    if (!moved) {
      return;
    }

    if (event.previousContainer === event.container) {
      if (event.previousIndex === event.currentIndex) {
        return;
      }
      this.reorderWithinColumn(moved, targetStatus, event.previousIndex, event.currentIndex);
      return;
    }

    this.moveAcrossColumns(moved, targetStatus, event.previousIndex, event.currentIndex);
  }

  protected formatDueDate(value: string | null): string {
    if (!value) {
      return 'No due date';
    }
    const date = new Date(value + 'T00:00:00');
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  protected isOverdue(value: string | null, status: TaskStatus): boolean {
    if (!value || status === TaskStatus.Done) {
      return false;
    }
    const today = new Date();
    const due = new Date(value + 'T00:00:00');
    today.setHours(0, 0, 0, 0);
    return due < today;
  }

  protected assigneeInitial(name: string | null): string {
    const trimmed = (name ?? '').trim();
    if (!trimmed) {
      return '?';
    }
    return trimmed.charAt(0).toUpperCase();
  }

  protected emptyColumnMessage(status: TaskStatus): string {
    if (status === TaskStatus.Todo) {
      return 'New work will land here.';
    }
    if (status === TaskStatus.InProgress) {
      return 'Drag a task here when work starts.';
    }
    if (status === TaskStatus.InReview) {
      return 'Tasks waiting for review appear here.';
    }
    return 'Finished tasks will collect here.';
  }

  private bindRealtimeEvents(): void {
    this.signalRService.taskCreated$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      this.handleTaskRealtimeChange(event.projectId, event.taskId);
    });
    this.signalRService.taskUpdated$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      this.handleTaskRealtimeChange(event.projectId, event.taskId);
    });
    this.signalRService.taskStatusChanged$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      this.handleTaskRealtimeStatusChange(event.projectId, event.taskId);
    });
    this.signalRService.taskAssigned$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      this.handleTaskRealtimeChange(event.projectId, event.taskId);
    });
    this.signalRService.taskDeleted$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event.projectId !== this.projectId()) {
        return;
      }
      this.tasks.update((items) => items.filter((item) => item.id !== event.taskId));
    });
  }

  private handleTaskRealtimeChange(projectId: string, taskId: string): void {
    if (projectId !== this.projectId()) {
      return;
    }
    if (this.movingTaskId() === taskId) {
      return;
    }
    this.tasksService.getById(taskId).subscribe({
      next: (task) => this.mergeTask(task),
      error: () => {
        this.loadBoard();
      },
    });
  }

  private handleTaskRealtimeStatusChange(projectId: string, taskId: string): void {
    if (projectId !== this.projectId()) {
      return;
    }
    if (this.movingTaskId() === taskId) {
      return;
    }
    this.loadBoard();
  }

  private async syncProjectGroup(projectId: string | null): Promise<void> {
    const previousProjectId = this.joinedProjectId;
    if (previousProjectId && previousProjectId !== projectId) {
      this.joinedProjectId = null;
      await this.signalRService.leaveProject(previousProjectId);
    }

    if (!projectId) {
      this.joinedProjectId = null;
      return;
    }

    if (this.joinedProjectId === projectId) {
      return;
    }

    this.joinedProjectId = projectId;
    await this.signalRService.joinProject(projectId);
  }

  private setProject(projectId: string): void {
    if (this.projectId() === projectId && this.project()) {
      void this.syncProjectGroup(projectId);
      return;
    }
    this.projectId.set(projectId);
    this.selectedProjectId.set(projectId);
    void this.syncProjectGroup(projectId);
    this.loadBoard();
  }

  private openEditDialog(task: TaskDetailDto): void {
    const project = this.project();
    if (!project) {
      return;
    }
    const ref = this.dialog.open<TaskFormDialogComponent, TaskFormDialogData, TaskDetailDto | null>(TaskFormDialogComponent, {
      width: '640px',
      maxWidth: '95vw',
      data: {
        mode: 'edit',
        projectId: project.id,
        members: project.members.map((member) => ({ userId: member.userId, displayName: member.displayName })),
        task,
      },
    });

    ref.afterClosed().subscribe((result) => {
      if (result) {
        this.snackBar.open('Task updated.', 'Dismiss', { duration: 3000 });
        this.loadBoard();
      }
    });
  }

  private confirmDelete(task: TaskDetailDto): void {
    const ref = this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
      width: '440px',
      maxWidth: '95vw',
      data: {
        title: 'Delete task',
        message: `Delete "${task.title}"? This action cannot be undone.`,
        confirmLabel: 'Delete',
        cancelLabel: 'Cancel',
        tone: 'danger',
      },
    });

    ref.afterClosed().subscribe((confirmed) => {
      if (!confirmed) {
        return;
      }
      this.tasksService.delete(task.id).subscribe({
        next: () => {
          this.snackBar.open('Task deleted.', 'Dismiss', { duration: 3000 });
          this.tasks.update((items) => items.filter((item) => item.id !== task.id));
        },
        error: (err: unknown) => {
          this.snackBar.open(this.extractErrorMessage(err, 'Could not delete the task.'), 'Dismiss', { duration: 4000 });
        },
      });
    });
  }

  private reorderWithinColumn(task: TaskListItemDto, status: TaskStatus, previousIndex: number, currentIndex: number): void {
    const column = this.columnTasks(status);
    const reordered = [...column];
    moveItemInArray(reordered, previousIndex, currentIndex);
    this.applyColumnOrder(status, reordered);
    this.movingTaskId.set(task.id);

    this.tasksService.moveOrder(task.id, { targetOrderIndex: currentIndex }).subscribe({
      next: (updated) => {
        this.mergeTask(updated);
        this.movingTaskId.set(null);
      },
      error: (err: unknown) => {
        this.movingTaskId.set(null);
        this.snackBar.open(this.extractErrorMessage(err, 'Could not reorder the task.'), 'Dismiss', { duration: 4000 });
        this.loadBoard();
      },
    });
  }

  private moveAcrossColumns(task: TaskListItemDto, targetStatus: TaskStatus, previousIndex: number, currentIndex: number): void {
    const sourceStatus = task.status;
    const source = this.columnTasks(sourceStatus);
    const target = this.columnTasks(targetStatus);
    const sourceCopy = [...source];
    const targetCopy = [...target];
    transferArrayItem(sourceCopy, targetCopy, previousIndex, currentIndex);
    const movedId = task.id;
    this.tasks.update((items) =>
      items.map((item) => (item.id === movedId ? { ...item, status: targetStatus } : item)),
    );
    this.applyColumnOrder(sourceStatus, sourceCopy);
    this.applyColumnOrder(targetStatus, targetCopy.map((item) => (item.id === movedId ? { ...item, status: targetStatus } : item)));
    this.movingTaskId.set(movedId);

    this.tasksService.moveStatus(movedId, { newStatus: targetStatus, targetOrderIndex: currentIndex }).subscribe({
      next: (updated) => {
        this.mergeTask(updated);
        this.movingTaskId.set(null);
      },
      error: (err: unknown) => {
        this.movingTaskId.set(null);
        this.snackBar.open(this.extractErrorMessage(err, 'Could not move the task.'), 'Dismiss', { duration: 4000 });
        this.loadBoard();
      },
    });
  }

  private applyColumnOrder(status: TaskStatus, ordered: TaskListItemDto[]): void {
    const orderedIds = new Map(ordered.map((task, index) => [task.id, index]));
    this.tasks.update((items) =>
      items.map((item) => {
        if (item.status !== status) {
          return item;
        }
        const nextIndex = orderedIds.get(item.id);
        if (nextIndex === undefined) {
          return item;
        }
        return { ...item, orderIndex: nextIndex };
      }),
    );
  }

  private mergeTask(updated: TaskDetailDto): void {
    this.tasks.update((items) => {
      const exists = items.some((item) => item.id === updated.id);
      const mapped: TaskListItemDto = {
        id: updated.id,
        projectId: updated.projectId,
        title: updated.title,
        description: updated.description,
        status: updated.status,
        priority: updated.priority,
        assigneeId: updated.assigneeId,
        assigneeDisplayName: updated.assigneeDisplayName,
        createdById: updated.createdById,
        createdByDisplayName: updated.createdByDisplayName,
        dueDate: updated.dueDate,
        orderIndex: updated.orderIndex,
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
      };
      if (!exists) {
        return this.sortTasks([...items, mapped]);
      }
      return this.sortTasks(items.map((item) => (item.id === updated.id ? mapped : item)));
    });
  }

  private sortTasks(tasks: TaskListItemDto[]): TaskListItemDto[] {
    return [...tasks].sort((a, b) => a.status - b.status || a.orderIndex - b.orderIndex || a.createdAt.localeCompare(b.createdAt));
  }

  private canManageTasks(): boolean {
    return !!this.authService.currentUser();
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
