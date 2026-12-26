import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth.store';
import { LatestRequest } from '../../../shared/http/latest-request';
import { BarListComponent, type BarListItem } from '../../../shared/ui/bar-list.component';
import { ButtonComponent } from '../../../shared/ui/button.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { FieldComponent } from '../../../shared/ui/field.component';
import { OrgPickerComponent } from '../../../shared/ui/org-picker.component';
import { SectionLoaderComponent } from '../../../shared/ui/section-loader.component';
import { StatBandComponent, type StatCell } from '../../../shared/ui/stat-band.component';
import { SupportNavComponent } from '../components/support-nav.component';
import {
  actionBarsOf,
  metricsRangeInvalid,
  metricsRequestOf,
  percentOf,
  reasonBarsOf,
  topicBarsOf,
  type AssistantMetricsFilters,
} from '../data/assistant-metrics';
import { SupportApi } from '../data/support.api';
import type { AssistantMetrics } from '../data/support.models';
import { durationParts } from '../data/ticket-view';

interface Panel {
  key: string;
  items: BarListItem[];
}

@Component({
  selector: 'dba-assistant-metrics',
  imports: [
    TranslatePipe,
    BarListComponent,
    ButtonComponent,
    EmptyStateComponent,
    FieldComponent,
    OrgPickerComponent,
    SectionLoaderComponent,
    StatBandComponent,
    SupportNavComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="bl">
      <dba-support-nav active="assistant" [meta]="'support.am.lead' | translate" />

      <div class="bl__tools">
        <dba-field
          class="bl__date"
          label="vcon.from"
          type="date"
          [value]="filters().from"
          (valueChange)="apply({ from: $event })"
        />
        <dba-field
          class="bl__date"
          label="vcon.to"
          type="date"
          [error]="invalid() ? 'vcon.rangeInvalid' : ''"
          [value]="filters().to"
          (valueChange)="apply({ to: $event })"
        />
        @if (canPickOrg()) {
          <dba-org-picker
            [value]="filters().organizationId"
            (picked)="apply({ organizationId: $event })"
          />
        }
      </div>

      @if (loading()) {
        <db-section-loader [label]="'support.am.loading' | translate" />
      } @else if (failed()) {
        <div class="bl__panel">
          <dba-empty-state titleKey="support.am.errorTitle" leadKey="support.errorLead" />
          <button dba-button variant="secondary" (click)="load()">
            {{ 'common.retry' | translate }}
          </button>
        </div>
      } @else if (data(); as metrics) {
        @if (metrics.attended === 0) {
          <div class="bl__panel">
            <dba-empty-state titleKey="support.am.emptyTitle" leadKey="support.am.emptyLead" />
          </div>
        } @else {
          <db-stat-band [cells]="cells()" [label]="'support.section.assistant' | translate" />
          <div class="am__grid">
            @for (panel of panels(); track panel.key) {
              <section class="am__card">
                <h2 class="dba-panel">{{ 'support.am.' + panel.key | translate }}</h2>
                @if (panel.items.length) {
                  <dba-bar-list
                    [items]="panel.items"
                    [label]="'support.am.' + panel.key | translate"
                  />
                } @else {
                  <p class="dba-meta am__none">
                    {{ 'support.am.none.' + panel.key | translate }}
                  </p>
                }
              </section>
            }
          </div>
        }
      }
    </section>
  `,
  styleUrl: '../../../shared/ui/list-page.scss',
  styles: `
    .am__grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      align-items: start;
      gap: var(--dba-grid-gap);
    }

    .am__card {
      display: flex;
      flex-direction: column;
      gap: 14px;
      min-width: 0;
      padding: 18px 20px;
      border: 1px solid var(--dba-border-card);
      border-radius: var(--dba-radius-panel);
      background: var(--dba-surface);
    }

    .am__card h2,
    .am__none {
      margin: 0;
    }
  `,
})
export class AssistantMetricsComponent {
  private readonly api = inject(SupportApi);
  private readonly auth = inject(AuthStore);
  private readonly translate = inject(TranslateService);
  private readonly latest = new LatestRequest();

  protected readonly canPickOrg = computed(() => this.auth.canRead('clients'));
  protected readonly filters = signal<AssistantMetricsFilters>({
    from: '',
    to: '',
    organizationId: null,
  });
  protected readonly invalid = computed(() => metricsRangeInvalid(this.filters()));
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly data = signal<AssistantMetrics | null>(null);

  protected readonly cells = computed<StatCell[]>(() => {
    const m = this.data();
    if (!m) return [];
    return [
      { key: 'attended', label: this.label('support.am.attended'), value: String(m.attended) },
      {
        key: 'solved',
        label: this.label('support.am.solved'),
        value: percentOf(m.solvedAlone, m.attended),
        note: this.label('support.am.solvedNote', {
          total: m.solvedAlone,
          confirmed: m.confirmed,
          inactivity: m.closedByInactivity,
        }),
      },
      {
        key: 'handed',
        label: this.label('support.am.handed'),
        value: percentOf(m.handedOver, m.attended),
        note: this.label('support.am.ofTotal', { n: m.handedOver, total: m.attended }),
      },
      {
        key: 'reopened',
        label: this.label('support.am.reopened'),
        value: String(m.reopened),
      },
      {
        key: 'first',
        label: this.label('support.am.first'),
        value: this.duration(m.avgFirstResponseSeconds),
      },
    ];
  });

  protected readonly panels = computed<Panel[]>(() => {
    const metrics = this.data();
    if (!metrics) return [];
    const label = this.label.bind(this);
    return [
      { key: 'topics', items: topicBarsOf(metrics, label) },
      { key: 'reasons', items: reasonBarsOf(metrics, label) },
      { key: 'actions', items: actionBarsOf(metrics, label) },
    ];
  });

  constructor() {
    void this.load();
  }

  protected apply(change: Partial<AssistantMetricsFilters>): void {
    this.filters.update((filters) => ({ ...filters, ...change }));
    if (!this.invalid()) void this.load();
  }

  protected async load(): Promise<void> {
    const isLatest = this.latest.start();
    this.loading.set(true);
    this.failed.set(false);
    try {
      const data = await firstValueFrom(
        this.api.assistantMetrics(metricsRequestOf(this.filters())),
      );
      if (isLatest()) this.data.set(data);
    } catch {
      if (isLatest()) this.failed.set(true);
    } finally {
      if (isLatest()) this.loading.set(false);
    }
  }

  private duration(seconds: number | null): string {
    if (seconds === null) return '—';
    if (seconds < 60) return this.label('support.am.seconds', { n: seconds });
    return durationParts(seconds / 60)
      .map(({ unit, n }) => this.label(`support.dur.${unit}`, { n }))
      .join(' ');
  }

  private label(key: string, params?: Record<string, unknown>): string {
    return this.translate.instant(key, params) as string;
  }
}
