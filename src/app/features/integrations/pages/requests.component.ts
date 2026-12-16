import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Select } from 'primeng/select';
import { firstValueFrom } from 'rxjs';
import { DensityService } from '../../../core/preferences/density.service';
import { errorStatusOf } from '../../../shared/http/error-code';
import { LatestRequest } from '../../../shared/http/latest-request';
import { safeDate } from '../../../shared/i18n/safe-date';
import { ButtonComponent } from '../../../shared/ui/button.component';
import { DataTableComponent, type DataColumn } from '../../../shared/ui/data-table.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { FilterPillsComponent } from '../../../shared/ui/filter-pills.component';
import { IconComponent } from '../../../shared/ui/icon.component';
import { OrgPickerComponent } from '../../../shared/ui/org-picker.component';
import { OrgStateComponent } from '../../../shared/ui/org-state.component';
import { SectionLoaderComponent } from '../../../shared/ui/section-loader.component';
import { CursorNavComponent } from '../components/cursor-nav.component';
import { IntegrationsTabsComponent } from '../components/integrations-tabs.component';
import { RequestDetailComponent, type RequestDetailProblem } from '../components/request-detail.component';
import { FilterUrl } from '../data/filter-url';
import { isBridgeDown } from '../data/integrations.api';
import { ALL_OUTCOMES, kindLabelOf, outcomePills, outcomeStateOf, sizeOf } from '../data/request-view';
import { RequestsApi } from '../data/requests.api';
import {
  REQUEST_OPERATIONS,
  REQUEST_OUTCOMES,
  type RequestDetail,
  type RequestOperation,
  type RequestOutcome,
  type RequestRow,
} from '../data/requests.models';

export const REQUESTS_LIMIT = 25;

const COLUMNS: readonly DataColumn[] = [
  { key: 'organization', labelKey: 'ireq.col.organization', width: 'minmax(0, 1.3fr)' },
  { key: 'document', labelKey: 'ireq.col.document', width: 'minmax(0, 1.6fr)' },
  { key: 'outcome', labelKey: 'ireq.col.outcome', width: '150px' },
  { key: 'file', labelKey: 'ireq.col.file', width: '130px' },
  { key: 'duration', labelKey: 'ireq.col.duration', width: '104px', align: 'end' },
  { key: 'received', labelKey: 'ireq.col.received', width: '150px' },
  { key: 'chevron', width: '24px', align: 'end' },
];

const HOUR = 3_600_000;
const PERIODS: Record<string, number> = { '24h': 24 * HOUR, '7d': 7 * 24 * HOUR };
const ANY = '';

type LoadError = 'down' | 'failed' | null;

