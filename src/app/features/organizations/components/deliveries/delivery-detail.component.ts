import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, inject, input, output, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { PluralKeyPipe } from '../../../../shared/i18n/plural-key.pipe';
import { safeDate } from '../../../../shared/i18n/safe-date';
import { ButtonComponent } from '../../../../shared/ui/button.component';
import { IconComponent } from '../../../../shared/ui/icon.component';
import { ModalShellComponent } from '../../../../shared/ui/modal-shell.component';
import type { OrgDelivery } from '../../data/deliveries.models';

@Component({
  selector: 'dba-delivery-detail',
  imports: [TranslatePipe, PluralKeyPipe, ButtonComponent, IconComponent, ModalShellComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let row = delivery();
    <db-modal-shell
      icon="mail"
      [title]="row.subject"
      [subtitle]="row.recipients.join(', ')"
      confirmLabel="common.close"
      [cancelable]="false"
      [maxWidth]="620"
      (confirmed)="closed.emit()"
      (dismissed)="closed.emit()"
    >
      <dl class="info">
        <dt>{{ 'deliv.detail.to' | translate }}</dt>
        <dd>{{ row.recipients.join(', ') }}</dd>
        <dt>{{ 'deliv.detail.asked' | translate }}</dt>
        <dd>{{ when(row.createdAt) }} · {{ row.createdByName || '—' }}</dd>
        @if (row.sentAt) {
          <dt>{{ 'deliv.detail.sent' | translate }}</dt>
          <dd>{{ when(row.sentAt) }}</dd>
        }
        @if (row.revokedAt) {
          <dt>{{ 'deliv.detail.revoked' | translate }}</dt>
          <dd>{{ when(row.revokedAt) }} · {{ row.revokedByName || '—' }}</dd>
        }
        @if (row.error) {
          <dt>{{ 'deliv.detail.reason' | translate }}</dt>
          <dd>{{ 'deliv.error.' + row.error | translate }}</dd>
        }
      </dl>

      <section class="block">
        <h3 class="block__title">{{ 'deliv.detail.message' | translate }}</h3>
        <p class="block__text">{{ row.message }}</p>
      </section>

      @if (row.package?.url; as url) {
        <section class="block">
          <h3 class="block__title">{{ 'deliv.detail.link' | translate }}</h3>
          <code class="block__link">{{ url }}</code>
          <div>
            <button dba-button variant="secondary" (click)="copy(url)">
              <db-icon [name]="copied() ? 'check' : 'copy'" [size]="15" />
              {{ (copied() ? 'deliv.detail.copied' : 'deliv.detail.copy') | translate }}
            </button>
          </div>
        </section>
      }

      @if (omitted().length) {
        <section class="block">
          <h3 class="block__title">
            {{ 'deliv.detail.omitted' | pluralKey: omitted().length | translate: { n: omitted().length } }}
          </h3>
          <ul class="block__list">
            @for (doc of omitted(); track doc.id) {
              <li>{{ doc.name || doc.code || doc.id }} — {{ 'deliv.omitted.' + doc.reason | translate }}</li>
            }
          </ul>
        </section>
      }

      @if (incomplete().length) {
        <section class="block">
          <h3 class="block__title">
            {{ 'deliv.detail.incomplete' | pluralKey: incomplete().length | translate: { n: incomplete().length } }}
          </h3>
          <ul class="block__list">
            @for (doc of incomplete(); track doc.id) {
              <li>
                {{ doc.name || doc.code || doc.id }} —
                {{ 'deliv.detail.missing' | pluralKey: doc.missing.length | translate: { files: doc.missing.join(', ') } }}
              </li>
            }
          </ul>
        </section>
      }
    </db-modal-shell>
  `,
  styles: `
    .info {
      display: grid;
      grid-template-columns: 110px minmax(0, 1fr);
      gap: 8px 16px;
      margin: 0;
      font-size: var(--dba-text-cell);
    }

    .info dt {
      color: var(--dba-text-muted);
    }

    .info dd {
      margin: 0;
      color: var(--dba-ink);
      overflow-wrap: anywhere;
    }

    .block {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .block__title {
      margin: 0;
      font-size: var(--dba-text-cell);
      font-weight: 600;
      color: var(--dba-ink);
    }

    .block__text {
      margin: 0;
      white-space: pre-line;
      overflow-wrap: anywhere;
      font-size: var(--dba-text-cell);
      line-height: 1.55;
      color: var(--dba-text);
    }

    .block__link {
      padding: 10px 12px;
      border: 1px solid var(--dba-border-control);
      border-radius: var(--dba-radius-control);
      background: var(--dba-surface-muted);
      font-family: var(--dba-font-mono);
      font-size: var(--dba-text-small);
      color: var(--dba-ink);
      overflow-wrap: anywhere;
      user-select: all;
    }

    .block__list {
      display: flex;
      flex-direction: column;
      gap: 6px;
      max-height: 180px;
      margin: 0;
      padding: 0;
      overflow: auto;
      list-style: none;
      font-size: var(--dba-text-cell);
      color: var(--dba-text);
    }
  `,
})
export class DeliveryDetailComponent {
  readonly delivery = input.required<OrgDelivery>();
  readonly closed = output<void>();

  private readonly locale = inject(LOCALE_ID);
  protected readonly copied = signal(false);
  protected readonly omitted = computed(() => this.finished()?.omitted ?? []);
  protected readonly incomplete = computed(() => this.finished()?.incomplete ?? []);

  private readonly finished = computed(() => {
    const item = this.delivery().package;
    return item?.state === 'done' ? item : null;
  });

  protected when(value: string): string {
    return safeDate(value, 'd/MM/y, HH:mm', this.locale);
  }

  protected async copy(url: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      this.copied.set(true);
    } catch {
      this.copied.set(false);
    }
  }
}
