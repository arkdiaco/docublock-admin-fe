import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { firstValueFrom, type Observable } from 'rxjs';
import { AuthStore } from '../../../../core/auth/auth.store';
import { DialogService } from '../../../../core/ui/dialog.service';
import { NotificationService } from '../../../../core/ui/notification.service';
import { errorCodeOf } from '../../../../shared/http/error-code';
import { LatestRequest } from '../../../../shared/http/latest-request';
import { safeDate } from '../../../../shared/i18n/safe-date';
import { BarListComponent, type BarListItem } from '../../../../shared/ui/bar-list.component';
import { ButtonComponent } from '../../../../shared/ui/button.component';
import { DataTableComponent, type DataColumn } from '../../../../shared/ui/data-table.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state.component';
import { ProgressBarComponent } from '../../../../shared/ui/progress-bar.component';
import { SectionLoaderComponent } from '../../../../shared/ui/section-loader.component';
import { StatBandComponent, type StatCell } from '../../../../shared/ui/stat-band.component';
import { LegacyFilesApi } from '../../data/legacy-files.api';
import type { FileMigrationView, LegacyFilesScope, LegacyFilesSummary } from '../../data/legacy-files.models';
import {
  actionErrorKey,
  canResume,
  canRetryFailed,
  canRevert,
  doneOf,
  failureLabelKey,
  fileNameOfUrl,
  isRunningJob,
  kindLabelKey,
  scopedTextKey,
} from '../../data/legacy-files-view';

export const LEGACY_POLL_MS = 5000;

const FAILURE_COLUMNS: readonly DataColumn[] = [
  { key: 'file', labelKey: 'olf.col.file', width: 'minmax(0, 1.4fr)' },
  { key: 'reason', labelKey: 'olf.col.reason', width: 'minmax(0, 1fr)' },
  { key: 'records', labelKey: 'olf.col.records', width: '110px', align: 'end' },
];

