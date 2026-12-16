import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthStore } from '../../../core/auth/auth.store';
import { canSeeSection, sectionPath } from '../../../core/layout/console-nav';
import { safeDate } from '../../../shared/i18n/safe-date';
import { ModalShellComponent } from '../../../shared/ui/modal-shell.component';
import { OrgStateComponent } from '../../../shared/ui/org-state.component';
import { SectionLoaderComponent } from '../../../shared/ui/section-loader.component';
import { fileProblemOf, kindLabelOf, outcomeStateOf, sizeOf } from '../data/request-view';
import type { RequestDetail, RequestRow } from '../data/requests.models';
import { RequestContentComponent } from './request-content.component';

export type RequestDetailProblem = 'gone' | 'failed' | null;

@Component({
  selector: 'dba-request-detail',
  imports: [
    RouterLink,
    TranslatePipe,
    ModalShellComponent,
    OrgStateComponent,
    RequestContentComponent,
    SectionLoaderComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <db-modal-shell
      icon="documents"
      [title]="row().documentName || ('ireq.noName' | translate)"
      [subtitle]="row().organizationName || ('ireq.unknownOrg' | translate)"
      [maxWidth]="760"
      confirmLabel="common.close"
      [cancelable]="false"
      (confirmed)="dismissed.emit()"
      (dismissed)="dismissed.emit()"
    >
      @if (detail(); as request) {
        <dl class="item">
          <dt>{{ 'ireq.col.outcome' | translate }}</dt>
          <dd>
            <dba-org-state
              [state]="stateOf(request.outcome)"
              [labelKey]="'ireq.outcome.' + request.outcome"
              variant="inline"
            />
          </dd>
          <dt>{{ 'ireq.field.status' | translate }}</dt>
          <dd class="dba-mono">{{ request.status ?? ('ireq.noStatus' | translate) }}</dd>
          <dt>{{ 'ireq.col.organization' | translate }}</dt>
          <dd>
            @if (request.organizationId && request.organizationName && canOpenOrganizations()) {
              <a class="item__link" [routerLink]="[orgsPath, request.organizationId]">{{ request.organizationName }}</a>
            } @else {
              {{ request.organizationName || ('ireq.unknownOrg' | translate) }}
            }
            @if (request.organizationId && !request.organizationVerified) {
              <span class="dba-meta">· {{ (request.status === 401 ? 'ireq.unverifiedNote' : 'ireq.uncheckedNote') | translate }}</span>
            }
          </dd>
          <dt>{{ 'ireq.field.credential' | translate }}</dt>
          <dd>{{ 'ireq.credential.' + request.credential | translate }}</dd>
          <dt>{{ 'ireq.field.operation' | translate }}</dt>
          <dd>{{ 'ireq.operation.' + request.operation | translate }}</dd>
          <dt>{{ 'ireq.field.path' | translate }}</dt>
          <dd class="dba-mono">{{ request.path }}</dd>
          <dt>{{ 'ireq.col.received' | translate }}</dt>
          <dd class="dba-mono">{{ when(request.receivedAt) }}</dd>
          <dt>{{ 'ireq.col.duration' | translate }}</dt>
          <dd class="dba-mono">{{ request.durationMs }} ms</dd>
          <dt>{{ 'ireq.field.size' | translate }}</dt>
          <dd class="dba-mono">{{ size(request.bytes) }}</dd>
          <dt>{{ 'ireq.field.origin' | translate }}</dt>
          <dd class="dba-mono">{{ request.ip || '—' }}</dd>
          <dt>{{ 'ireq.field.userAgent' | translate }}</dt>
          <dd class="dba-mono">{{ request.userAgent || '—' }}</dd>
          <dt>{{ 'ireq.field.requestId' | translate }}</dt>
          <dd class="dba-mono">{{ request.requestId || '—' }}</dd>
          <dt>{{ 'ireq.field.documents' | translate }}</dt>
          <dd class="stack">
            @for (document of request.documents; track document.id) {
              <a class="item__link" [routerLink]="[documentsPath, document.id]">{{
                [document.code, document.name || document.id].filter(present).join(' · ')
              }}</a>
            } @empty {
              {{ 'ireq.noDocuments' | translate }}
            }
          </dd>
          @if (request.files.length > 0) {
            <dt>{{ 'ireq.field.files' | translate }}</dt>
            <dd class="stack">
              @for (file of request.files; track file.path) {
                <span>
                  {{ file.filename || file.path }}
                  <span class="dba-meta">· {{ kindOf(file.detected) | translate }} · {{ size(file.bytes) }}</span>
                  @if (problemOf(file); as problem) {
                    <span class="stack__problem">{{ problem | translate }}</span>
                  }
                </span>
              }
            </dd>
          }
        </dl>

        <dba-request-content
          titleKey="ireq.received"
          [text]="request.body"
          [truncated]="request.bodyTruncated"
          [emptyKey]="request.bodyFormat === 'unread' ? 'ireq.unread' : 'ireq.emptyBody'"
        />
        <dba-request-content
          titleKey="ireq.answered"
          [text]="request.response"
          [truncated]="request.responseTruncated"
          emptyKey="ireq.emptyResponse"
        />
      } @else if (problem(); as reason) {
        <p class="dba-meta">{{ 'ireq.detailProblem.' + reason | translate }}</p>
      } @else {
        <db-section-loader [label]="'ireq.loadingDetail' | translate" />
      }
    </db-modal-shell>
  `,
  styleUrl: '../../../shared/ui/detail-item.scss',
  styles: `
    .stack {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .stack__problem {
      display: block;
      color: var(--dba-state-warning-fg);
    }
  `,
})
export class RequestDetailComponent {
  readonly row = input.required<RequestRow>();
  readonly detail = input<RequestDetail | null>(null);
  readonly problem = input<RequestDetailProblem>(null);
  readonly dismissed = output<void>();

  private readonly auth = inject(AuthStore);
  private readonly locale = inject(LOCALE_ID);

  protected readonly orgsPath = sectionPath('organizations');
  protected readonly documentsPath = sectionPath('documents');
  protected readonly canOpenOrganizations = computed(() =>
    canSeeSection(this.auth.platformPermissions(), 'organizations'),
  );
  protected readonly stateOf = outcomeStateOf;
  protected readonly kindOf = kindLabelOf;
  protected readonly problemOf = fileProblemOf;
  protected readonly present = Boolean;

  protected when(value: string): string {
    return safeDate(value, 'd/MM/y, HH:mm:ss', this.locale);
  }

  protected size(bytes: number): string {
    return sizeOf(bytes, this.locale);
  }
}
