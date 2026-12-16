import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonComponent } from '../../../shared/ui/button.component';
import { IconComponent } from '../../../shared/ui/icon.component';
import { prettyText } from '../data/request-view';

@Component({
  selector: 'dba-request-content',
  imports: [TranslatePipe, ButtonComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="head">
      <h3 class="dba-panel head__title">{{ titleKey() | translate }}</h3>
      @if (text()) {
        <button dba-button variant="secondary" type="button" (click)="copy()">
          <db-icon [name]="copied() ? 'check' : 'copy'" [size]="15" />
          {{ (copied() ? 'ireq.copied' : 'ireq.copy') | translate }}
        </button>
      }
    </div>
    @if (text()) {
      <pre class="item__code dba-mono">{{ pretty() }}</pre>
    } @else {
      <p class="dba-meta note">{{ emptyKey() | translate }}</p>
    }
    @if (truncated()) {
      <p class="dba-meta note">{{ 'ireq.truncated' | translate }}</p>
    }
  `,
  styleUrl: '../../../shared/ui/detail-item.scss',
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      flex-shrink: 0;
      gap: 8px;
    }

    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .head__title,
    .note {
      margin: 0;
    }
  `,
})
export class RequestContentComponent {
  readonly titleKey = input.required<string>();
  readonly text = input.required<string>();
  readonly emptyKey = input.required<string>();
  readonly truncated = input(false);

  protected readonly copied = signal(false);
  protected readonly pretty = computed(() => prettyText(this.text()));

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.pretty());
      this.copied.set(true);
    } catch {
      this.copied.set(false);
    }
  }
}
