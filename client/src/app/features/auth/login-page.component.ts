import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { finalize } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { APP_ROUTES } from '../../core/constants/app-routes';

@Component({
  selector: 'app-login-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
  ],
  template: `
    <div class="auth-page">
      <mat-card class="auth-card" appearance="outlined">
        <mat-card-header class="auth-card-header">
          <p class="auth-eyebrow">TaskFlow</p>
          <h1 class="auth-title">Sign in</h1>
          <p class="auth-subtitle">Use your account to continue to your workspace.</p>
        </mat-card-header>

        <mat-card-content>
          <form class="auth-form" [formGroup]="form" (ngSubmit)="onSubmit()" novalidate>
            <mat-form-field appearance="outline">
              <mat-label>Email</mat-label>
              <input matInput type="email" formControlName="email" autocomplete="email" />
              @if (form.controls.email.touched && form.controls.email.hasError('required')) {
                <mat-error>Email is required.</mat-error>
              }
              @if (form.controls.email.touched && form.controls.email.hasError('email')) {
                <mat-error>Enter a valid email address.</mat-error>
              }
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Password</mat-label>
              <input
                matInput
                [type]="hidePassword() ? 'password' : 'text'"
                formControlName="password"
                autocomplete="current-password"
              />
              <button
                mat-icon-button
                matSuffix
                type="button"
                (click)="togglePasswordVisibility()"
                [attr.aria-label]="hidePassword() ? 'Show password' : 'Hide password'"
                [attr.aria-pressed]="!hidePassword()"
              >
                <mat-icon>{{ hidePassword() ? 'visibility' : 'visibility_off' }}</mat-icon>
              </button>
              @if (form.controls.password.touched && form.controls.password.hasError('required')) {
                <mat-error>Password is required.</mat-error>
              }
            </mat-form-field>

            @if (errorMessage()) {
              <p class="form-error" role="alert">{{ errorMessage() }}</p>
            }

            <button
              mat-flat-button
              color="primary"
              type="submit"
              class="submit-button"
              [disabled]="loading()"
            >
              @if (loading()) {
                <span class="button-content">
                  <mat-spinner diameter="18"></mat-spinner>
                  <span>Signing in...</span>
                </span>
              } @else {
                <span>Sign in</span>
              }
            </button>
          </form>
        </mat-card-content>

        <mat-card-actions class="auth-actions">
          <p class="auth-alt">
            Don't have an account?
            <a [routerLink]="registerLink">Create one</a>
          </p>
        </mat-card-actions>
      </mat-card>
    </div>
  `,
  styles: `
    .auth-page {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      background: var(--mat-sys-surface-container-lowest);
    }

    .auth-card {
      width: 100%;
      max-width: 440px;
      padding: 8px 8px 16px;
      background: var(--mat-sys-surface);
    }

    .auth-card-header {
      display: flex;
      flex-direction: column;
      padding: 16px 16px 0;
      margin-bottom: 8px;
    }

    .auth-eyebrow {
      margin: 0 0 8px;
      font: var(--mat-sys-label-large);
      color: var(--mat-sys-primary);
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }

    .auth-title {
      margin: 0 0 8px;
      font: var(--mat-sys-headline-medium);
      color: var(--mat-sys-on-surface);
    }

    .auth-subtitle {
      margin: 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
    }

    .auth-form {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding-top: 8px;
    }

    .form-error {
      margin: 0;
      padding: 12px 14px;
      border-radius: 8px;
      background: var(--mat-sys-error-container);
      color: var(--mat-sys-on-error-container);
      font: var(--mat-sys-body-medium);
    }

    .submit-button {
      margin-top: 8px;
      min-height: 44px;
    }

    .button-content {
      display: inline-flex;
      align-items: center;
      gap: 10px;
    }

    .auth-actions {
      padding: 8px 16px 0;
    }

    .auth-alt {
      margin: 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);

      a {
        color: var(--mat-sys-primary);
        text-decoration: none;
        font-weight: 500;
      }

      a:hover {
        text-decoration: underline;
      }
    }
  `,
})
export class LoginPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly hidePassword = signal(true);
  protected readonly registerLink = ['/', APP_ROUTES.auth, 'register'];

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  protected togglePasswordVisibility(): void {
    this.hidePassword.update((value) => !value);
  }

  protected onSubmit(): void {
    if (this.loading()) {
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);

    this.authService
      .login(this.form.getRawValue())
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: () => {
          const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
          const destination =
            returnUrl && returnUrl.startsWith('/') ? returnUrl : '/' + APP_ROUTES.dashboard;
          void this.router.navigateByUrl(destination);
        },
        error: (error: unknown) => {
          this.errorMessage.set(this.resolveErrorMessage(error));
        },
      });
  }

  private resolveErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401) {
        return 'Invalid email or password.';
      }

      if (error.status === 400) {
        const detail = this.readProblemDetail(error.error);
        return detail ?? 'Please check your details and try again.';
      }

      if (error.status === 0) {
        return 'Unable to reach the server. Please try again.';
      }

      const detail = this.readProblemDetail(error.error);
      if (detail) {
        return detail;
      }
    }

    return 'Something went wrong. Please try again.';
  }

  private readProblemDetail(payload: unknown): string | null {
    if (!payload || typeof payload !== 'object') {
      return null;
    }

    const record = payload as Record<string, unknown>;
    const detail = record['detail'];
    if (typeof detail === 'string' && detail.trim().length > 0) {
      return detail;
    }

    const title = record['title'];
    if (typeof title === 'string' && title.trim().length > 0) {
      return title;
    }

    return null;
  }
}
