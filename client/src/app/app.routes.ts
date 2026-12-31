import { Routes } from '@angular/router';
import { ShellComponent } from './layout/shell.component';
import { APP_ROUTES } from './core/constants/app-routes';
import { authGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: APP_ROUTES.dashboard,
      },
      {
        path: APP_ROUTES.dashboard,
        loadChildren: () =>
          import('./features/dashboard/dashboard.routes').then((m) => m.DASHBOARD_ROUTES),
      },
      {
        path: APP_ROUTES.projects,
        loadChildren: () =>
          import('./features/projects/projects.routes').then((m) => m.PROJECTS_ROUTES),
      },
      {
        path: APP_ROUTES.tasks,
        loadChildren: () => import('./features/tasks/tasks.routes').then((m) => m.TASKS_ROUTES),
      },
      {
        path: APP_ROUTES.board,
        loadChildren: () =>
          import('./features/kanban-board/kanban-board.routes').then((m) => m.KANBAN_BOARD_ROUTES),
      },
      {
        path: APP_ROUTES.team,
        loadChildren: () => import('./features/team/team.routes').then((m) => m.TEAM_ROUTES),
      },
      {
        path: APP_ROUTES.notifications,
        loadChildren: () =>
          import('./features/notifications/notifications.routes').then(
            (m) => m.NOTIFICATIONS_ROUTES,
          ),
      },
    ],
  },
  {
    path: APP_ROUTES.auth,
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.AUTH_ROUTES),
  },
  {
    path: '**',
    redirectTo: APP_ROUTES.dashboard,
  },
];
