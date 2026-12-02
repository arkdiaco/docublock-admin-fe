import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth.store';
import { sectionPath } from '../../../core/layout/console-nav';
import { DensityService } from '../../../core/preferences/density.service';
import { DialogService } from '../../../core/ui/dialog.service';
import { NotificationService } from '../../../core/ui/notification.service';
import { PendingAction } from '../../../shared/domain/pending-action';
import { errorCodeOf } from '../../../shared/http/error-code';
import { LatestRequest } from '../../../shared/http/latest-request';
import { safeDate } from '../../../shared/i18n/safe-date';
import { ButtonComponent } from '../../../shared/ui/button.component';
import { DataTableComponent, type DataColumn } from '../../../shared/ui/data-table.component';
import type { DialogReason } from '../../../shared/ui/dialog.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { IconComponent } from '../../../shared/ui/icon.component';
import { OrgStateComponent } from '../../../shared/ui/org-state.component';
import { SectionLoaderComponent } from '../../../shared/ui/section-loader.component';
import { DocumentsApi } from '../data/documents.api';
import { DOCUMENT_ERRORS } from '../data/document-errors';
import { REASON_MIN } from '../data/reason';
import {
  applicableRefsOf,
  applyManyMessageOf,
  applyMessageOf,
  type ApplyMessage,
  type StuckSignatureRow,
} from '../data/stuck-signatures';

const LIMIT = 20;
const ALL = 'all';

const COLUMNS: readonly DataColumn[] = [
  { key: 'signer', labelKey: 'docs.stuck.col.signer', width: 'minmax(0, 1.1fr)' },
  { key: 'doc', labelKey: 'docs.col.doc', width: 'minmax(0, 1.3fr)' },
  { key: 'org', labelKey: 'docs.col.org', width: 'minmax(0, 1fr)' },
  { key: 'approved', labelKey: 'docs.stuck.col.approved', width: '120px' },
  { key: 'reason', labelKey: 'docs.stuck.col.reason', width: 'minmax(0, 1.4fr)' },
  { key: 'state', labelKey: 'docs.col.status', width: '150px' },
  { key: 'action', width: '140px', align: 'end' },
];

const REASON: DialogReason = {
  labelKey: 'docs.act.reasonLabel',
  placeholder: 'docs.act.reasonPlaceholder',
  limit: 500,
  quick: [],
  required: true,
  min: REASON_MIN,
};

interface RowView extends StuckSignatureRow {
  key: string;
  approvedText: string;
  reasonText: string;
  attemptsText: string;
}