@Component({
  selector: 'dba-requests',
  imports: [
    TranslatePipe,
    FormsModule,
    Select,
    ButtonComponent,
    CursorNavComponent,
    DataTableComponent,
    EmptyStateComponent,
    FilterPillsComponent,
    IconComponent,
    IntegrationsTabsComponent,
    OrgPickerComponent,
    OrgStateComponent,
    RequestDetailComponent,
    SectionLoaderComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="bl">
      <header class="bl__head">
        <div class="bl__title">
          <h1 class="dba-page">{{ 'nav.integrations' | translate }}</h1>
          <span class="dba-meta">{{ 'ireq.lead' | translate }}</span>
        </div>
        <button dba-button variant="secondary" [disabled]="refreshing()" (click)="load(false)">
          {{ 'dlv.refresh' | translate }}
        </button>
      </header>

      <dba-integrations-tabs active="requests" [organizationId]="organizationId()" />

      <db-filter-pills
        [pills]="pills"
        [active]="outcome()"
        [label]="'ireq.col.outcome' | translate"
        (activeChange)="setFilter(outcome, $event)"
      />

      <div class="bl__tools">
        <dba-org-picker [value]="organizationId()" (picked)="setFilter(organizationId, $event)" />
        <p-select
          [options]="operationOptions()"
          optionLabel="label"
          optionValue="id"
          [ngModel]="operation()"
          (ngModelChange)="setFilter(operation, $event)"
          [ariaLabel]="'ireq.field.operation' | translate"
          appendTo="body"
          styleClass="bl__select"
        />
        <p-select
          [options]="periodOptions()"
          optionLabel="label"
          optionValue="id"
          [ngModel]="period()"
          (ngModelChange)="setFilter(period, $event)"
          [ariaLabel]="'dlv.filter.period' | translate"
          appendTo="body"
          styleClass="bl__select"
        />
      </div>

      @if (loading()) {
        <db-section-loader [label]="'ireq.loading' | translate" />
      } @else if (loadError(); as problem) {
        <div class="bl__panel">
          <dba-empty-state
            [titleKey]="problem === 'down' ? 'dlv.downTitle' : 'ireq.errorTitle'"
            [leadKey]="problem === 'down' ? 'dlv.downLead' : 'dlv.errorLead'"
          />
          <button dba-button variant="secondary" (click)="load(true)">{{ 'common.retry' | translate }}</button>
        </div>
      } @else if (rows().length === 0) {
        <div class="bl__panel">
          <dba-empty-state
            [titleKey]="filtered() ? 'ireq.emptyFiltered' : 'ireq.empty'"
            [leadKey]="filtered() ? '' : 'ireq.emptyLead'"
          />
        </div>
      } @else {
        <dba-data-table
          [columns]="columns"
          [label]="'ireq.tableLabel' | translate"
          [dense]="density.compact()"
          minWidth="980px"
        >
          @for (row of rows(); track row.id) {
            <button type="button" class="dba-tr bl-row" (click)="open(row)">
              <span class="dba-td cell">
                <span class="cell__label">{{ row.organizationName || ('ireq.unknownOrg' | translate) }}</span>
                @if (row.organizationId && !row.organizationVerified) {
                  <span class="cell__meta">{{ 'ireq.unverified' | translate }}</span>
                }
              </span>
              <span class="dba-td cell">
                <span class="cell__text">{{ row.documentName || ('ireq.noName' | translate) }}</span>
                <span class="cell__meta">
                  {{ 'ireq.operation.' + row.operation | translate }}
                  @if (row.documentCount > 1) {
                    · {{ 'ireq.createdCount' | translate: { n: row.documentCount } }}
                  }
                </span>
              </span>
              <span class="dba-td cell">
                <dba-org-state
                  [state]="stateOf(row.outcome)"
                  [labelKey]="'ireq.outcome.' + row.outcome"
                  variant="inline"
                />
                <span class="cell__meta dba-mono">{{ row.status ?? '—' }}</span>
              </span>
              <span class="dba-td cell">
                <span class="cell__text">{{ kinds(row) }}</span>
                <span class="cell__meta">{{ size(row.bytes) }}</span>
              </span>
              <span class="dba-td cell cell--end dba-mono">{{ row.durationMs }} ms</span>
              <span class="dba-td cell"><span class="cell__muted dba-mono">{{ when(row.receivedAt) }}</span></span>
              <db-icon class="dba-td dba-td--end" name="chevronRight" [size]="15" />
            </button>
          }
        </dba-data-table>

        @if (hasPrevious() || nextCursor()) {
          <dba-cursor-nav
            [hasPrevious]="hasPrevious()"
            [hasNext]="!!nextCursor()"
            [busy]="refreshing()"
            (previous)="previous()"
            (next)="next()"
          />
        }
      }
    </section>

    @if (selected(); as row) {
      <dba-request-detail
        [row]="row"
        [detail]="detail()"
        [problem]="detailProblem()"
        (dismissed)="close()"
      />
    }
  `,
  styleUrl: '../../../shared/ui/list-page.scss',
  styles: `
    .cell--end {
      align-items: flex-end;
    }
  `,
})
export class RequestsComponent {
  private readonly api = inject(RequestsApi);
  private readonly locale = inject(LOCALE_ID);
  private readonly translate = inject(TranslateService);
  private readonly latest = new LatestRequest();
  private readonly latestDetail = new LatestRequest();
  private readonly url = new FilterUrl();
  private readonly cursors = signal<(string | null)[]>([null]);

  protected readonly density = inject(DensityService);
  protected readonly columns = COLUMNS;
  protected readonly pills = outcomePills();
  protected readonly stateOf = outcomeStateOf;
  protected readonly loading = signal(true);
  protected readonly refreshing = signal(false);
  protected readonly loadError = signal<LoadError>(null);
  protected readonly rows = signal<RequestRow[]>([]);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly outcome = signal(this.url.view(REQUEST_OUTCOMES) ?? ALL_OUTCOMES);
  protected readonly organizationId = signal(this.url.organization());
  protected readonly operation = signal(ANY);
  protected readonly period = signal(ANY);
  protected readonly selected = signal<RequestRow | null>(null);
  protected readonly detail = signal<RequestDetail | null>(null);
  protected readonly detailProblem = signal<RequestDetailProblem>(null);

  protected readonly hasPrevious = computed(() => this.cursors().length > 1);
  protected readonly filtered = computed(
    () => !!(this.outcome() || this.organizationId() || this.operation() || this.period()),
  );
  protected readonly operationOptions = computed(() => [
    { id: ANY, label: this.text('ireq.filter.anyOperation') },
    ...REQUEST_OPERATIONS.map((id) => ({ id, label: this.text(`ireq.operation.${id}`) })),
  ]);
  protected readonly periodOptions = computed(() => [
    { id: ANY, label: this.text('dlv.filter.anyPeriod') },
    ...Object.keys(PERIODS).map((id) => ({ id, label: this.text(`dlv.filter.period${id}`) })),
  ]);

  constructor() {
    void this.load(true);
  }

  protected kinds(row: RequestRow): string {
    return [...new Set(row.fileKinds.map((kind) => this.text(kindLabelOf(kind))))].join(', ') || '—';
  }

  protected size(bytes: number): string {
    return sizeOf(bytes, this.locale);
  }

  protected when(value: string): string {
    return safeDate(value, 'd/MM/y, HH:mm', this.locale);
  }

  protected setFilter<T>(filter: { set(value: T): void }, value: T): void {
    filter.set(value);
    this.cursors.set([null]);
    this.url.write(this.organizationId(), this.outcome());
    void this.load(true);
  }

  protected next(): void {
    const cursor = this.nextCursor();
    if (!cursor) return;
    this.cursors.update((all) => [...all, cursor]);
    void this.load(false);
  }

  protected previous(): void {
    this.cursors.update((all) => all.slice(0, -1));
    void this.load(false);
  }

  protected async open(row: RequestRow): Promise<void> {
    const current = this.latestDetail.start();
    this.selected.set(row);
    this.detail.set(null);
    this.detailProblem.set(null);
    try {
      const detail = await firstValueFrom(this.api.detail(row.id));
      if (current()) this.detail.set(detail);
    } catch (error) {
      if (current()) this.detailProblem.set(errorStatusOf(error) === 404 ? 'gone' : 'failed');
    }
  }

  protected close(): void {
    this.latestDetail.start();
    this.selected.set(null);
    this.detail.set(null);
  }

  protected async load(withLoader: boolean): Promise<void> {
    const current = this.latest.start();
    if (withLoader) this.loading.set(true);
    else this.refreshing.set(true);
    try {
      const page = await firstValueFrom(
        this.api.list({
          organizationId: this.organizationId(),
          operation: (this.operation() || null) as RequestOperation | null,
          outcome: (this.outcome() || null) as RequestOutcome | null,
          from: this.fromDate(),
          cursor: this.cursors().at(-1) ?? null,
          limit: REQUESTS_LIMIT,
        }),
      );
      if (!current()) return;
      this.rows.set(page.data);
      this.nextCursor.set(page.nextCursor);
      this.loadError.set(null);
    } catch (error) {
      if (current()) this.loadError.set(isBridgeDown(error) ? 'down' : 'failed');
    } finally {
      if (current()) {
        this.loading.set(false);
        this.refreshing.set(false);
      }
    }
  }

  private fromDate(): string | null {
    const span = PERIODS[this.period()];
    return span ? new Date(Date.now() - span).toISOString() : null;
  }

  private text(key: string): string {
    return this.translate.instant(key) as string;
  }
}
