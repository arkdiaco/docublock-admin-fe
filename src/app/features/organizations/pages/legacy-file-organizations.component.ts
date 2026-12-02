import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { sectionPath } from '../../../core/layout/console-nav';
import { DensityService } from '../../../core/preferences/density.service';
import { LatestRequest } from '../../../shared/http/latest-request';
import { BarListComponent, type BarListItem } from '../../../shared/ui/bar-list.component';
import { ButtonComponent } from '../../../shared/ui/button.component';
import { DataTableComponent, type DataColumn } from '../../../shared/ui/data-table.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { IconComponent } from '../../../shared/ui/icon.component';
import { SectionLoaderComponent } from '../../../shared/ui/section-loader.component';
import { StatBandComponent, type StatCell } from '../../../shared/ui/stat-band.component';
import { LegacyFilesApi } from '../data/legacy-files.api';
import { collectionLabelKey } from '../data/legacy-files-view';
import type { LegacyFileOrganization, LegacyFileOrganizations } from '../data/legacy-files.models';

export const LEGACY_ORGS_PAGE = 20;

export const UNOWNED_LEGACY_PATH = 'sin-organizacion';

const COLUMNS: readonly DataColumn[] = [
  { key: 'org', labelKey: 'lfo.col.org', width: 'minmax(0, 1fr)' },
  { key: 'records', labelKey: 'lfo.col.records', width: '200px', align: 'end' },
];

const normalized = (value: string): string =>
  value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

