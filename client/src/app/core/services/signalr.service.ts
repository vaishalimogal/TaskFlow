import { Injectable, OnDestroy, inject } from '@angular/core';
import {
  HubConnection,
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
} from '@microsoft/signalr';
import { Observable, Subject } from 'rxjs';
import { API_BASE_URL } from './api-base-url.token';
import { AuthService } from './auth.service';
import {
  NotificationReceivedRealtimeDto,
  TaskAssignedRealtimeDto,
  TaskCommentAddedRealtimeDto,
  TaskCreatedRealtimeDto,
  TaskDeletedRealtimeDto,
  TaskStatusChangedRealtimeDto,
  TaskUpdatedRealtimeDto,
} from '../models/realtime.models';

@Injectable({ providedIn: 'root' })
export class SignalRService implements OnDestroy {
  private readonly apiBaseUrl = inject(API_BASE_URL);
  private readonly authService = inject(AuthService);

  private connection: HubConnection | null = null;
  private startPromise: Promise<void> | null = null;
  private activeProjectId: string | null = null;
  private manuallyStopped = false;

  private readonly taskCreatedSubject = new Subject<TaskCreatedRealtimeDto>();
  private readonly taskUpdatedSubject = new Subject<TaskUpdatedRealtimeDto>();
  private readonly taskStatusChangedSubject = new Subject<TaskStatusChangedRealtimeDto>();
  private readonly taskAssignedSubject = new Subject<TaskAssignedRealtimeDto>();
  private readonly taskDeletedSubject = new Subject<TaskDeletedRealtimeDto>();
  private readonly taskCommentAddedSubject = new Subject<TaskCommentAddedRealtimeDto>();
  private readonly notificationReceivedSubject = new Subject<NotificationReceivedRealtimeDto>();

  readonly taskCreated$: Observable<TaskCreatedRealtimeDto> = this.taskCreatedSubject.asObservable();
  readonly taskUpdated$: Observable<TaskUpdatedRealtimeDto> = this.taskUpdatedSubject.asObservable();
  readonly taskStatusChanged$: Observable<TaskStatusChangedRealtimeDto> = this.taskStatusChangedSubject.asObservable();
  readonly taskAssigned$: Observable<TaskAssignedRealtimeDto> = this.taskAssignedSubject.asObservable();
  readonly taskDeleted$: Observable<TaskDeletedRealtimeDto> = this.taskDeletedSubject.asObservable();
  readonly taskCommentAdded$: Observable<TaskCommentAddedRealtimeDto> = this.taskCommentAddedSubject.asObservable();
  readonly notificationReceived$: Observable<NotificationReceivedRealtimeDto> = this.notificationReceivedSubject.asObservable();

  async connect(): Promise<void> {
    if (!this.authService.isAuthenticated()) {
      return;
    }

    const connection = this.ensureConnection();
    if (connection.state === HubConnectionState.Connected) {
      return;
    }
    if (this.startPromise) {
      return this.startPromise;
    }

    this.manuallyStopped = false;
    this.startPromise = connection
      .start()
      .then(async () => {
        await this.rejoinActiveProject();
      })
      .catch((err: unknown) => {
        if (!this.manuallyStopped) {
          console.error('SignalR connection failed to start.', err);
        }
      })
      .finally(() => {
        this.startPromise = null;
      });

    return this.startPromise;
  }

  async disconnect(): Promise<void> {
    this.manuallyStopped = true;
    this.activeProjectId = null;
    const connection = this.connection;
    this.startPromise = null;
    if (!connection) {
      return;
    }
    if (
      connection.state === HubConnectionState.Connected ||
      connection.state === HubConnectionState.Connecting ||
      connection.state === HubConnectionState.Reconnecting
    ) {
      try {
        await connection.stop();
      } catch (err: unknown) {
        console.error('SignalR connection failed to stop cleanly.', err);
      }
    }
  }

