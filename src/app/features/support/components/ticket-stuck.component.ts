import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { sectionPath } from '../../../core/layout/console-nav';
import { safeDate } from '../../../shared/i18n/safe-date';
import { AuditEventComponent } from '../../../shared/ui/audit-event.component';
import { ButtonComponent } from '../../../shared/ui/button.component';
import { IconComponent } from '../../../shared/ui/icon.component';
import type { StuckTicket } from '../data/stuck-ticket';
import type { TicketSummary } from '../data/support.models';

interface AttemptView {
  key: string;
  reason: string;
  detail: string;
  meta: string;
}

@Component({
  selector: 'dba-ticket-stuck',
  imports: [TranslatePipe, RouterLink, AuditEventComponent, ButtonComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ts">
      <section class="ts__card">
        <div class="ts__head">
          <h2 class="dba-panel">{{ 'support.stuck.summary' | translate }}</h2>
          @if (canApply()) {
            <button dba-button variant="primary" [busy]="applying()" (click)="apply.emit()">
              <db-icon name="sign" [size]="15" />
              {{ 'support.stuck.apply' | translate }}
            </button>
          }
        </div>
        <p class="dba-body ts__lead">{{ 'support.stuck.lead' | translate }}</p>
        <dl class="ts__dl">
          <dt>{{ 'support.failure.signer' | translate }}</dt>
          <dd>{{ ticket().requesterName || '—' }}</dd>
          <dt>{{ 'support.failure.email' | translate }}</dt>
          <dd class="dba-mono">{{ stuck().signerEmail || '—' }}</dd>
          <dt>{{ 'support.failure.document' | translate }}</dt>
          <dd>
            @if (ticket().documentId; as documentId) {
              <a class="ts__link" [routerLink]="[docsPath, documentId]">{{
                stuck().documentName || documentId
              }}</a>
            } @else {
              {{ stuck().documentName || '—' }}
            }
          </dd>
          @if (attempts()[0]; as last) {
            <dt>{{ 'support.stuck.lastReason' | translate }}</dt>
            <dd>{{ last.reason }}</dd>
          }
        </dl>
      </section>

      <section class="ts__card">
        <h2 class="dba-panel">{{ 'support.stuck.attempts' | translate }}</h2>
        @if (attempts().length === 0) {
          <p class="dba-meta ts__empty">{{ 'support.stuck.attemptsEmpty' | translate }}</p>
        } @else {
          @for (item of attempts(); track item.key; let last = $last) {
            <dba-audit-event kind="system" [actor]="item.reason" [meta]="item.meta" [last]="last">
              <span>{{ item.detail }}</span>
            </dba-audit-event>
          }
        }
      </section>
    </div>
  `,
  styles: `
    .ts {
      display: flex;
      flex-direction: column;
      gap: var(--dba-grid-gap);
    }

    .ts__card {
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 18px 20px;
      border: 1px solid var(--dba-border-card);
      border-radius: var(--dba-radius-panel);
      background: var(--dba-surface);
    }

    .ts__card h2 {
      margin: 0;
    }

    .ts__head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }

    .ts__lead {
      margin: 0;
      color: var(--dba-text-soft);
    }

    .ts__dl {
      display: grid;
      grid-template-columns: 160px minmax(0, 1fr);
      gap: 10px 16px;
      margin: 0;
    }

    .ts__dl dt {
      font-size: var(--dba-text-label);
      color: var(--dba-text-muted);
    }

    .ts__dl dd {
      margin: 0;
      font-size: var(--dba-text-cell);
      color: var(--dba-ink);
      overflow-wrap: anywhere;
    }

    .ts__link {
      font-weight: 600;
      color: var(--dba-violet-700);
      text-decoration: none;
    }

    .ts__link:hover {
      text-decoration: underline;
    }

    .ts__empty {
      margin: 0;
    }

    @media (max-width: 520px) {
      .ts__dl {
        grid-template-columns: 1fr;
        gap: 2px;
      }

      .ts__dl dd {
        margin-bottom: 8px;
      }
    }
  `,
})
export class TicketStuckComponent {
  private readonly locale = inject(LOCALE_ID);
  private readonly translate = inject(TranslateService);

  readonly ticket = input.required<TicketSummary>();
  readonly stuck = input.required<StuckTicket>();
  readonly canApply = input(false);
  readonly applying = input(false);
  readonly apply = output();

  protected readonly docsPath = sectionPath('documents');

  protected readonly attempts = computed<AttemptView[]>(() =>
    this.stuck().attempts.map((item, index) => ({
      key: `${index}:${item.at}`,
      reason: item.reason || this.label('support.stuck.noReason'),
      detail: [
        this.label('support.stuck.attempt', { count: item.attempts }),
        item.detail ?? '',
        this.label('support.failure.code', { code: item.code }),
      ]
        .filter(Boolean)
        .join(' · '),
      meta: safeDate(item.at, 'd/MM/y HH:mm', this.locale),
    })),
  );

  private label(key: string, params?: Record<string, unknown>): string {
    return this.translate.instant(key, params) as string;
  }
}