@Component({
  selector: 'dba-legacy-file-organizations',
  imports: [
    TranslatePipe,
    RouterLink,
    BarListComponent,
    ButtonComponent,
    DataTableComponent,
    EmptyStateComponent,
    IconComponent,
    SectionLoaderComponent,
    StatBandComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="lfo">
      <header class="lfo__head">
        <h1 class="dba-page">{{ 'nav.legacyFiles' | translate }}</h1>
        <span class="dba-meta">{{ 'lfo.lead' | translate }}</span>
      </header>

      @if (loading()) {
        <db-section-loader [label]="'lfo.loading' | translate" />
      } @else if (error()) {
        <div class="lfo__panel">
          <dba-empty-state titleKey="lfo.errorTitle" leadKey="lfo.errorLead" />
          <button dba-button variant="secondary" (click)="reload()">
            {{ 'common.retry' | translate }}
          </button>
        </div>
      } @else if (data(); as list) {
        <db-stat-band [label]="'nav.legacyFiles' | translate" [cells]="cells()" />

        @if (list.unowned.records > 0) {
          <section class="lfo__card">
            <header class="lfo__cardHead">
              <div class="lfo__titles">
                <h2 class="dba-panel">{{ 'lfo.unowned.title' | translate }}</h2>
                <p class="dba-meta lfo__lead">{{ 'lfo.unowned.lead' | translate }}</p>
              </div>
              @if (list.unowned.movable > 0) {
                <a dba-button variant="secondary" [routerLink]="unownedPath">
                  {{ 'lfo.unowned.open' | translate }}
                </a>
              }
            </header>
            <dba-bar-list [label]="'lfo.unowned.title' | translate" [items]="unownedRows()" />
          </section>
        }

        @if (list.organizations.length === 0) {
          <div class="lfo__panel">
            <dba-empty-state titleKey="lfo.emptyTitle" leadKey="lfo.emptyLead" />
          </div>
        } @else {
          <label class="lfo__search">
            <db-icon name="search" [size]="15" />
            <input
              type="search"
              class="lfo__input"
              autocomplete="off"
              [placeholder]="'lfo.searchPlaceholder' | translate"
              [value]="search()"
              (input)="onSearch($event)"
            />
          </label>

          @if (filtered().length === 0) {
            <div class="lfo__panel">
              <dba-empty-state titleKey="lfo.noMatchTitle" />
            </div>
          } @else {
            <dba-data-table
              [columns]="columns"
              [label]="'nav.legacyFiles' | translate"
              [dense]="density.compact()"
              [total]="filtered().length"
              [from]="from()"
              [to]="to()"
              [page]="page()"
              [pageCount]="pageCount()"
              (pageChange)="page.set($event)"
            >
              @for (row of rows(); track row.organizationId) {
                <div class="dba-tr lfo__row" tabindex="0" (click)="open(row)" (keydown.enter)="open(row)">
                  <span class="dba-td cell">
                    <span class="cell__label">{{ row.businessName || ('lfo.noName' | translate) }}</span>
                    <span class="cell__meta">{{ row.organizationId }}</span>
                  </span>
                  <span class="dba-td dba-td--end dba-mono">{{ row.records }}</span>
                </div>
              }
            </dba-data-table>
          }
        }
      }
    </section>
  `,
  styles: `
    .lfo {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .lfo__head {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .lfo__search {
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

    .lfo__search:focus-within {
      border-color: var(--dba-violet-500);
      box-shadow: 0 0 0 3px var(--dba-focus-halo);
    }

    .lfo__input {
      flex: 1;
      min-width: 0;
      height: 100%;
      border: 0;
      background: transparent;
      font-family: var(--dba-font-ui);
      font-size: var(--dba-text-cell);
      color: var(--dba-ink);
    }

    .lfo__input:focus {
      outline: none;
    }

    .lfo__panel {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      padding: 20px;
      border: 1px solid var(--dba-border-card);
      border-radius: var(--dba-radius-panel);
      background: var(--dba-surface);
    }

    .lfo__row {
      cursor: pointer;
    }

    .lfo__card {
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 18px 20px;
      border: 1px solid var(--dba-border-card);
      border-radius: var(--dba-radius-panel);
      background: var(--dba-surface);
    }

    .lfo__cardHead {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }

    .lfo__titles {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }

    .lfo__lead {
      margin: 0;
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

    .cell__meta {
      font-family: var(--dba-font-mono);
      font-size: var(--dba-text-meta);
      color: var(--dba-text-muted);
    }
  `,
})
export class LegacyFileOrganizationsComponent {
  private readonly api = inject(LegacyFilesApi);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly latest = new LatestRequest();

  protected readonly density = inject(DensityService);
  protected readonly columns = COLUMNS;
  protected readonly unownedPath = [sectionPath('legacyFiles'), UNOWNED_LEGACY_PATH];
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly data = signal<LegacyFileOrganizations | null>(null);
  protected readonly search = signal('');
  protected readonly page = signal(1);

  protected readonly filtered = computed<LegacyFileOrganization[]>(() => {
    const all = this.data()?.organizations ?? [];
    const wanted = normalized(this.search().trim());
    if (!wanted) return all;
    return all.filter(
      (row) => normalized(row.businessName ?? '').includes(wanted) || row.organizationId.includes(wanted),
    );
  });
  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filtered().length / LEGACY_ORGS_PAGE)));
  protected readonly from = computed(() =>
    this.filtered().length === 0 ? 0 : (this.page() - 1) * LEGACY_ORGS_PAGE + 1,
  );
  protected readonly to = computed(() => Math.min(this.filtered().length, this.page() * LEGACY_ORGS_PAGE));
  protected readonly rows = computed(() =>
    this.filtered().slice((this.page() - 1) * LEGACY_ORGS_PAGE, this.page() * LEGACY_ORGS_PAGE),
  );

  protected readonly cells = computed<StatCell[]>(() => {
    const list = this.data();
    if (!list) return [];
    return [
      {
        key: 'organizations',
        label: this.text('lfo.band.organizations'),
        value: String(list.organizations.length),
        note: this.text('lfo.band.organizationsNote'),
        tone: list.organizations.length > 0 ? 'warn' : 'plain',
      },
      {
        key: 'records',
        label: this.text('lfo.band.records'),
        value: String(list.records),
        note: this.text('lfo.band.recordsNote'),
      },
      {
        key: 'unowned',
        label: this.text('lfo.band.unowned'),
        value: String(list.unowned.records),
        note: this.text('lfo.band.unownedNote'),
        tone: list.unowned.records > 0 ? 'warn' : 'plain',
      },
    ];
  });

  protected readonly unownedRows = computed<BarListItem[]>(() =>
    (this.data()?.unowned.collections ?? []).map((row) => {
      const labelKey = collectionLabelKey(row.collection);
      return {
        key: row.collection,
        label: labelKey ? this.text(labelKey) : row.collection,
        value: row.records,
        valueText: String(row.records),
        note: this.text(row.movable ? 'lfo.unowned.movable' : 'lfo.unowned.stays'),
      };
    }),
  );

  constructor() {
    void this.reload();
  }

  protected onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
    this.page.set(1);
  }

  protected open(row: LegacyFileOrganization): void {
    void this.router.navigate([sectionPath('organizations'), row.organizationId], {
      queryParams: { tab: 'legacyFiles' },
    });
  }

  protected async reload(): Promise<void> {
    const current = this.latest.start();
    this.loading.set(true);
    this.error.set(false);
    try {
      const result = await firstValueFrom(this.api.organizations());
      if (current()) this.data.set(result);
    } catch {
      if (current()) this.error.set(true);
    } finally {
      if (current()) this.loading.set(false);
    }
  }

  private text(key: string): string {
    return this.translate.instant(key) as string;
  }
}
