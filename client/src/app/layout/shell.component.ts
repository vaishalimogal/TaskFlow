import { Component, DestroyRef, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatDividerModule } from '@angular/material/divider';
import { MatBadgeModule } from '@angular/material/badge';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { APP_ROUTES } from '../core/constants/app-routes';
import { AuthService } from '../core/services/auth.service';
import { SignalRService } from '../core/services/signalr.service';
import { NotificationsService } from '../core/services/notifications.service';
import { NotificationDto } from '../core/models/notification.models';

interface NavItem {
  label: string;
  path: string;
  icon: string;
}

@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    DatePipe,
    MatToolbarModule,
    MatSidenavModule,
    MatListModule,
    MatIconModule,
    MatButtonModule,
    MatMenuModule,
    MatDividerModule,
    MatBadgeModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
})
export class ShellComponent implements OnInit, OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly signalRService = inject(SignalRService);
  private readonly notificationsService = inject(NotificationsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly appName = 'TaskFlow';
  protected readonly user = this.authService.currentUser;
  protected readonly loggingOut = signal(false);
  protected readonly notifications = signal<NotificationDto[]>([]);
  protected readonly notificationsLoading = signal(false);
  protected readonly notificationsError = signal<string | null>(null);
  protected readonly markingAllRead = signal(false);
  protected readonly unreadCount = computed(() => this.notifications().filter((n) => !n.isRead).length);
  protected readonly navItems: NavItem[] = [
    { label: 'Dashboard', path: `/${APP_ROUTES.dashboard}`, icon: 'dashboard' },
    { label: 'Projects', path: `/${APP_ROUTES.projects}`, icon: 'folder' },
    { label: 'Tasks', path: `/${APP_ROUTES.tasks}`, icon: 'task_alt' },
    { label: 'Board', path: `/${APP_ROUTES.board}`, icon: 'view_kanban' },
    { label: 'Team', path: `/${APP_ROUTES.team}`, icon: 'group' },
    { label: 'Notifications', path: `/${APP_ROUTES.notifications}`, icon: 'notifications' },
  ];

  ngOnInit(): void {
    void this.signalRService.connect();
    this.loadNotifications();

    this.signalRService.notificationReceived$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.loadNotifications(false);
      });
  }

  ngOnDestroy(): void {
    void this.signalRService.disconnect();
  }

  protected userInitial(): string {
    const name = this.user()?.displayName?.trim();
    if (!name) {
      return 'U';
    }
    return name.charAt(0).toUpperCase();
  }

  protected loadNotifications(showLoading = true): void {
    if (showLoading) {
      this.notificationsLoading.set(true);
    }
    this.notificationsError.set(null);
    this.notificationsService.list({ page: 1, pageSize: 10 }).subscribe({
      next: (items) => {
        this.notifications.set(items);
        this.notificationsLoading.set(false);
      },
      error: (err: unknown) => {
        this.notificationsError.set(this.extractErrorMessage(err, 'Could not load notifications.'));
        this.notificationsLoading.set(false);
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

    void this.router.navigate(['/', APP_ROUTES.notifications]);
  }

  protected markAllRead(): void {
    if (this.markingAllRead() || this.unreadCount() === 0) {
      return;
    }

    const previous = this.notifications();
    this.markingAllRead.set(true);
    this.notifications.update((items) => items.map((item) => ({ ...item, isRead: true })));
    this.notificationsService.markAllRead().subscribe({
      next: () => {
        this.markingAllRead.set(false);
      },
      error: () => {
        this.notifications.set(previous);
        this.markingAllRead.set(false);
      },
    });
  }

  protected logout(): void {
    if (this.loggingOut()) {
      return;
    }

    this.loggingOut.set(true);
    this.authService
      .logout()
      .pipe(finalize(() => this.loggingOut.set(false)))
      .subscribe({
        next: () => {
          void this.signalRService.disconnect();
          void this.router.navigate(['/', APP_ROUTES.auth, 'login']);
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
