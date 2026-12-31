import { Routes } from '@angular/router';
import { ProjectsPageComponent } from './projects-page.component';
import { ProjectDetailPageComponent } from './project-detail-page.component';
import { KanbanBoardPageComponent } from '../kanban-board/kanban-board-page.component';

export const PROJECTS_ROUTES: Routes = [
  {
    path: '',
    component: ProjectsPageComponent,
  },
  {
    path: ':id/board',
    component: KanbanBoardPageComponent,
  },
  {
    path: ':id',
    component: ProjectDetailPageComponent,
  },
];
