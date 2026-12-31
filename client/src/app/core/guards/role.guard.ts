import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { APP_ROUTES } from '../constants/app-routes';

export const roleGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  const requiredRoles = route.data['roles'] as string[] | undefined;
  if (!requiredRoles || requiredRoles.length === 0) {
    return true;
  }

  const user = auth.currentUser();
  if (!user) {
    return router.createUrlTree(['/', APP_ROUTES.auth, 'login']);
  }

  const hasRole = requiredRoles.some((role) => user.roles.includes(role));
  if (hasRole) {
    return true;
  }

  return router.createUrlTree(['/', APP_ROUTES.dashboard]);
};