@Component({
  selector: 'dba-org-legacy-files-tab',
  imports: [
    TranslatePipe,
    BarListComponent,
    ButtonComponent,
    DataTableComponent,
    EmptyStateComponent,
    ProgressBarComponent,
    SectionLoaderComponent,
    StatBandComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <db-section-loader [label]="'olf.loading' | translate" />
    } @else if (error()) {
      <div class="olf__panel">
        <dba-empty-state titleKey="olf.errorTitle" leadKey="olf.errorLead" />
        <button dba-button variant="secondary" (click)="reload()">
          {{ 'common.retry' | translate }}
        </button>
      </div>
    } @else if (inventory(); as files) {
      <div class="olf">
        <p class="dba-meta olf__lead">{{ scoped('olf.lead') | translate }}</p>

        <section class="olf__card">
          <header class="olf__head">
            <div class="olf__titles">
              <h2 class="dba-panel">{{ 'olf.inventory.title' | translate }}</h2>
              <p class="dba-meta olf__lead">{{ 'olf.inventory.lead' | translate }}</p>
            </div>
            @if (canManage() && files.files > 0 && !running()) {
              <button dba-button [busy]="working()" (click)="start()">
                {{ 'olf.action.start' | translate }}
              </button>
            }
          </header>
          @if (files.files === 0) {
            <dba-empty-state titleKey="olf.inventory.emptyTitle" [leadKey]="scoped('olf.inventory.emptyLead')" />
          } @else {
            <db-stat-band [label]="'olf.inventory.title' | translate" [cells]="inventoryCells()" />
            <h3 class="dba-eyebrow">{{ 'olf.inventory.byKind' | translate }}</h3>
            <dba-bar-list [label]="'olf.inventory.byKind' | translate" [items]="kindRows()" />
          }
        </section>

        @if (job(); as current) {
          <section class="olf__card">
            <header class="olf__head">
              <div class="olf__titles">
                <h2 class="dba-panel">
                  {{ (current.mode === 'revert' ? 'olf.job.titleRevert' : 'olf.job.titleCopy') | translate }}
                </h2>
                <p class="dba-meta olf__lead">{{ jobMeta() }}</p>
              </div>
              @if (canManage()) {
                <div class="olf__actions">
                  @if (running()) {
                    <button dba-button variant="secondary" [busy]="working()" (click)="cancel()">
                      {{ 'olf.action.cancel' | translate }}
                    </button>
                  }
                  @if (resumable()) {
                    <button dba-button variant="secondary" [busy]="working()" (click)="retry('olf.done.resumed')">
                      {{ 'olf.action.resume' | translate }}
                    </button>
                  } @else if (retryable()) {
                    <button dba-button variant="secondary" [busy]="working()" (click)="retry('olf.done.retried')">
                      {{ 'olf.action.retry' | translate }}
                    </button>
                  }
                  @if (revertible()) {
                    <button dba-button variant="destructive" [busy]="working()" (click)="revert()">
                      {{ 'olf.action.revert' | translate }}
                    </button>
                  }
                </div>
              }
            </header>

            @if (current.state === 'planning') {
              <db-section-loader [label]="scoped('olf.job.planning') | translate" />
            } @else {
              <dba-progress-bar
                [label]="(current.mode === 'revert' ? 'olf.job.progressRevert' : 'olf.job.progressCopy') | translate"
                [total]="current.files"
                [done]="done()"
                [failed]="current.progress.failed"
                [valueText]="progressText()"
              />
              <db-stat-band [label]="'olf.job.band' | translate" [cells]="jobCells()" />
            }
            @if (running()) {
              <p class="dba-meta olf__lead">{{ 'olf.job.live' | translate }}</p>
            }

            @if (current.failures.length > 0) {
              <div class="olf__failures">
                <h3 class="dba-eyebrow">{{ 'olf.failures.title' | translate }}</h3>
                @if (current.progress.failed > current.failures.length) {
                  <p class="dba-meta olf__lead">
                    {{ 'olf.failures.partial' | translate: { shown: current.failures.length, total: current.progress.failed } }}
                  </p>
                }
                <dba-data-table [columns]="failureColumns" [label]="'olf.failures.title' | translate">
                  @for (failure of current.failures; track failure.url) {
                    <div class="dba-tr">
                      <span class="dba-td cell">
                        <span class="cell__label" [attr.title]="failure.url">{{ fileName(failure.url) }}</span>
                        <span class="cell__meta">{{ kindLabel(failure.kind) | translate }}</span>
                      </span>
                      <span class="dba-td cell">
                        <span class="cell__label cell__label--plain">{{ reasonLabel(failure.code) | translate }}</span>
                        @if (failure.detail) {
                          <span class="cell__meta" [attr.title]="failure.detail">{{ failure.detail }}</span>
                        }
                      </span>
                      <span class="dba-td dba-td--end dba-mono">{{ failure.references }}</span>
                    </div>
                  }
                </dba-data-table>
              </div>
            }
          </section>
        }
      </div>
    }
  `,
  styles: `
    .olf {
      display: flex;
      flex-direction: column;
      gap: var(--dba-grid-gap);
    }

    .olf__card {
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 18px 20px;
      border: 1px solid var(--dba-border-card);
      border-radius: var(--dba-radius-panel);
      background: var(--dba-surface);
    }

    .olf__head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }

    .olf__titles {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }

    .olf__actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .olf__lead {
      margin: 0;
    }

    .olf__failures {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .olf__panel {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      padding: 24px 20px;
      border: 1px solid var(--dba-border-card);
      border-radius: var(--dba-radius-panel);
      background: var(--dba-surface);
    }

    .cell {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .cell__label {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: var(--dba-text-cell);
      font-weight: 500;
      color: var(--dba-ink);
    }

    .cell__label--plain {
      font-weight: 400;
      color: var(--dba-text);
    }

    .cell__meta {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-family: var(--dba-font-mono);
      font-size: var(--dba-text-meta);
      color: var(--dba-text-muted);
    }
  `,
})
export class OrgLegacyFilesTabComponent {
  readonly scope = input.required<LegacyFilesScope>();

  private readonly api = inject(LegacyFilesApi);
  private readonly auth = inject(AuthStore);
  private readonly dialogs = inject(DialogService);
  private readonly notify = inject(NotificationService);
  private readonly translate = inject(TranslateService);
  private readonly locale = inject(LOCALE_ID);
  private readonly latest = new LatestRequest();
  private timer: ReturnType<typeof setTimeout> | null = null;

  protected readonly failureColumns = FAILURE_COLUMNS;
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly working = signal(false);
  protected readonly inventory = signal<LegacyFilesSummary | null>(null);
  protected readonly job = signal<FileMigrationView | null>(null);

  protected readonly canManage = computed(() => this.auth.canManage('platform'));
  protected readonly running = computed(() => isRunningJob(this.job()));
  protected readonly resumable = computed(() => !!this.job() && canResume(this.job()!));
  protected readonly retryable = computed(() => !!this.job() && canRetryFailed(this.job()!));
  protected readonly revertible = computed(() => canRevert(this.job()));
  protected readonly done = computed(() => (this.job() ? doneOf(this.job()!) : 0));
  protected readonly progressText = computed(() => {
    const job = this.job();
    return job ? `${this.done() + job.progress.failed} / ${job.files}` : '';
  });

  protected readonly inventoryCells = computed<StatCell[]>(() => {
    const files = this.inventory();
    if (!files) return [];
    return [
      {
        key: 'files',
        label: this.text('olf.inventory.files'),
        value: String(files.files),
        note: this.text('olf.inventory.filesNote'),
        tone: files.files > 0 ? 'warn' : 'plain',
      },
      {
        key: 'references',
        label: this.text('olf.inventory.references'),
        value: String(files.references),
        note: this.text('olf.inventory.referencesNote'),
      },
    ];
  });

  protected readonly kindRows = computed<BarListItem[]>(() =>
    (this.inventory()?.byKind ?? []).map((row) => ({
      key: row.kind,
      label: this.text(kindLabelKey(row.kind)),
      value: row.files,
      valueText: String(row.files),
      note: this.text(row.references === 1 ? 'olf.inventory.kindNoteOne' : 'olf.inventory.kindNote', {
        n: row.references,
      }),
    })),
  );

  protected readonly jobCells = computed<StatCell[]>(() => {
    const job = this.job();
    if (!job) return [];
    const revert = job.mode === 'revert';
    return [
      {
        key: 'done',
        label: this.text(revert ? 'olf.job.doneRevert' : 'olf.job.doneCopy'),
        value: String(doneOf(job)),
        note: this.text(revert ? 'olf.job.doneRevertNote' : 'olf.job.doneCopyNote'),
      },
      { key: 'pending', label: this.text('olf.job.pending'), value: String(job.progress.pending) },
      {
        key: 'failed',
        label: this.text('olf.job.failed'),
        value: String(job.progress.failed),
        tone: job.progress.failed > 0 ? 'danger' : 'plain',
      },
      {
        key: 'repointed',
        label: this.text('olf.job.repointed'),
        value: String(job.progress.repointed),
        note: this.text(revert ? 'olf.job.repointedRevertNote' : 'olf.job.repointedNote'),
      },
      {
        key: 'unchanged',
        label: this.text('olf.job.unchanged'),
        value: String(job.progress.unchanged),
        note: this.text('olf.job.unchangedNote'),
      },
    ];
  });

  protected readonly jobMeta = computed(() => {
    const job = this.job();
    if (!job) return '';
    const parts = [
      this.text(`olf.job.state.${job.state}`),
      this.text('olf.job.started', { date: this.when(job.startedAt) }),
    ];
    if (job.finishedAt) parts.push(this.text('olf.job.finished', { date: this.when(job.finishedAt) }));
    if (job.cancelledAt) parts.push(this.text('olf.job.cancelled', { date: this.when(job.cancelledAt) }));
    return parts.join(' · ');
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopPolling());
    effect(() => {
      const scope = this.scope();
      untracked(() => void this.load(scope));
    });
  }

  protected reload(): void {
    void this.load(this.scope());
  }

  protected scoped(key: string): string {
    return scopedTextKey(this.scope().kind, key);
  }

  protected kindLabel(kind: string): string {
    return kindLabelKey(kind);
  }

  protected reasonLabel(code: string): string {
    return failureLabelKey(code);
  }

  protected fileName(url: string): string {
    return fileNameOfUrl(url);
  }

  protected async start(): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      intent: 'primary',
      icon: 'uploadCloud',
      title: 'olf.confirm.startTitle',
      message: 'olf.confirm.startMessage',
      params: { name: this.scope().name },
      confirmLabel: 'olf.action.start',
      warnings: [this.text(this.scoped('olf.confirm.startWarning'))],
    });
    if (confirmed) await this.act(this.api.start(this.scope()), 'olf.done.started');
  }

  protected async cancel(): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      intent: 'danger',
      icon: 'triangleAlert',
      title: 'olf.confirm.cancelTitle',
      message: 'olf.confirm.cancelMessage',
      params: { name: this.scope().name },
      confirmLabel: 'olf.action.cancelConfirm',
      cancelLabel: 'olf.action.keep',
    });
    if (confirmed) await this.act(this.api.cancel(this.scope()), 'olf.done.cancelled');
  }

  protected async retry(doneKey: string): Promise<void> {
    await this.act(this.api.retry(this.scope()), doneKey);
  }

  protected async revert(): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      intent: 'danger',
      icon: 'undo',
      title: 'olf.confirm.revertTitle',
      message: 'olf.confirm.revertMessage',
      params: { name: this.scope().name },
      confirmLabel: 'olf.action.revert',
      warnings: [this.text('olf.confirm.revertWarning')],
    });
    if (confirmed) await this.act(this.api.revert(this.scope()), 'olf.done.reverting');
  }

  private async act(request: Observable<FileMigrationView>, doneKey: string): Promise<void> {
    this.working.set(true);
    try {
      this.job.set(await firstValueFrom(request));
      this.notify.success(this.text(doneKey));
      this.schedule();
    } catch (error) {
      this.notify.error(this.text(actionErrorKey(errorCodeOf(error))));
      await this.poll();
    } finally {
      this.working.set(false);
    }
  }

  private async load(scope: LegacyFilesScope): Promise<void> {
    const current = this.latest.start();
    this.stopPolling();
    this.loading.set(true);
    this.error.set(false);
    try {
      const [inventory, job] = await Promise.all([
        firstValueFrom(this.api.inventory(scope)),
        firstValueFrom(this.api.migration(scope)),
      ]);
      if (!current()) return;
      this.inventory.set(inventory);
      this.job.set(job);
      this.schedule();
    } catch {
      if (current()) this.error.set(true);
    } finally {
      if (current()) this.loading.set(false);
    }
  }

  private schedule(): void {
    this.stopPolling();
    if (this.running()) this.timer = setTimeout(() => void this.poll(), LEGACY_POLL_MS);
  }

  private async poll(): Promise<void> {
    const scope = this.scope();
    const wasRunning = this.running();
    try {
      const job = await firstValueFrom(this.api.migration(scope, true));
      if (scope.base !== this.scope().base) return;
      this.job.set(job);
      if (wasRunning && !this.running()) {
        this.inventory.set(await firstValueFrom(this.api.inventory(scope)));
      }
    } catch {
      return this.schedule();
    }
    this.schedule();
  }

  private stopPolling(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private when(value: string): string {
    return safeDate(value, 'd/MM/y, H:mm', this.locale);
  }

  private text(key: string, params?: Record<string, unknown>): string {
    return this.translate.instant(key, params) as string;
  }
}
