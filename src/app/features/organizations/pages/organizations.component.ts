import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { sectionPath } from '../../../core/layout/console-nav';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { DensityService } from '../../../core/preferences/density.service';
import { ExportState } from '../../../shared/http/export-state';
import { LatestRequest } from '../../../shared/http/latest-request';
import { ButtonComponent } from '../../../shared/ui/button.component';
import { DataTableComponent, type DataColumn } from '../../../shared/ui/data-table.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { FilterPillsComponent, type FilterPill } from '../../../shared/ui/filter-pills.component';
import { IconComponent } from '../../../shared/ui/icon.component';
import { OrgFlagComponent } from '../../../shared/ui/org-flag.component';
import { OrgStateComponent } from '../../../shared/ui/org-state.component';
import { UsageMeterComponent } from '../../../shared/ui/usage-meter.component';
import { SectionLoaderComponent } from '../../../shared/ui/section-loader.component';
import {
  UnderlineTabsComponent,
  type UnderlineTab,
} from '../../../shared/ui/underline-tabs.component';
import { AuthStore } from '../../../core/auth/auth.store';
import { NotificationService } from '../../../core/ui/notification.service';
import { errorCodeOf } from '../../../shared/http/error-code';
import { OrgCreateFormComponent } from '../components/org-create-form.component';
import { OrganizationsApi } from '../data/organizations.api';
import type {
  CreateOrganizationBody,
  PlatformKindCounts,
  PlatformOrgKind,
  PlatformOrgRow,
  PlatformOrgState,
  PlatformStateCounts,
} from '../data/organizations.models';
import { orgStateView } from '../data/platform-org-state';
import { initialsOf } from '../../../shared/domain/initials';
import { safeDate } from '../../../shared/i18n/safe-date';

const LIMIT = 20;
const DEBOUNCE_MS = 350;

const COLUMNS: readonly DataColumn[] = [
  { key: 'org', labelKey: 'org.col.name', width: 'minmax(0, 1.8fr)' },
  { key: 'country', labelKey: 'orgs.col.country', width: '120px' },
  { key: 'plan', labelKey: 'org.col.plan', width: '150px' },
  { key: 'documents', labelKey: 'orgs.col.documents', width: '160px' },
  { key: 'members', labelKey: 'orgs.col.members', width: '90px', align: 'end' },
  { key: 'state', labelKey: 'org.col.state', width: '140px' },
  { key: 'chevron', width: '40px', align: 'end' },
];

const EMPTY_COUNTS: PlatformStateCounts = {
  total: 0,
  active: 0,
  suspended: 0,
  expired: 0,
  no_subscription: 0,
};

interface RowView extends PlatformOrgRow {
  initials: string;
  stateFamily: string;
  stateLabel: string;
  validity: string;
}

const KINDS: readonly PlatformOrgKind[] = ['company', 'person'];
const KIND_PARAM = 'tipo';
const KIND_SLUG = { person: 'personas' } as const;

const CREATE_ERRORS = [
  'NIT_EN_USO',
  'TRIBUTARY_NUMBER_INVALID',
  'CIUDAD_FUERA_DEL_PAIS',
  'NO_ES_RESELLER',
  'PAIS_NO_ENCONTRADO',
  'CIUDAD_NO_ENCONTRADA',
];

