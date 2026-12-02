import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

const share = (part: number, total: number): number =>
  total > 0 ? Math.min(100, Math.max(0, (part / total) * 100)) : 0;

@Component({
  selector: 'dba-progress-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="progress__head">
      <span class="progress__label">{{ label() }}</span>
      <code class="progress__value">{{ valueText() }}</code>
    </div>
    <div
      class="progress__track"
      role="progressbar"
      [attr.aria-label]="label()"
      [attr.aria-valuenow]="settled()"
      aria-valuemin="0"
      [attr.aria-valuemax]="total()"
    >
      <span class="progress__fill progress__fill--done" [style.width.%]="donePercent()"></span>
      <span class="progress__fill progress__fill--failed" [style.width.%]="failedPercent()"></span>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .progress__head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
    }

    .progress__label {
      font-size: var(--dba-text-cell);
      font-weight: 600;
      color: var(--dba-ink);
    }

    .progress__value {
      font-family: var(--dba-font-mono);
      font-size: var(--dba-text-id);
      color: var(--dba-text);
      white-space: nowrap;
    }

    .progress__track {
      display: flex;
      height: 8px;
      overflow: hidden;
      border-radius: var(--dba-radius-bar);
      background: var(--dba-border-row);
    }

    .progress__fill {
      height: 100%;
      transition: width 0.3s ease;
    }

    .progress__fill--done {
      background: var(--dba-quota-ok);
    }

    .progress__fill--failed {
      background: var(--dba-quota-over);
    }
  `,
})
export class ProgressBarComponent {
  readonly label = input.required<string>();
  readonly total = input.required<number>();
  readonly done = input.required<number>();
  readonly failed = input(0);
  readonly valueText = input('');

  protected readonly settled = computed(() => this.done() + this.failed());
  protected readonly donePercent = computed(() => share(this.done(), this.total()));
  protected readonly failedPercent = computed(() =>
    Math.min(share(this.failed(), this.total()), 100 - this.donePercent()),
  );
}
