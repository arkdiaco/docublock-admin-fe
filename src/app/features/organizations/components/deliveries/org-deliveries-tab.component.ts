import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { firstValueFrom, type Observable } from 'rxjs';
import { AuthStore } from '../../../../core/auth/auth.store';
import { DensityService } from '../../../../core/preferences/density.service';
import { DialogService } from '../../../../core/ui/dialog.service';
import { NotificationService } from '../../../../core/ui/notification.service';
import { errorCodeOf } from '../../../../shared/http/error-code';
import { LatestRequest } from '../../../../shared/http/latest-request';
import { safeDate } from '../../../../shared/i18n/safe-date';
import { ButtonComponent } from '../../../../shared/ui/button.component';
import { DataTableComponent, type DataColumn } from '../../../../shared/ui/data-table.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state.component';
import { IconComponent } from '../../../../shared/ui/icon.component';
import { OrgStateComponent } from '../../../../shared/ui/org-state.component';
import { SectionLoaderComponent } from '../../../../shared/ui/section-loader.component';
import { DeliveriesApi } from '../../data/deliveries.api';
import type { OrgDelivery } from '../../data/deliveries.models';
import { canRetry, canRevoke, deliveryStateOf, isDeliveryOpen, progressKeyOf } from '../../data/deliveries-view';
import type { PlatformOrgDetail } from '../../data/organizations.models';
import { DeliveryDetailComponent } from './delivery-detail.component';

export const DELIVERY_POLL_MS = 5000;

const ACTION_ERRORS = ['ENVIO_EN_CURSO', 'ENVIO_NO_REINTENTABLE', 'ENVIO_NO_ENCONTRADO'];

const COLUMNS: readonly DataColumn[] = [
  { key: 'date', labelKey: 'deliv.col.date', width: 'minmax(165px, 0.8fr)' },
  { key: 'mail', labelKey: 'deliv.col.mail', width: 'minmax(200px, 1.8fr)' },
  { key: 'state', labelKey: 'deliv.col.state', width: 'minmax(190px, 1.4fr)' },
  { key: 'link', labelKey: 'deliv.col.link', width: 'minmax(120px, 0.8fr)' },
  { key: 'actions', width: '300px', align: 'end' },
];

