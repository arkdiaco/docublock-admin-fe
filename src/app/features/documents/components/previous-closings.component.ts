import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { safeDate } from '../../../shared/i18n/safe-date';
import { ButtonComponent } from '../../../shared/ui/button.component';
import { IconComponent } from '../../../shared/ui/icon.component';
import { closingViewsOf } from '../data/document-return';
import type { ClosingFile, ClosingFileRef, PreviousClosing } from '../data/documents.models';

@Component({
  selector: 'dba-previous-closings',
  imports: [TranslatePipe, ButtonComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (views().length > 0) {
      <section class="pc">
        <header class="pc__head">
          <h2 class="dba-panel">
            {{ 'docs.closings.title' | translate: { total: views().length } }}
          </h2>
          <p class="dba-body pc__lead">{{ 'docs.closings.lead' | translate }}</p>
        </header>
        <ul class="pc__list">
          @for (view of views(); track view.index) {
            <li class="pc__item">
              <div class="pc__copy">
                <p class="pc__title">
                  @if (view.version !== null) {
                    <code class="dba-mono">v{{ view.version }}</code>
                  }
                  <span>{{
                    'docs.closings.returned' | translate: { date: stamp(view.returnedAt) }
                  }}</span>
                </p>
                <p class="pc__reason">{{ view.reason }}</p>
                <p class="pc__meta">
                  @if (view.filing) {
                    <span>{{ 'docs.closings.filing' | translate: { number: view.filing } }}</span>
                  }
                  @if (view.hash) {
                    <span class="dba-mono" [attr.title]="view.checksum">{{ view.hash }}</span>
                  }
                  @if (view.chainUrl) {
                    <a class="pc__link" [href]="view.chainUrl" target="_blank" rel="noopener">
                      {{ 'docs.closings.chain' | translate }}
                      <db-icon name="externalLink" [size]="13" />
                    </a>
                  }
                </p>
              </div>
              <div class="pc__tools">
                <button
                  dba-button
                  variant="secondary"
                  [busy]="busyWith(view.index, 'document')"
                  (click)="opened.emit({ index: view.index, file: 'document' })"
                >
                  <db-icon name="eye" [size]="15" />
                  {{ 'docs.version.view' | translate }}
                </button>
                @if (view.hasCertificate) {
                  <button
                    dba-button
                    variant="secondary"
                    [busy]="busyWith(view.index, 'certificate')"
                    (click)="opened.emit({ index: view.index, file: 'certificate' })"
                  >
                    <db-icon name="docCheck" [size]="15" />
                    {{ 'docs.sum.certView' | translate }}
                  </button>
                }
              </div>
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: `
    .pc {
      display: flex;
      flex-direction: column;
      gap: 14px;
      margin-top: 16px;
      padding: 16px 18px;
      border: 1px solid var(--dba-border-card);
      border-radius: var(--dba-radius-panel);
      background: var(--dba-surface);
    }

    .pc__head h2,
    .pc__head p,
    .pc__copy p {
      margin: 0;
    }

    .pc__lead {
      margin-top: 4px;
      color: var(--dba-text-soft);
    }

    .pc__list {
      display: flex;
      flex-direction: column;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .pc__item {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      padding: 14px 0;
      border-top: 1px solid var(--dba-border-row);
    }

    .pc__item:last-child {
      padding-bottom: 0;
    }

    .pc__copy {
      display: flex;
      flex: 1 1 320px;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }

    .pc__title {
      display: flex;
      align-items: baseline;
      flex-wrap: wrap;
      gap: 8px;
      font-size: var(--dba-text-cell);
      font-weight: 600;
      color: var(--dba-ink);
    }

    .pc__reason {
      font-size: var(--dba-text-cell);
      color: var(--dba-text);
      white-space: pre-line;
      overflow-wrap: anywhere;
    }

    .pc__meta {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 4px 14px;
      font-size: var(--dba-text-label);
      color: var(--dba-text-soft);
    }

    .pc__link {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-weight: 600;
      color: var(--dba-violet-700);
      text-decoration: none;
    }

    .pc__link:hover {
      text-decoration: underline;
    }

    .pc__tools {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
  `,
})
export class PreviousClosingsComponent {
  private readonly locale = inject(LOCALE_ID);

  readonly closings = input<readonly PreviousClosing[]>();
  readonly busy = input<string | null>(null);
  readonly opened = output<ClosingFileRef>();

  protected readonly views = computed(() => closingViewsOf(this.closings()));

  protected busyWith(index: number, file: ClosingFile): boolean {
    return this.busy() === `closing:${index}:${file}`;
  }

  protected stamp(value: string): string {
    return safeDate(value, 'd/MM/y HH:mm', this.locale);
  }
}
