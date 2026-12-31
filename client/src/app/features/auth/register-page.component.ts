import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { finalize } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../../core/services/auth.service';
import { APP_ROUTES } from '../../core/constants/app-routes';

function confirmPasswordValidator(control: AbstractControl): ValidationErrors | null {
  const password = control.parent?.get('password')?.value;
  const confirmPassword = control.value;

  if (!confirmPassword || !password) {
    return null;
  }

  return password === confirmPassword ? null : { passwordsMismatch: true };
}

@Component({
  selector: 'app-register-page',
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
          <h1 class="auth-title">Create account</h1>
          <p class="auth-subtitle">Set up your account to start using TaskFlow.</p>
        </mat-card-header>

        <mat-card-content>
          <form class="auth-form" [formGroup]="form" (ngSubmit)="onSubmit()" novalidate>
            <mat-form-field appearance="outline">
              <mat-label>Display name</mat-label>
              <input matInput type="text" formControlName="displayName" autocomplete="name" />
              @if (
                form.controls.displayName.touched && form.controls.displayName.hasError('required')
              ) {
                <mat-error>Display name is required.</mat-error>
              }
              @if (
                form.controls.displayName.touched && form.controls.displayName.hasError('maxlength')
              ) {
                <mat-error>Display name is too long.</mat-error>
              }
            </mat-form-field>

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
                autocomplete="new-password"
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
              @if (form.controls.password.touched && form.controls.password.hasError('minlength')) {
                <mat-error>Password must be at least 8 characters.</mat-error>
              }
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Confirm password</mat-label>
              <input
                matInput
                [type]="hidePassword() ? 'password' : 'text'"
                formControlName="confirmPassword"
                autocomplete="new-password"
              />
              @if (
                form.controls.confirmPassword.touched &&
                form.controls.confirmPassword.hasError('required')
              ) {
                <mat-error>Please confirm your password.</mat-error>
              }
              @if (
                form.controls.confirmPassword.touched &&
                form.controls.confirmPassword.hasError('passwordsMismatch')
              ) {
                <mat-error>Passwords do not match.</mat-error>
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
                  <span>Creating account...</span>
                </span>
              } @else {
                <span>Create account</span>
              }
            </button>
          </form>
        </mat-card-content>

        <mat-card-actions class="auth-actions">
          <p class="auth-alt">
            Already have an account?
            <a [routerLink]="loginLink">Sign in</a>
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
      max-width: 480px;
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
export class RegisterPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly hidePassword = signal(true);
  protected readonly loginLink = ['/', APP_ROUTES.auth, 'login'];

  protected readonly form = this.fb.nonNullable.group({
    displayName: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    confirmPassword: ['', [Validators.required, confirmPasswordValidator]],
  });

  constructor() {
    this.form.controls.password.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.form.controls.confirmPassword.updateValueAndValidity();
    });
  }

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

    const { displayName, email, password } = this.form.getRawValue();
    this.authService
      .register({ displayName, email, password })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: () => {
          void this.router.navigate(['/', APP_ROUTES.dashboard]);
        },
        error: (error: unknown) => {
          this.errorMessage.set(this.resolveErrorMessage(error));
        },
      });
  }

  private resolveErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 409) {
        const detail = this.readProblemDetail(error.error);
        return detail ?? 'An account with this email already exists.';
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
