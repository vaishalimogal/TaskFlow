import { Routes } from '@angular/router';
import { guestGuard } from '../../core/guards/guest.guard';
import { LoginPageComponent } from './login-page.component';
import { RegisterPageComponent } from './register-page.component';

export const AUTH_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'login',
  },
  {
    path: 'login',
    component: LoginPageComponent,
    canActivate: [guestGuard],
  },
  {
    path: 'register',
    component: RegisterPageComponent,
    canActivate: [guestGuard],
  },
];