  async joinProject(projectId: string): Promise<void> {
    if (!projectId) {
      return;
    }

    const previousProjectId = this.activeProjectId;
    this.activeProjectId = projectId;
    await this.connect();

    const connection = this.connection;
    if (!connection || connection.state !== HubConnectionState.Connected) {
      return;
    }

    if (previousProjectId && previousProjectId !== projectId) {
      await this.leaveProjectGroup(previousProjectId);
    }

    try {
      await connection.invoke('JoinProject', projectId);
    } catch (err: unknown) {
      console.error('Failed to join SignalR project group.', err);
    }
  }

  async leaveProject(projectId: string): Promise<void> {
    if (!projectId) {
      return;
    }

    if (this.activeProjectId === projectId) {
      this.activeProjectId = null;
    }

    const connection = this.connection;
    if (!connection || connection.state !== HubConnectionState.Connected) {
      return;
    }

    await this.leaveProjectGroup(projectId);
  }

  getConnectionId(): string | null {
    return this.connection?.connectionId ?? null;
  }

  ngOnDestroy(): void {
    const connection = this.connection;
    this.connection = null;
    this.activeProjectId = null;
    this.startPromise = null;
    this.manuallyStopped = true;

    this.taskCreatedSubject.complete();
    this.taskUpdatedSubject.complete();
    this.taskStatusChangedSubject.complete();
    this.taskAssignedSubject.complete();
    this.taskDeletedSubject.complete();
    this.taskCommentAddedSubject.complete();
    this.notificationReceivedSubject.complete();

    if (connection) {
      void connection.stop();
    }
  }

  private ensureConnection(): HubConnection {
    if (this.connection) {
      return this.connection;
    }

    const connection = new HubConnectionBuilder()
      .withUrl(this.buildHubUrl(), {
        accessTokenFactory: () => this.authService.getAccessToken() ?? '',
      })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build();

    connection.on('taskCreated', (payload: TaskCreatedRealtimeDto) => {
      this.taskCreatedSubject.next(payload);
    });
    connection.on('taskUpdated', (payload: TaskUpdatedRealtimeDto) => {
      this.taskUpdatedSubject.next(payload);
    });
    connection.on('taskStatusChanged', (payload: TaskStatusChangedRealtimeDto) => {
      this.taskStatusChangedSubject.next(payload);
    });
    connection.on('taskAssigned', (payload: TaskAssignedRealtimeDto) => {
      this.taskAssignedSubject.next(payload);
    });
    connection.on('taskDeleted', (payload: TaskDeletedRealtimeDto) => {
      this.taskDeletedSubject.next(payload);
    });
    connection.on('taskCommentAdded', (payload: TaskCommentAddedRealtimeDto) => {
      this.taskCommentAddedSubject.next(payload);
    });
    connection.on('notificationReceived', (payload: NotificationReceivedRealtimeDto) => {
      this.notificationReceivedSubject.next(payload);
    });

    connection.onreconnected(() => {
      void this.rejoinActiveProject();
    });

    connection.onclose((err) => {
      if (!this.manuallyStopped && err) {
        console.error('SignalR connection closed.', err);
      }
    });

    this.connection = connection;
    return connection;
  }

  private async rejoinActiveProject(): Promise<void> {
    const projectId = this.activeProjectId;
    const connection = this.connection;
    if (!projectId || !connection || connection.state !== HubConnectionState.Connected) {
      return;
    }

    try {
      await connection.invoke('JoinProject', projectId);
    } catch (err: unknown) {
      console.error('Failed to rejoin SignalR project group.', err);
    }
  }

  private async leaveProjectGroup(projectId: string): Promise<void> {
    const connection = this.connection;
    if (!connection || connection.state !== HubConnectionState.Connected) {
      return;
    }

    try {
      await connection.invoke('LeaveProject', projectId);
    } catch (err: unknown) {
      console.error('Failed to leave SignalR project group.', err);
    }
  }

  private buildHubUrl(): string {
    const base = this.apiBaseUrl.replace(/\/+$/, '');
    const root = base.endsWith('/api') ? base.slice(0, -'/api'.length) : base;
    return `${root}/hubs/taskflow`;
  }
}