@Component({
  selector: 'dba-stuck-signatures',
  imports: [
    TranslatePipe,
    RouterLink,
    ButtonComponent,
    IconComponent,
    DataTableComponent,
    OrgStateComponent,
    EmptyStateComponent,
    SectionLoaderComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ss">
      <div class="ss__bar">
        <p class="dba-body ss__lead">{{ 'docs.viewLead.firmas' | translate }}</p>
        @if (canManage() && applicable().length > 0) {
          <button
            dba-button
            variant="primary"
            [busy]="pending.key() === allKey"
            [disabled]="pending.key() !== null"
            (click)="applyPage()"
          >
            <db-icon name="sign" [size]="15" />
            {{ 'docs.stuck.applyPage' | translate: { count: applicable().length } }}
          </button>
        }
      </div>

      @if (loading()) {
        <db-section-loader [label]="'docs.loading' | translate" />
      } @else if (error()) {
        <div class="ss__panel">
          <dba-empty-state titleKey="docs.errorTitle" leadKey="docs.errorLead" />
          <button dba-button variant="secondary" (click)="reload()">
            {{ 'common.retry' | translate }}
          </button>
        </div>
      } @else if (rows().length === 0) {
        <div class="ss__panel">
          <dba-empty-state titleKey="docs.emptyTitle" leadKey="docs.emptyIssue.firmas" />
        </div>
      } @else {
        <dba-data-table
          [columns]="columns"
          [label]="'docs.view.firmas' | translate"
          [dense]="density.compact()"
          minWidth="1100px"
          [total]="total()"
          [from]="from()"
          [to]="to()"
          [page]="page()"
          [pageCount]="pageCount()"
          (pageChange)="goPage($event)"
        >
          @for (row of rows(); track row.key) {
            <div class="dba-tr">
              <span class="dba-td cell">
                <span class="cell__label">{{ row.signerName || '—' }}</span>
                <span class="cell__meta">{{ row.identification || '—' }}</span>
              </span>
              <span class="dba-td cell">
                <a class="cell__link" [routerLink]="[docsPath, row.documentId]">{{
                  row.documentName
                }}</a>
                <span class="cell__meta">{{ row.documentCode || '—' }}</span>
              </span>
              <span class="dba-td cell">
                <span class="cell__text">{{ row.organizationName || '—' }}</span>
              </span>
              <span class="dba-td dba-td--mono">{{ row.approvedText }}</span>
              <span class="dba-td cell">
                <span
                  class="cell__wrap"
                  [class.cell__wrap--one]="!!row.attemptsText"
                  [attr.title]="row.reasonText"
                  >{{ row.reasonText }}</span
                >
                @if (row.attemptsText) {
                  <span class="cell__meta">{{ row.attemptsText }}</span>
                }
              </span>
              <span class="dba-td">
                <dba-org-state
                  [state]="row.canApply ? 'warning' : 'suspended'"
                  [labelKey]="row.canApply ? 'docs.stuck.ready' : 'docs.stuck.outOfSigning'"
                  variant="inline"
                />
              </span>
              <span class="dba-td dba-td--end">
                @if (canManage() && row.canApply) {
                  <button
                    dba-button
                    variant="secondary"
                    [busy]="pending.key() === row.key"
                    [disabled]="pending.key() !== null"
                    (click)="apply(row)"
                  >
                    {{ 'docs.stuck.apply' | translate }}
                  </button>
                }
              </span>
            </div>
          }
        </dba-data-table>
      }
    </div>
  `,
  styles: `
    .ss {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .ss__bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }

    .ss__lead {
      margin: 0;
      color: var(--dba-text-soft);
    }

    .ss__panel {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      padding: 20px;
      border: 1px solid var(--dba-border-card);
      border-radius: var(--dba-radius-panel);
      background: var(--dba-surface);
    }

    .cell {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .cell__label,
    .cell__text,
    .cell__link {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: var(--dba-text-cell);
    }

    .cell__label {
      font-weight: 500;
      color: var(--dba-ink);
    }

    .cell__link {
      font-weight: 600;
      color: var(--dba-violet-700);
      text-decoration: none;
    }

    .cell__link:hover {
      text-decoration: underline;
    }

    .cell__wrap {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      line-clamp: 2;
      overflow: hidden;
      font-size: var(--dba-text-cell);
      color: var(--dba-ink);
      overflow-wrap: anywhere;
    }

    .cell__wrap--one {
      -webkit-line-clamp: 1;
      line-clamp: 1;
    }

    .cell__meta {
      font-family: var(--dba-font-mono);
      font-size: var(--dba-text-meta);
      color: var(--dba-text-muted);
    }
  `,
})
export class StuckSignaturesComponent {
  private readonly api = inject(DocumentsApi);
  private readonly auth = inject(AuthStore);
  private readonly dialogs = inject(DialogService);
  private readonly notify = inject(NotificationService);
  private readonly translate = inject(TranslateService);
  private readonly locale = inject(LOCALE_ID);
  private readonly latest = new LatestRequest();

  readonly counted = output<number>();

  protected readonly density = inject(DensityService);
  protected readonly columns = COLUMNS;
  protected readonly docsPath = sectionPath('documents');
  protected readonly pending = new PendingAction();
  protected readonly allKey = ALL;
  protected readonly canManage = computed(() => this.auth.canManage('operations'));

  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly page = signal(1);
  protected readonly total = signal(0);
  private readonly items = signal<StuckSignatureRow[]>([]);

  protected readonly rows = computed<RowView[]>(() => this.items().map((row) => this.toView(row)));
  protected readonly applicable = computed(() => applicableRefsOf(this.items()));
  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / LIMIT)));
  protected readonly from = computed(() =>
    this.total() === 0 ? 0 : (this.page() - 1) * LIMIT + 1,
  );
  protected readonly to = computed(() =>
    this.total() === 0 ? 0 : (this.page() - 1) * LIMIT + this.items().length,
  );

  constructor() {
    void this.reload();
  }

  protected goPage(page: number): void {
    this.page.set(page);
    void this.reload();
  }

  protected async reload(): Promise<void> {
    const current = this.latest.start();
    this.loading.set(true);
    this.error.set(false);
    try {
      const page = await firstValueFrom(
        this.api.stuckSignatures({ page: this.page(), limit: LIMIT }),
      );
      if (!current()) return;
      this.items.set(page.items);
      this.total.set(page.total);
      this.counted.emit(page.total);
    } catch {
      if (current()) this.error.set(true);
    } finally {
      if (current()) this.loading.set(false);
    }
  }

  protected async apply(row: RowView): Promise<void> {
    const reason = await this.askReason('docs.stuck.one', { name: row.signerName || '—' });
    if (!reason) return;
    await this.pending.run(row.key, async () => {
      try {
        const outcome = await firstValueFrom(
          this.api.applySignature(row.documentId, row.identityId, reason),
        );
        this.show(applyMessageOf(outcome, row.signerName || '—'));
      } catch (error) {
        this.fail(error);
      }
      await this.reload();
    });
  }

  protected async applyPage(): Promise<void> {
    const refs = this.applicable();
    if (refs.length === 0) return;
    const reason = await this.askReason('docs.stuck.many', { count: refs.length });
    if (!reason) return;
    await this.pending.run(ALL, async () => {
      try {
        const outcome = await firstValueFrom(this.api.applyStuckSignatures(refs, reason));
        this.show(applyManyMessageOf(outcome));
      } catch (error) {
        this.fail(error);
      }
      await this.reload();
    });
  }

  private async askReason(
    base: string,
    params: Record<string, string | number>,
  ): Promise<string | null> {
    const answer = await this.dialogs.open({
      intent: 'primary',
      icon: 'sign',
      title: `${base}.title`,
      message: `${base}.message`,
      params,
      confirmLabel: `${base}.confirm`,
      reason: REASON,
    });
    return answer.answer === 'confirm' && answer.reason ? answer.reason.trim() : null;
  }

  private show(message: ApplyMessage): void {
    const text = this.label(message.key, message.params);
    if (message.tone === 'success') this.notify.success(text);
    else this.notify.error(text);
  }

  private fail(error: unknown): void {
    const code = errorCodeOf(error);
    const known = code !== null && DOCUMENT_ERRORS.includes(code);
    this.notify.error(this.label(known ? `docs.error.${code}` : 'docs.error.generic'));
  }

  private toView(row: StuckSignatureRow): RowView {
    return {
      ...row,
      key: `${row.documentId}:${row.identityId}`,
      approvedText: row.approvedAt ? safeDate(row.approvedAt, 'd/MM/y HH:mm', this.locale) : '—',
      reasonText: row.stuck?.reason || this.label('docs.stuck.noReason'),
      attemptsText: row.stuck
        ? this.label('docs.stuck.attempts', { count: row.stuck.attempts, code: row.stuck.code })
        : '',
    };
  }

  private label(key: string, params?: Record<string, string | number>): string {
    return this.translate.instant(key, params) as string;
  }
}