@Component({
  selector: 'dba-org-deliveries-tab',
  imports: [
    TranslatePipe,
    ButtonComponent,
    DataTableComponent,
    EmptyStateComponent,
    IconComponent,
    OrgStateComponent,
    SectionLoaderComponent,
    DeliveryDetailComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <db-section-loader [label]="'deliv.loading' | translate" />
    } @else if (error()) {
      <div class="bl__panel">
        <dba-empty-state titleKey="deliv.errorTitle" leadKey="deliv.errorLead" />
        <button dba-button variant="secondary" (click)="reload()">{{ 'common.retry' | translate }}</button>
      </div>
    } @else {
      <div class="bl">
        <header class="bl__head">
          <div class="bl__title">
            <h2 class="dba-panel">{{ 'deliv.title' | translate }}</h2>
            <p class="dba-meta tab__lead">{{ 'deliv.lead' | translate }}</p>
          </div>
          @if (canManage() && items().length > 0) {
            <button dba-button (click)="composed.emit()">
              <db-icon name="send" [size]="15" />
              {{ 'deliv.new' | translate }}
            </button>
          }
        </header>

        @if (items().length === 0) {
          <div class="bl__panel">
            <dba-empty-state titleKey="deliv.emptyTitle" [leadKey]="canManage() ? 'deliv.emptyLead' : ''" />
            @if (canManage()) {
              <button dba-button (click)="composed.emit()">
                <db-icon name="send" [size]="15" />
                {{ 'deliv.open' | translate }}
              </button>
            }
          </div>
        } @else {
          <dba-data-table [columns]="columns" [label]="'deliv.title' | translate" [dense]="density.compact()" minWidth="1070px">
            @for (row of items(); track row.id) {
              <div class="dba-tr">
                <span class="dba-td cell">
                  <span class="cell__muted dba-mono">{{ when(row.createdAt) }}</span>
                  <span class="cell__meta">{{ row.createdByName || '—' }}</span>
                </span>
                <span class="dba-td cell">
                  <span class="cell__label">{{ row.subject }}</span>
                  <span class="cell__muted" [attr.title]="row.recipients.join(', ')">{{ row.recipients.join(', ') }}</span>
                </span>
                <span class="dba-td cell">
                  <dba-org-state [state]="stateOf(row.state)" [labelKey]="'deliv.state.' + row.state" variant="inline" />
                  @if (noteOf(row); as note) {
                    <span class="cell__meta" [attr.title]="note">{{ note }}</span>
                  }
                </span>
                <span class="dba-td cell">
                  <span class="cell__muted">{{ linkOf(row) }}</span>
                </span>
                <span class="dba-td tab__actions">
                  <button dba-button variant="secondary" (click)="opened.set(row.id)">{{ 'deliv.view' | translate }}</button>
                  @if (canManage() && canRetry(row)) {
                    <button dba-button variant="secondary" [busy]="working() === row.id" [disabled]="!!working()" (click)="retry(row)">
                      {{ 'common.retry' | translate }}
                    </button>
                  }
                  @if (canManage() && canRevoke(row)) {
                    <button dba-button variant="secondary" [busy]="working() === row.id" [disabled]="!!working()" (click)="revoke(row)">
                      {{ (row.state === 'preparing' ? 'deliv.cancel.action' : 'deliv.revoke.action') | translate }}
                    </button>
                  }
                </span>
              </div>
            }
          </dba-data-table>
        }
      </div>
    }

    @if (selected(); as row) {
      <dba-delivery-detail [delivery]="row" (closed)="opened.set(null)" />
    }
  `,
  styleUrls: ['../../../../shared/ui/list-page.scss'],
  styles: `
    .tab__lead {
      margin: 0;
    }

    .tab__actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
  `,
})
export class OrgDeliveriesTabComponent {
  readonly org = input.required<PlatformOrgDetail>();
  readonly refresh = input(0);
  readonly composed = output<void>();

  private readonly api = inject(DeliveriesApi);
  private readonly auth = inject(AuthStore);
  private readonly dialogs = inject(DialogService);
  private readonly locale = inject(LOCALE_ID);
  private readonly notify = inject(NotificationService);
  private readonly translate = inject(TranslateService);
  private readonly latest = new LatestRequest();
  private timer: ReturnType<typeof setTimeout> | null = null;

  protected readonly density = inject(DensityService);
  protected readonly columns = COLUMNS;
  protected readonly stateOf = deliveryStateOf;
  protected readonly canRetry = canRetry;
  protected readonly canRevoke = canRevoke;
  protected readonly canManage = computed(() => this.auth.canManage('clients'));
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly items = signal<OrgDelivery[]>([]);
  protected readonly working = signal<string | null>(null);
  protected readonly opened = signal<string | null>(null);
  protected readonly selected = computed(() => this.items().find((row) => row.id === this.opened()) ?? null);

  private readonly orgId = computed(() => this.org().id);

  constructor() {
    effect(() => {
      this.orgId();
      this.refresh();
      untracked(() => void this.reload());
    });
    inject(DestroyRef).onDestroy(() => this.stopPolling());
  }

  protected reload(): Promise<void> {
    this.loading.set(true);
    return this.load();
  }

  protected when(value: string): string {
    return safeDate(value, 'd/MM/y, HH:mm', this.locale);
  }

  protected noteOf(row: OrgDelivery): string {
    const progress = progressKeyOf(row);
    if (progress) return this.label(progress, { processed: row.package?.processed ?? 0, total: row.package?.total ?? 0 });
    if (row.error && row.state === 'failed') return this.label(`deliv.error.${row.error}`);
    const omitted = row.package?.omitted.length ?? 0;
    if (row.state === 'sent' && omitted > 0) return this.label(omitted === 1 ? 'deliv.detail.omittedOne' : 'deliv.detail.omitted', { n: omitted });
    return '';
  }

  protected linkOf(row: OrgDelivery): string {
    const item = row.package;
    if (!item?.expiresAt || (row.state !== 'sent' && !(row.state === 'failed' && canRevoke(row)))) return '—';
    const date = safeDate(item.expiresAt, 'dd/MM/y', this.locale);
    return this.label(item.expired ? 'deliv.link.expired' : 'deliv.link.until', { date });
  }

  protected retry(row: OrgDelivery): Promise<void> {
    return this.act(row, this.api.retry(this.org().id, row.id), () => 'deliv.retried');
  }

  protected async revoke(row: OrgDelivery): Promise<void> {
    const kind = row.state === 'preparing' ? 'cancel' : 'revoke';
    const accepted = await this.dialogs.confirm({
      intent: 'danger',
      icon: 'triangleAlert',
      title: `deliv.${kind}.title`,
      message: `deliv.${kind}.message`,
      confirmLabel: `deliv.${kind}.confirm`,
      cancelLabel: `deliv.${kind}.keep`,
    });
    if (!accepted) return;
    await this.act(row, this.api.revoke(this.org().id, row.id), (next) =>
      kind === 'cancel' && next.sentAt ? 'deliv.cancel.tooLate' : `deliv.${kind}.done`,
    );
  }

  private async act(row: OrgDelivery, request: Observable<OrgDelivery>, doneKey: (next: OrgDelivery) => string): Promise<void> {
    if (this.working()) return;
    this.working.set(row.id);
    this.latest.start();
    this.stopPolling();
    try {
      const next = await firstValueFrom(request);
      this.items.update((rows) => rows.map((item) => (item.id === next.id ? next : item)));
      this.notify.success(this.label(doneKey(next)));
      this.schedule();
    } catch (error) {
      const code = errorCodeOf(error);
      this.notify.error(this.label(code && ACTION_ERRORS.includes(code) ? `deliv.actionError.${code}` : 'deliv.actionError.generic'));
      void this.load();
    } finally {
      this.working.set(null);
    }
  }

  private async load(): Promise<void> {
    const current = this.latest.start();
    this.stopPolling();
    try {
      const rows = await firstValueFrom(this.api.history(this.org().id));
      if (!current()) return;
      this.items.set(rows);
      this.error.set(false);
    } catch {
      if (!current()) return;
      this.error.set(this.loading());
    } finally {
      if (current()) {
        this.loading.set(false);
        this.schedule();
      }
    }
  }

  private schedule(): void {
    this.stopPolling();
    if (!this.error() && this.items().some(isDeliveryOpen)) {
      this.timer = setTimeout(() => void this.load(), DELIVERY_POLL_MS);
    }
  }

  private stopPolling(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private label(key: string, params?: Record<string, unknown>): string {
    return this.translate.instant(key, params) as string;
  }
}
