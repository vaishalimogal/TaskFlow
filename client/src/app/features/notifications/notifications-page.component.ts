import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDividerModule } from '@angular/material/divider';
import { NotificationsService } from '../../core/services/notifications.service';
import { NotificationDto } from '../../core/models/notification.models';

@Component({
  selector: 'app-notifications-page',
  imports: [
    DatePipe,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatDividerModule,
  ],
  template: `
    <section class="page">
      <header class="page-header">
        <div>
          <p class="eyebrow">Inbox</p>
          <h1 class="title">Notifications</h1>
          <p class="subtitle">Updates from task and project activity.</p>
        </div>
        <div class="header-actions">
          <button mat-stroked-button type="button" (click)="load()" [disabled]="loading()">
            <mat-icon>refresh</mat-icon>
            Refresh
          </button>
          <button mat-flat-button type="button" (click)="markAllRead()" [disabled]="markingAllRead() || unreadCount() === 0">
            {{ markingAllRead() ? 'Marking...' : 'Mark all read' }}
          </button>
        </div>
      </header>

      @if (loading()) {
        <div class="state-block">
          <mat-spinner diameter="32"></mat-spinner>
          <p class="state-text">Loading notifications.</p>
        </div>
      } @else if (error()) {
        <mat-card class="state-card">
          <mat-icon class="error-icon">error_outline</mat-icon>
          <div class="state-copy">
            <p class="state-title">Could not load notifications</p>
            <p class="state-text">{{ error() }}</p>
          </div>
          <button mat-flat-button type="button" (click)="load()">Try again</button>
        </mat-card>
      } @else if (notifications().length === 0) {
        <mat-card class="empty-card">
          <mat-icon class="empty-icon">notifications_none</mat-icon>
          <p class="state-title">No notifications</p>
          <p class="state-text">When something needs your attention, it will show up here.</p>
        </mat-card>
      } @else {
        <mat-card class="list-card">
          <div class="list-header">
            <p class="list-summary">{{ unreadCount() }} unread</p>
          </div>
          <mat-divider></mat-divider>
          <div class="notification-list">
            @for (notification of notifications(); track notification.id) {
              <button
                type="button"
                class="notification-row"
                [class.notification-row-unread]="!notification.isRead"
                (click)="openNotification(notification)"
              >
                <span class="unread-dot" [class.unread-dot-visible]="!notification.isRead"></span>
                <div class="notification-main">
                  <div class="notification-top">
                    <p class="notification-title">{{ notification.title }}</p>
                    <span class="notification-time">{{ notification.createdAt | date: 'MMM d, y, h:mm a' }}</span>
                  </div>
                  <p class="notification-message">{{ notification.message }}</p>
                </div>
                <div class="notification-actions">
                  @if (!notification.isRead) {
                    <button
                      mat-button
                      type="button"
                      (click)="markRead(notification, $event)"
                      [disabled]="markingId() === notification.id"
                    >
                      {{ markingId() === notification.id ? 'Saving...' : 'Mark read' }}
                    </button>
                  }
                </div>
              </button>
            }
          </div>
        </mat-card>
      }
    </section>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      gap: 20px;
      max-width: 980px;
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

    .header-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .state-block {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 28px 4px;
      color: var(--mat-sys-on-surface-variant);
    }

    .state-card,
    .empty-card,
    .list-card {
      border: 1px solid var(--mat-sys-outline-variant);
      box-shadow: none;
    }

    .state-card {
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 20px;
      flex-wrap: wrap;
    }

    .state-copy {
      flex: 1;
      min-width: 220px;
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

    .empty-card {
      padding: 40px 24px;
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

    .list-header {
      padding: 14px 20px;
    }

    .list-summary {
      margin: 0;
      font: var(--mat-sys-label-large);
      color: var(--mat-sys-on-surface-variant);
    }

    .notification-list {
      display: flex;
      flex-direction: column;
    }

    .notification-row {
      display: flex;
      align-items: flex-start;
      gap: 14px;
      padding: 16px 20px;
      border: 0;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
      background: transparent;
      text-align: left;
      cursor: pointer;
      font: inherit;
      width: 100%;
    }

    .notification-row:last-child {
      border-bottom: 0;
    }

    .notification-row:hover {
      background: var(--mat-sys-surface-container-low);
    }

    .notification-row:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: -2px;
    }

    .notification-row-unread {
      background: var(--mat-sys-surface-container-lowest);
    }

    .unread-dot {
      width: 8px;
      height: 8px;
      margin-top: 7px;
      border-radius: 50%;
      background: transparent;
      flex-shrink: 0;
    }

    .unread-dot-visible {
      background: var(--mat-sys-primary);
    }

    .notification-main {
      flex: 1;
      min-width: 0;
    }

    .notification-top {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
    }

    .notification-title {
      margin: 0;
      font: var(--mat-sys-title-small);
      color: var(--mat-sys-on-surface);
    }

    .notification-time {
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
      white-space: nowrap;
      flex-shrink: 0;
    }

    .notification-message {
      margin: 4px 0 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
      white-space: pre-wrap;
      word-break: break-word;
    }

    .notification-actions {
      flex-shrink: 0;
      margin: -6px -8px 0 0;
    }

    @media (max-width: 720px) {
      .notification-row {
        flex-wrap: wrap;
      }

      .notification-actions {
        width: 100%;
        margin: 0;
        padding-left: 22px;
      }

      .notification-top {
        flex-direction: column;
        gap: 2px;
      }
    }
  `,
})
export class NotificationsPageComponent implements OnInit {
  private readonly notificationsService = inject(NotificationsService);
  private readonly router = inject(Router);