@Component({
  selector: 'dba-organizations',
  imports: [
    TranslatePipe,
    ButtonComponent,
    IconComponent,
    DataTableComponent,
    FilterPillsComponent,
    UnderlineTabsComponent,
    OrgStateComponent,
    EmptyStateComponent,
    SectionLoaderComponent,
    OrgFlagComponent,
    OrgCreateFormComponent,
    UsageMeterComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="orgs">
      <header class="orgs__head">
        <div class="orgs__title">
          <h1 class="dba-page">{{ 'nav.organizations' | translate }}</h1>
          <span class="dba-meta orgs__total">{{
            'orgs.count' | translate: { total: counts().total }
          }}</span>
        </div>
        <div class="orgs__actions">
          <button
            dba-button
            variant="secondary"
            [busy]="exporting.busy()"
            [disabled]="loading() || rows().length === 0"
            (click)="exportCsv()"
          >
            <db-icon name="download" [size]="15" />
            {{ 'orgs.csv' | translate }}
          </button>
          @if (canManage()) {
            <button dba-button (click)="creating.set(true)">
              <db-icon name="plus" [size]="15" />
              {{ 'orgCreate.open' | translate }}
            </button>
          }
        </div>
      </header>

      @if (creating()) {
        <dba-org-create-form
          [labels]="createLabels()"
          [busy]="saving()"
          (submitted)="create($event)"
          (dismissed)="creating.set(false)"
        />
      }

      <db-underline-tabs
        [tabs]="kindTabs()"
        [active]="kind()"
        [label]="'orgs.kindLabel' | translate"
        (picked)="pickKind($event)"
      />

      <div class="orgs__tools">
        <label class="orgs__search">
          <db-icon name="search" [size]="15" />
          <input
            type="search"
            class="orgs__input"
            autocomplete="off"
            [placeholder]="'orgs.searchPlaceholder' | translate"
            [value]="searchDraft()"
            (input)="onSearch($event)"
          />
        </label>
        <db-filter-pills
          [pills]="pills()"
          [active]="state() || 'all'"
          (activeChange)="pickState($event)"
        />
      </div>

      @if (loading()) {
        <db-section-loader [label]="'orgs.loading' | translate" />
      } @else if (error()) {
        <div class="orgs__panel">
          <dba-empty-state titleKey="orgs.errorTitle" leadKey="orgs.errorLead" />
          <button dba-button variant="secondary" (click)="reload()">
            {{ 'common.retry' | translate }}
          </button>
        </div>
      } @else if (rows().length === 0) {
        <div class="orgs__panel">
          <dba-empty-state titleKey="orgs.emptyTitle" leadKey="orgs.emptyLead" />
        </div>
      } @else {
        <dba-data-table
          [columns]="columns"
          [label]="'nav.organizations' | translate"
          [dense]="density.compact()"
          minWidth="920px"
          [total]="total()"
          [from]="from()"
          [to]="to()"
          [page]="page()"
          [pageCount]="pageCount()"
          (pageChange)="goPage($event)"
        >
          @for (row of rows(); track row.id) {
            <button type="button" class="dba-tr" (click)="open(row)">
              <div class="dba-td org-cell">
                <span class="org-cell__avatar" aria-hidden="true">{{ row.initials }}</span>
                <span class="org-cell__text">
                  <span class="org-cell__name">
                    <span class="org-cell__label">{{ row.businessName }}</span>
                    @if (row.isTest) {
                      <dba-org-flag kind="test" />
                    }
                  </span>
                  <span class="org-cell__nit">{{ row.tributaryNumber }}</span>
                </span>
              </div>
              <span class="dba-td orgs__country">{{ row.countryName || '—' }}</span>
              <span class="dba-td orgs__plan">
                <span class="orgs__planName">{{
                  row.plan?.name || ('orgs.noPlan' | translate)
                }}</span>
                @if (row.validity) {
                  <span class="orgs__validity">{{ row.validity }}</span>
                }
              </span>
              <dba-usage-meter
                class="dba-td"
                [used]="row.documents.used"
                [limit]="row.documents.limit"
              />
              <code class="dba-td dba-td--end orgs__members">{{ row.members }}</code>
              <span class="dba-td orgs__state">
                <dba-org-state
                  [state]="row.stateFamily"
                  [labelKey]="row.stateLabel"
                  variant="inline"
                />
                @if (row.warning) {
                  <span
                    class="orgs__warn"
                    [title]="'orgs.warning' | translate"
                    aria-hidden="true"
                  ></span>
                }
              </span>
              <db-icon class="dba-td dba-td--end org-chevron" name="chevronRight" [size]="15" />
            </button>
          }
        </dba-data-table>
      }
    </section>
  `,
  styles: `
    .orgs {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .orgs__actions {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .orgs__head {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 16px;
    }

    .orgs__title {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .orgs__tools {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      flex-wrap: wrap;
    }

    .orgs__search {
      display: flex;
      align-items: center;
      gap: 9px;
      width: 320px;
      max-width: 100%;
      height: var(--dba-height-search);
      padding: 0 12px;
      border: 1px solid var(--dba-border-control);
      border-radius: var(--dba-radius-control);
      background: var(--dba-surface);
      color: var(--dba-text-muted);
    }

    .orgs__search:focus-within {
      border-color: var(--dba-violet-500);
      box-shadow: 0 0 0 3px var(--dba-focus-halo);
    }

    .orgs__input {
      flex: 1;
      min-width: 0;
      height: 100%;
      border: 0;
      background: transparent;
      font-family: var(--dba-font-ui);
      font-size: var(--dba-text-cell);
      color: var(--dba-ink);
    }

    .orgs__input:focus {
      outline: none;
    }

    .orgs__panel {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      padding: 20px;
      border: 1px solid var(--dba-border-card);
      border-radius: var(--dba-radius-panel);
      background: var(--dba-surface);
    }

    .org-cell {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .org-cell__avatar {
      display: flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      border-radius: var(--dba-radius-avatar);
      background: var(--dba-violet-100);
      font-size: var(--dba-text-eyebrow);
      font-weight: 700;
      color: var(--dba-violet-700);
    }

    .org-cell__text {
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .org-cell__name {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      font-size: var(--dba-text-cell);
      font-weight: 500;
      color: var(--dba-ink);
    }

    .org-cell__label {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .org-cell__nit {
      font-family: var(--dba-font-mono);
      font-size: var(--dba-text-meta);
      color: var(--dba-text-muted);
    }

    .orgs__country {
      font-size: var(--dba-text-label);
      color: var(--dba-text);
    }

    .orgs__plan {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .orgs__planName {
      font-size: var(--dba-text-label);
      color: var(--dba-ink);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .orgs__validity {
      font-family: var(--dba-font-mono);
      font-size: var(--dba-text-meta);
      color: var(--dba-text-muted);
    }

    .orgs__members {
      font-family: var(--dba-font-mono);
      font-size: var(--dba-text-small);
      color: var(--dba-text);
    }

    .orgs__state {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .orgs__warn {
      width: 7px;
      height: 7px;
      border-radius: var(--dba-radius-pill);
      background: var(--dba-quota-warn);
    }

    .org-chevron {
      color: var(--dba-text-faint);
    }

    @media (max-width: 640px) {
      .orgs__head {
        flex-direction: column;
        align-items: stretch;
      }

      .orgs__search {
        width: 100%;
      }
    }
  `,
})
export class OrganizationsComponent {
  private readonly api = inject(OrganizationsApi);
  private readonly router = inject(Router);
  private readonly locale = inject(LOCALE_ID);
  private readonly auth = inject(AuthStore);
  private readonly notify = inject(NotificationService);
  private readonly translate = inject(TranslateService);
  protected readonly density = inject(DensityService);
  protected readonly exporting = new ExportState();
  private readonly latest = new LatestRequest();

  protected readonly columns = COLUMNS;
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly rows = signal<RowView[]>([]);
  protected readonly total = signal(0);
  protected readonly counts = signal<PlatformStateCounts>(EMPTY_COUNTS);
  protected readonly kinds = signal<PlatformKindCounts>({ company: 0, person: 0 });
  protected readonly kind = signal<PlatformOrgKind>('company');
  protected readonly page = signal(1);
  protected readonly state = signal<PlatformOrgState | ''>('');
  protected readonly searchDraft = signal('');
  protected readonly creating = signal(false);
  protected readonly saving = signal(false);
  protected readonly canManage = computed(() => this.auth.canManage('clients'));
  protected readonly createLabels = computed(() => ({
    legal: this.t('orgCreate.legal'),
    natural: this.t('orgCreate.natural'),
    noReseller: this.t('orgReseller.none'),
  }));

  private search = '';
  private readonly route = inject(ActivatedRoute);
  private timer: ReturnType<typeof setTimeout> | null = null;

  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / LIMIT)));
  protected readonly from = computed(() =>
    this.total() === 0 ? 0 : (this.page() - 1) * LIMIT + 1,
  );
  protected readonly to = computed(() => Math.min(this.total(), this.page() * LIMIT));

  protected readonly kindTabs = computed<UnderlineTab[]>(() =>
    KINDS.map((kind) => ({
      key: kind,
      label: this.t(`orgs.kind.${kind}`),
      count: this.kinds()[kind],
    })),
  );

  protected readonly pills = computed<FilterPill[]>(() => {
    const c = this.counts();
    return [
      { key: 'all', labelKey: 'orgs.filterAll', count: c.total },
      { key: 'active', labelKey: 'orgs.state.active', count: c.active },
      { key: 'suspended', labelKey: 'orgs.state.suspended', count: c.suspended, danger: true },
      { key: 'expired', labelKey: 'orgs.state.expired', count: c.expired },
      { key: 'no_subscription', labelKey: 'orgs.state.no_subscription', count: c.no_subscription },
    ];
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.timer) clearTimeout(this.timer);
    });
    const route = this.route;
    if (route.snapshot.queryParamMap.get(KIND_PARAM) === KIND_SLUG.person) this.kind.set('person');
    if (route.snapshot.queryParamMap.get('nueva') === '1') {
      if (this.canManage()) this.creating.set(true);
      void this.router.navigate([], {
        relativeTo: route,
        queryParams: { nueva: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
    void this.reload();
  }

  protected onSearch(event: Event): void {
    this.searchDraft.set((event.target as HTMLInputElement).value);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.search = this.searchDraft().trim();
      this.page.set(1);
      void this.reload();
    }, DEBOUNCE_MS);
  }

  protected pickState(key: string): void {
    this.state.set(key === 'all' ? '' : (key as PlatformOrgState));
    this.page.set(1);
    void this.reload();
  }

  protected pickKind(key: string): void {
    const kind = KINDS.find((option) => option === key);
    if (!kind || kind === this.kind()) return;
    this.kind.set(kind);
    this.page.set(1);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { [KIND_PARAM]: kind === 'person' ? KIND_SLUG.person : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    void this.reload();
  }

  protected goPage(page: number): void {
    this.page.set(page);
    void this.reload();
  }

  protected open(row: RowView): void {
    void this.router.navigate([sectionPath('organizations'), row.id]);
  }

  protected async create(body: CreateOrganizationBody): Promise<void> {
    this.saving.set(true);
    try {
      const created = await firstValueFrom(this.api.create(body));
      this.creating.set(false);
      if (created.invitation) {
        this.notify.success(
          this.t('orgCreate.done', { name: created.businessName, email: created.invitation.email }),
        );
      } else {
        this.notify.info(this.t('orgCreate.doneNoInvite', { name: created.businessName }));
      }
      void this.router.navigate([sectionPath('organizations'), created.id]);
    } catch (error) {
      const code = errorCodeOf(error);
      const known = code !== null && CREATE_ERRORS.includes(code);
      this.notify.error(this.t(known ? `orgCreate.error.${code}` : 'orgCreate.error.generic'));
    } finally {
      this.saving.set(false);
    }
  }

  private t(key: string, params?: Record<string, unknown>): string {
    return this.translate.instant(key, params) as string;
  }

  protected exportCsv(): void {
    void this.exporting.run(
      this.api.exportCsv({
        search: this.search || undefined,
        state: this.state() || undefined,
        kind: this.kind(),
      }),
    );
  }

  protected async reload(): Promise<void> {
    const current = this.latest.start();
    this.loading.set(true);
    this.error.set(false);
    try {
      const result = await firstValueFrom(
        this.api.list({
          page: this.page(),
          limit: LIMIT,
          search: this.search || undefined,
          state: this.state() || undefined,
          kind: this.kind(),
        }),
      );
      if (!current()) return;
      this.total.set(result.total);
      this.counts.set(result.counts);
      if (result.kinds) this.kinds.set(result.kinds);
      this.rows.set(result.items.map((row) => this.toView(row)));
    } catch {
      if (!current()) return;
      this.error.set(true);
      this.rows.set([]);
    } finally {
      if (current()) this.loading.set(false);
    }
  }

  private toView(row: PlatformOrgRow): RowView {
    const view = orgStateView(row.state);
    return {
      ...row,
      initials: initialsOf(row.businessName),
      stateFamily: view.family,
      stateLabel: view.labelKey,
      validity: row.periodEnd ? safeDate(row.periodEnd, 'd/MM/y', this.locale) : '',
    };
  }
}
