import { Component } from '@angular/core';

@Component({
  selector: 'app-tasks-page',
  template: `
    <section class="feature-page">
      <p class="feature-eyebrow">TaskFlow</p>
      <h1 class="feature-title">Tasks</h1>
      <p class="feature-description">Task management views will appear here.</p>
    </section>
  `,
  styles: `
    .feature-page {
      max-width: 720px;
    }

    .feature-eyebrow {
      margin: 0 0 8px;
      font: var(--mat-sys-label-large);
      color: var(--mat-sys-primary);
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }

    .feature-title {
      margin: 0 0 8px;
      font: var(--mat-sys-headline-medium);
      color: var(--mat-sys-on-surface);
    }

    .feature-description {
      margin: 0;
      font: var(--mat-sys-body-large);
      color: var(--mat-sys-on-surface-variant);
    }
  `
})
export class TasksPageComponent {}