  protected readonly notifications = signal<NotificationDto[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly markingAllRead = signal(false);
  protected readonly markingId = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  protected unreadCount(): number {
    return this.notifications().filter((n) => !n.isRead).length;
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.notificationsService.list({ page: 1, pageSize: 50 }).subscribe({
      next: (items) => {
        this.notifications.set(items);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(this.extractErrorMessage(err, 'Something went wrong while loading notifications.'));
        this.loading.set(false);
      },
    });
  }

  protected markRead(notification: NotificationDto, event: MouseEvent): void {
    event.stopPropagation();
    if (notification.isRead || this.markingId()) {
      return;
    }

    this.markingId.set(notification.id);
    this.notificationsService.markRead(notification.id).subscribe({
      next: () => {
        this.notifications.update((items) =>
          items.map((item) => (item.id === notification.id ? { ...item, isRead: true } : item)),
        );
        this.markingId.set(null);
      },
      error: () => {
        this.markingId.set(null);
      },
    });
  }

  protected markAllRead(): void {
    if (this.markingAllRead() || this.unreadCount() === 0) {
      return;
    }

    this.markingAllRead.set(true);
    this.notificationsService.markAllRead().subscribe({
      next: () => {
        this.notifications.update((items) => items.map((item) => ({ ...item, isRead: true })));
        this.markingAllRead.set(false);
      },
      error: () => {
        this.markingAllRead.set(false);
      },
    });
  }

  protected openNotification(notification: NotificationDto): void {
    if (!notification.isRead) {
      this.notifications.update((items) =>
        items.map((item) => (item.id === notification.id ? { ...item, isRead: true } : item)),
      );
      this.notificationsService.markRead(notification.id).subscribe({
        error: () => {
          this.notifications.update((items) =>
            items.map((item) => (item.id === notification.id ? { ...item, isRead: false } : item)),
          );
        },
      });
    }

    if (notification.relatedProjectId) {
      void this.router.navigate(['/projects', notification.relatedProjectId, 'board']);
      return;
    }

    if (notification.relatedTaskId) {
      void this.router.navigate(['/', 'tasks']);
      return;
    }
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
