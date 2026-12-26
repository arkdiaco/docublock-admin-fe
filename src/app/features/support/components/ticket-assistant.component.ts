import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  input,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { safeDate } from '../../../shared/i18n/safe-date';
import { OrgStateComponent } from '../../../shared/ui/org-state.component';
import {
  ACTION_STATUS_FAMILY,
  ASSISTANT_STAGE_FAMILY,
  reasonKeyOf,
  topicKeyOf,
} from '../data/assistant-review';
import type { AssistantReview } from '../data/support.models';

@Component({
  selector: 'dba-ticket-assistant',
  imports: [TranslatePipe, OrgStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ta">
      <section class="ta__card">
        <div class="ta__head">
          <h2 class="dba-panel">{{ 'support.assistant.summary' | translate }}</h2>
          <dba-org-state
            [state]="stageFamily()"
            [labelKey]="'support.assistant.stage.' + review().stage"
          />
        </div>
        <dl class="ta__dl">
          @if (topicKey(); as key) {
            <dt>{{ 'support.assistant.f.topic' | translate }}</dt>
            <dd>{{ key | translate }}</dd>
          }
          @if (review().level; as level) {
            <dt>{{ 'support.assistant.f.level' | translate }}</dt>
            <dd>{{ 'support.assistant.level.' + level | translate }}</dd>
          }
          <dt>{{ 'support.assistant.f.replies' | translate }}</dt>
          <dd>{{ review().replies }}</dd>
          @if (review().closure; as closure) {
            <dt>{{ 'support.assistant.f.closure' | translate }}</dt>
            <dd>{{ 'support.assistant.closure.' + closure | translate }}</dd>
          }
          @if (review().firstRespondedAt; as at) {
            <dt>{{ 'support.assistant.f.first' | translate }}</dt>
            <dd class="dba-mono">{{ stamp(at) }}</dd>
          }
        </dl>
      </section>

      @if (review().escalation; as escalation) {
        <section class="ta__card">
          <h2 class="dba-panel">{{ 'support.assistant.escalation' | translate }}</h2>
          <dl class="ta__dl">
            @if (reasonKey(); as key) {
              <dt>{{ 'support.assistant.f.reason' | translate }}</dt>
              <dd>{{ key | translate }}</dd>
            }
            <dt>{{ 'support.assistant.f.case' | translate }}</dt>
            <dd>{{ escalation.summary || '—' }}</dd>
            <dt>{{ 'support.assistant.f.escalatedAt' | translate }}</dt>
            <dd class="dba-mono">{{ stamp(escalation.at) }}</dd>
          </dl>
        </section>
      }

      @if (review().actions?.length) {
        <section class="ta__card">
          <h2 class="dba-panel">{{ 'support.assistant.actions' | translate }}</h2>
          @for (action of review().actions; track $index) {
            <div class="ta__action">
              <div class="ta__head">
                <span class="ta__title">{{ action.title }}</span>
                <dba-org-state
                  [state]="actionFamily[action.status]"
                  [labelKey]="'support.assistant.actionStatus.' + action.status"
                />
              </div>
              <ul class="ta__reads">
                @for (line of action.trail; track line) {
                  <li>{{ line }}</li>
                }
                @if (action.outcome; as outcome) {
                  <li>{{ 'support.assistant.f.outcome' | translate }}: {{ outcome }}</li>
                }
              </ul>
              <span class="dba-meta dba-mono">{{ stamp(action.decidedAt ?? action.at) }}</span>
            </div>
          }
        </section>
      }

      <section class="ta__card">
        <h2 class="dba-panel">{{ 'support.assistant.reads' | translate }}</h2>
        @if (review().reads.length) {
          <ul class="ta__reads">
            @for (read of review().reads; track read) {
              <li>{{ read }}</li>
            }
          </ul>
        } @else {
          <p class="dba-meta ta__empty">{{ 'support.assistant.readsEmpty' | translate }}</p>
        }
      </section>
    </div>
  `,
  styles: `
    .ta {
      display: flex;
      flex-direction: column;
      gap: var(--dba-grid-gap);
    }

    .ta__card {
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 18px 20px;
      border: 1px solid var(--dba-border-card);
      border-radius: var(--dba-radius-panel);
      background: var(--dba-surface);
    }

    .ta__card h2 {
      margin: 0;
    }

    .ta__head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }

    .ta__dl {
      display: grid;
      grid-template-columns: 160px minmax(0, 1fr);
      gap: 10px 16px;
      margin: 0;
    }

    .ta__dl dt {
      font-size: var(--dba-text-label);
      color: var(--dba-text-muted);
    }

    .ta__dl dd {
      margin: 0;
      font-size: var(--dba-text-cell);
      color: var(--dba-ink);
      overflow-wrap: anywhere;
    }

    .ta__reads {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin: 0;
      padding: 0 0 0 18px;
      font-size: var(--dba-text-cell);
      color: var(--dba-ink);
      overflow-wrap: anywhere;
    }

    .ta__action {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .ta__title {
      font-size: var(--dba-text-cell);
      font-weight: 600;
      color: var(--dba-ink);
      overflow-wrap: anywhere;
    }

    .ta__empty {
      margin: 0;
    }

    @media (max-width: 520px) {
      .ta__dl {
        grid-template-columns: 1fr;
        gap: 2px;
      }

      .ta__dl dd {
        margin-bottom: 8px;
      }
    }
  `,
})
export class TicketAssistantComponent {
  private readonly locale = inject(LOCALE_ID);

  readonly review = input.required<AssistantReview>();

  protected readonly actionFamily = ACTION_STATUS_FAMILY;
  protected readonly stageFamily = computed(() => ASSISTANT_STAGE_FAMILY[this.review().stage]);
  protected readonly topicKey = computed(() => topicKeyOf(this.review().topic));
  protected readonly reasonKey = computed(() => reasonKeyOf(this.review().escalation?.reason));

  protected stamp(value: string): string {
    return safeDate(value, 'd/MM/y HH:mm', this.locale);
  }
}
