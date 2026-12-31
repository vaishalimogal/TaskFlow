import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { MatChipsModule } from '@angular/material/chips';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { DashboardService } from '../../core/services/dashboard.service';
import {
  DashboardSummaryDto,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TaskItemStatus,
  TaskPriority,
} from '../../core/models/dashboard.models';

interface StatCard {
  label: string;
  value: number;
  icon: string;
  tone: 'neutral' | 'accent' | 'warn' | 'success';
}

@Component({
  selector: 'app-dashboard-page',
  imports: [
    DatePipe,
    RouterLink,
    MatCardModule,
    MatIconModule,
    MatTableModule,
    MatChipsModule,
    MatButtonModule,
    MatProgressSpinnerModule,
  ],
  template: `
    <section class="page">
      <header class="page-header">
        <div>
          <p class="eyebrow">Overview</p>
          <h1 class="title">Dashboard</h1>
          <p class="subtitle">A snapshot of your projects and work in motion.</p>
        </div>
        <button mat-stroked-button type="button" (click)="load()" [disabled]="loading()">
          <mat-icon>refresh</mat-icon>
          Refresh
        </button>
      </header>

      @if (loading()) {
        <div class="state-block">
          <mat-spinner diameter="36"></mat-spinner>
          <p class="state-text">Loading dashboard…</p>
        </div>
      } @else if (error()) {
        <mat-card class="state-card state-card-error">
          <mat-icon class="state-icon error-icon">error_outline</mat-icon>
          <div>
            <p class="state-title">Could not load dashboard</p>
            <p class="state-text">{{ error() }}</p>
          </div>
          <button mat-flat-button type="button" (click)="load()">Try again</button>
        </mat-card>
      } @else if (summary(); as s) {
        <div class="stats-grid">
          @for (card of statCards(s); track card.label) {
            <mat-card class="stat-card" [class]="'stat-card tone-' + card.tone">
              <div class="stat-icon-wrap">
                <mat-icon>{{ card.icon }}</mat-icon>
              </div>
              <div class="stat-body">
                <p class="stat-value">{{ card.value }}</p>
                <p class="stat-label">{{ card.label }}</p>
              </div>
            </mat-card>
          }
        </div>

        <div class="content-grid">
          <mat-card class="panel-card">
            <div class="panel-header">
              <div>
                <h2 class="panel-title">Task breakdown</h2>
                <p class="panel-subtitle">Where work stands right now</p>
              </div>
            </div>
            <div class="breakdown-list">
              <div class="breakdown-row">
                <span class="breakdown-dot dot-todo"></span>
                <span class="breakdown-label">To do</span>
                <span class="breakdown-value">{{ s.todoTasks }}</span>
                <div class="breakdown-bar">
                  <div class="breakdown-fill fill-todo" [style.width.%]="percent(s.todoTasks, s.totalTasks)"></div>
                </div>
              </div>
              <div class="breakdown-row">
                <span class="breakdown-dot dot-progress"></span>
                <span class="breakdown-label">In progress</span>
                <span class="breakdown-value">{{ s.inProgressTasks }}</span>
                <div class="breakdown-bar">
                  <div class="breakdown-fill fill-progress" [style.width.%]="percent(s.inProgressTasks, s.totalTasks)"></div>
                </div>
              </div>
              <div class="breakdown-row">
                <span class="breakdown-dot dot-review"></span>
                <span class="breakdown-label">In review</span>
                <span class="breakdown-value">{{ s.inReviewTasks }}</span>
                <div class="breakdown-bar">
                  <div class="breakdown-fill fill-review" [style.width.%]="percent(s.inReviewTasks, s.totalTasks)"></div>
                </div>
              </div>
              <div class="breakdown-row">
                <span class="breakdown-dot dot-done"></span>
                <span class="breakdown-label">Done</span>
                <span class="breakdown-value">{{ s.doneTasks }}</span>
                <div class="breakdown-bar">
                  <div class="breakdown-fill fill-done" [style.width.%]="percent(s.doneTasks, s.totalTasks)"></div>
                </div>
              </div>
            </div>
            @if (s.totalTasks === 0) {
              <p class="empty-note">No tasks yet. Tasks you create across projects will show up here.</p>
            }
          </mat-card>

          <mat-card class="panel-card attention-card">
            <div class="panel-header">
              <div>
                <h2 class="panel-title">Needs attention</h2>
                <p class="panel-subtitle">Items worth a look</p>
              </div>
            </div>
            <div class="attention-list">
              <div class="attention-item">
                <div class="attention-icon-wrap warn">
                  <mat-icon>schedule</mat-icon>
                </div>
                <div>
                  <p class="attention-value">{{ s.overdueTasks }}</p>
                  <p class="attention-label">Overdue tasks</p>
                </div>
              </div>
              <div class="attention-item">
                <div class="attention-icon-wrap accent">
                  <mat-icon>person</mat-icon>
                </div>
                <div>
                  <p class="attention-value">{{ s.myAssignedTasks }}</p>
                  <p class="attention-label">Assigned to you</p>
                </div>
              </div>
              <div class="attention-item">
                <div class="attention-icon-wrap neutral">
                  <mat-icon>folder_open</mat-icon>
                </div>
                <div>
                  <p class="attention-value">{{ s.totalProjects }}</p>
                  <p class="attention-label">Active projects</p>
                </div>
              </div>
            </div>
          </mat-card>
        </div>

        <mat-card class="panel-card">
          <div class="panel-header">
            <div>
              <h2 class="panel-title">Recent tasks</h2>
              <p class="panel-subtitle">Latest updates across your projects</p>
            </div>
          </div>

          @if (s.recentTasks.length === 0) {
            <div class="table-empty">
              <mat-icon class="table-empty-icon">inbox</mat-icon>
              <p class="state-title">No recent tasks</p>
              <p class="state-text">When tasks are created or updated, they’ll appear here.</p>
            </div>
          } @else {
            <div class="table-wrap">
              <table mat-table [dataSource]="s.recentTasks" class="tasks-table">
                <ng-container matColumnDef="title">
                  <th mat-header-cell *matHeaderCellDef>Task</th>
                  <td mat-cell *matCellDef="let row">
                    <div class="task-title-cell">
                      <span class="task-title">{{ row.title }}</span>
                      <span class="task-project">{{ row.projectName }}</span>
                    </div>
                  </td>
                </ng-container>

                <ng-container matColumnDef="status">
                  <th mat-header-cell *matHeaderCellDef>Status</th>
                  <td mat-cell *matCellDef="let row">
                    <span class="chip" [class]="'chip status-' + row.status">{{ statusLabel(row.status) }}</span>
                  </td>
                </ng-container>

                <ng-container matColumnDef="priority">
                  <th mat-header-cell *matHeaderCellDef>Priority</th>
                  <td mat-cell *matCellDef="let row">
                    <span class="chip priority-chip" [class]="'chip priority-' + row.priority">{{ priorityLabel(row.priority) }}</span>
                  </td>
                </ng-container>

                <ng-container matColumnDef="dueDate">
                  <th mat-header-cell *matHeaderCellDef>Due</th>
                  <td mat-cell *matCellDef="let row">
                    <span [class.muted]="!row.dueDate">
                      {{ row.dueDate ? (row.dueDate | date: 'MMM d, y') : 'No due date' }}
                    </span>
                  </td>
                </ng-container>

                <ng-container matColumnDef="updatedAt">
                  <th mat-header-cell *matHeaderCellDef>Updated</th>
                  <td mat-cell *matCellDef="let row">
                    <span class="muted">{{ row.updatedAt | date: 'MMM d, y, h:mm a' }}</span>
                  </td>
                </ng-container>

                <ng-container matColumnDef="actions">
                  <th mat-header-cell *matHeaderCellDef></th>
                  <td mat-cell *matCellDef="let row" class="actions-cell">
                    <a mat-button [routerLink]="['/projects', row.projectId]">View project</a>
                  </td>
                </ng-container>

                <tr mat-header-row *matHeaderRowDef="displayedColumns"></tr>
                <tr mat-row *matRowDef="let row; columns: displayedColumns"></tr>
              </table>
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
      gap: 24px;
      max-width: 1320px;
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

    .stats-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 16px;
    }

    .stat-card {
      padding: 20px;
      display: flex;
      flex-direction: row;
      align-items: flex-start;
      gap: 16px;
      border: 1px solid var(--mat-sys-outline-variant);
      box-shadow: none;
    }

    .stat-icon-wrap {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      background: var(--mat-sys-surface-container-high);
      color: var(--mat-sys-on-surface-variant);
    }

    .tone-accent .stat-icon-wrap {
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
    }

    .tone-success .stat-icon-wrap {
      background: #dcefe3;
      color: #1f5c3a;
    }

    .tone-warn .stat-icon-wrap {
      background: #fde8e4;
      color: #a13a2a;
    }

    .stat-body {
      min-width: 0;
    }

    .stat-value {
      margin: 0;
      font: var(--mat-sys-headline-small);
      color: var(--mat-sys-on-surface);
      line-height: 1.1;
    }

    .stat-label {
      margin: 6px 0 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
    }

    .content-grid {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
      gap: 16px;
    }

    .panel-card {
      padding: 20px;
      border: 1px solid var(--mat-sys-outline-variant);
      box-shadow: none;
    }

    .panel-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 20px;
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

    .breakdown-list {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .breakdown-row {
      display: grid;
      grid-template-columns: 12px 110px 36px minmax(0, 1fr);
      align-items: center;
      gap: 12px;
    }

    .breakdown-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
    }

    .dot-todo { background: #8a93a1; }
    .dot-progress { background: #3b78c8; }
    .dot-review { background: #c07a1a; }
    .dot-done { background: #3a8f62; }

    .breakdown-label {
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface);
    }

    .breakdown-value {
      font: var(--mat-sys-label-large);
      color: var(--mat-sys-on-surface);
      text-align: right;
    }

    .breakdown-bar {
      height: 8px;
      border-radius: 999px;
      background: var(--mat-sys-surface-container-high);
      overflow: hidden;
    }

    .breakdown-fill {
      height: 100%;
      border-radius: 999px;
      min-width: 0;
      transition: width 180ms ease;
    }

    .fill-todo { background: #8a93a1; }
    .fill-progress { background: #3b78c8; }
    .fill-review { background: #c07a1a; }
    .fill-done { background: #3a8f62; }

    .empty-note {
      margin: 16px 0 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
    }

    .attention-list {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .attention-item {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .attention-icon-wrap {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .attention-icon-wrap.warn {
      background: #fde8e4;
      color: #a13a2a;
    }

    .attention-icon-wrap.accent {
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
    }

    .attention-icon-wrap.neutral {
      background: var(--mat-sys-surface-container-high);
      color: var(--mat-sys-on-surface-variant);
    }

    .attention-value {
      margin: 0;
      font: var(--mat-sys-title-large);
      color: var(--mat-sys-on-surface);
      line-height: 1.1;
    }

    .attention-label {
      margin: 4px 0 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
    }

    .table-wrap {
      overflow-x: auto;
    }

    .tasks-table {
      width: 100%;
    }

    .task-title-cell {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 6px 0;
    }

    .task-title {
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface);
    }

    .task-project {
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
    }

    .chip {
      display: inline-flex;
      align-items: center;
      padding: 4px 10px;
      border-radius: 999px;
      font: var(--mat-sys-label-medium);
      white-space: nowrap;
    }

    .status-0 { background: #eef0f3; color: #4a5563; }
    .status-1 { background: #e3effb; color: #1f5a9a; }
    .status-2 { background: #fbf0dc; color: #8a5608; }
    .status-3 { background: #e1f0e7; color: #1f6140; }

    .priority-0 { background: #f1f3f5; color: #5a6472; }
    .priority-1 { background: #e8f1fb; color: #2f629b; }
    .priority-2 { background: #fdebdc; color: #a14d10; }
    .priority-3 { background: #f9e2df; color: #a1322a; }

    .muted {
      color: var(--mat-sys-on-surface-variant);
    }

    .actions-cell {
      text-align: right;
      white-space: nowrap;
    }

    .table-empty {
      padding: 40px 16px;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
    }

    .table-empty-icon {
      font-size: 40px;
      width: 40px;
      height: 40px;
      color: var(--mat-sys-on-surface-variant);
      margin-bottom: 8px;
    }

    @media (max-width: 1100px) {
      .stats-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .content-grid {
        grid-template-columns: 1fr;
      }
    }

    @media (max-width: 720px) {
      .stats-grid {
        grid-template-columns: 1fr;
      }
      .breakdown-row {
        grid-template-columns: 12px 90px 32px minmax(0, 1fr);
        gap: 8px;
      }
      .actions-cell {
        text-align: left;
      }
    }
  `,
})
export class DashboardPageComponent implements OnInit {
  private readonly dashboardService = inject(DashboardService);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly summary = signal<DashboardSummaryDto | null>(null);
  protected readonly displayedColumns = ['title', 'status', 'priority', 'dueDate', 'updatedAt', 'actions'];

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.dashboardService.getSummary().subscribe({
      next: (summary) => {
        this.summary.set(summary);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Something went wrong while fetching the summary. Please try again.');
        this.loading.set(false);
      },
    });
  }

  protected statCards(summary: DashboardSummaryDto): StatCard[] {
    return [
      { label: 'Total projects', value: summary.totalProjects, icon: 'folder_open', tone: 'accent' },
      { label: 'Total tasks', value: summary.totalTasks, icon: 'assignment', tone: 'neutral' },
      { label: 'Done tasks', value: summary.doneTasks, icon: 'check_circle', tone: 'success' },
      { label: 'Overdue tasks', value: summary.overdueTasks, icon: 'warning_amber', tone: 'warn' },
    ];
  }

  protected percent(value: number, total: number): number {
    if (total <= 0) {
      return 0;
    }
    return Math.round((value / total) * 100);
  }

  protected statusLabel(status: TaskItemStatus): string {
    return TASK_STATUS_LABELS[status] ?? 'Unknown';
  }

  protected priorityLabel(priority: TaskPriority): string {
    return TASK_PRIORITY_LABELS[priority] ?? 'Unknown';
  }
}
