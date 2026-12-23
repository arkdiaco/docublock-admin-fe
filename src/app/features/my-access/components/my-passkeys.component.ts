import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import {
  PasskeyCeremony,
  isCeremonyCancelled,
  isDeviceUnable,
  isPasskeyAlreadyHere,
} from '../../../core/auth/passkey-ceremony.service';
import { DialogService } from '../../../core/ui/dialog.service';
import { NotificationService } from '../../../core/ui/notification.service';
import { deviceLabel } from '../../../shared/domain/device-label';
import { PendingAction } from '../../../shared/domain/pending-action';
import { errorCodeOf, errorStatusOf } from '../../../shared/http/error-code';
import { safeDate } from '../../../shared/i18n/safe-date';
import { ButtonComponent } from '../../../shared/ui/button.component';
import { DataTableComponent, type DataColumn } from '../../../shared/ui/data-table.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { SectionLoaderComponent } from '../../../shared/ui/section-loader.component';
import { MyAccessApi, type MyPasskey } from '../data/my-access.api';

const COLUMNS: readonly DataColumn[] = [
  { key: 'device', labelKey: 'mine.passkeys.col.device', width: 'minmax(0, 2fr)' },
  { key: 'created', labelKey: 'mine.passkeys.col.created', width: '150px' },
  { key: 'used', labelKey: 'mine.passkeys.col.used', width: '150px' },
  { key: 'action', width: '130px', align: 'end' },
];

const DATE = 'd/MM/y, HH:mm';
const DEVICE_NAME_LIMIT = 120;
const ADDING = 'add';

interface Notice {
  kind: 'info' | 'error';
  key: string;
}

const info = (key: string): Notice => ({ kind: 'info', key: `mine.passkeys.notice.${key}` });
const failure = (key: string): Notice => ({ kind: 'error', key: `mine.passkeys.error.${key}` });

const addNoticeOf = (error: unknown): Notice => {
  if (isCeremonyCancelled(error)) return info('cancelled');
  if (isPasskeyAlreadyHere(error) || errorStatusOf(error) === 409) return info('duplicated');
  if (isDeviceUnable(error)) return failure('device');
  if (errorStatusOf(error) === 429) return failure('rateLimited');
  const code = errorCodeOf(error);
  if (code === 'PASSKEY_NO_REGISTRADA') return failure('notConfirmed');
  if (code === 'PASSKEY_NO_DISPONIBLE') return failure('off');
  return failure('add');
};

interface PasskeyRow {
  credentialId: string;
  device: string | null;
  created: string;
  used: string | null;
}

@Component({
  selector: 'dba-my-passkeys',
  imports: [
    TranslatePipe,
    ButtonComponent,
    DataTableComponent,
    EmptyStateComponent,
    SectionLoaderComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[hidden]': '!visible()' },
  template: `
    @if (visible()) {
      <section class="keys">
        <header class="keys__head">
          <div class="keys__intro">
            <h2 class="dba-panel">{{ 'mine.passkeys.title' | translate }}</h2>
            <p class="dba-meta keys__lead">
              {{ (canAdd ? 'mine.passkeys.lead' : 'mine.passkeys.unsupported') | translate }}
            </p>
          </div>
          @if (canAdd && !loading() && !error()) {
            <button
              dba-button
              class="keys__add"
              [busy]="pending.key() === adding"
              [disabled]="!!pending.key()"
              (click)="add()"
            >
              {{ 'mine.passkeys.add' | translate }}
            </button>
          }
        </header>
        @if (loading()) {
          <db-section-loader [label]="'mine.passkeys.loading' | translate" />
        } @else if (error()) {
          <div class="keys__panel">
            <dba-empty-state titleKey="mine.passkeys.errorTitle" leadKey="mine.errorLead" />
            <button dba-button variant="secondary" (click)="retry()">
              {{ 'common.retry' | translate }}
            </button>
          </div>
        } @else if (rows().length === 0) {
          <div class="keys__panel">
            <dba-empty-state
              titleKey="mine.passkeys.emptyTitle"
              [leadKey]="canAdd ? 'mine.passkeys.emptyLead' : ''"
            />
          </div>
        } @else {
          <dba-data-table
            [columns]="columns"
            [label]="'mine.passkeys.title' | translate"
            minWidth="680px"
          >
            @for (row of rows(); track row.credentialId) {
              <div class="dba-tr">
                <span class="dba-td keys__device" [title]="row.device || ''">{{
                  row.device || ('mine.passkeys.unknownDevice' | translate)
                }}</span>
                <span class="dba-td dba-mono keys__small">{{ row.created }}</span>
                <span class="dba-td keys__small" [class.dba-mono]="row.used">{{
                  row.used || ('mine.passkeys.neverUsed' | translate)
                }}</span>
                <span class="dba-td dba-td--end">
                  <button
                    dba-button
                    variant="secondary"
                    [busy]="pending.key() === row.credentialId"
                    [disabled]="!!pending.key()"
                    (click)="remove(row)"
                  >
                    {{ 'mine.passkeys.remove' | translate }}
                  </button>
                </span>
              </div>
            }
          </dba-data-table>
        }
      </section>
    }
  `,
  styles: `
    .keys {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .keys__head {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 12px 24px;
      flex-wrap: wrap;
    }

    .keys__intro {
      display: flex;
      flex: 1 1 320px;
      flex-direction: column;
      gap: 10px;
    }

    .keys__lead {
      margin: 0;
    }

    .keys__device {
      overflow: hidden;
      font-size: var(--dba-text-cell);
      color: var(--dba-ink);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .keys__small {
      font-size: var(--dba-text-small);
      color: var(--dba-text);
    }

    .keys__panel {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      padding: 20px;
      border: 1px solid var(--dba-border-card);
      border-radius: var(--dba-radius-panel);
      background: var(--dba-surface);
    }
  `,
})
export class MyPasskeysComponent {
  private readonly api = inject(MyAccessApi);
  private readonly ceremony = inject(PasskeyCeremony);
  private readonly dialogs = inject(DialogService);
  private readonly notify = inject(NotificationService);
  private readonly translate = inject(TranslateService);
  private readonly locale = inject(LOCALE_ID);

  protected readonly columns = COLUMNS;
  protected readonly adding = ADDING;
  protected readonly canAdd = this.ceremony.supported();
  protected readonly pending = new PendingAction();
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly visible = signal(true);
  private readonly items = signal<MyPasskey[]>([]);

  protected readonly rows = computed<PasskeyRow[]>(() =>
    this.items().map((item) => ({
      credentialId: item.credentialId,
      device: item.deviceName,
      created: safeDate(item.createdAt, DATE, this.locale),
      used: item.lastUsedAt ? safeDate(item.lastUsedAt, DATE, this.locale) : null,
    })),
  );

  constructor() {
    void this.load();
  }

  protected retry(): void {
    this.loading.set(true);
    void this.load();
  }

  protected async add(): Promise<void> {
    if (this.pending.key()) return;
    await this.pending.run(ADDING, async () => {
      try {
        await this.enroll();
        this.notify.success(this.label('mine.passkeys.added'));
      } catch (error) {
        const { kind, key } = addNoticeOf(error);
        this.notify[kind](this.label(key));
        return;
      }
      await this.load();
    });
  }

  protected async remove(row: PasskeyRow): Promise<void> {
    const ok = await this.dialogs.confirm({
      intent: 'warn',
      icon: 'lock',
      title: 'mine.passkeys.removeTitle',
      message: 'mine.passkeys.removeMessage',
      params: { device: row.device || this.label('mine.passkeys.unknownDevice') },
      confirmLabel: 'mine.passkeys.remove',
    });
    if (!ok) return;
    await this.pending.run(row.credentialId, async () => {
      try {
        await firstValueFrom(this.api.removePasskey(row.credentialId));
        this.notify.success(this.label('mine.passkeys.removed'));
      } catch (error) {
        if (errorCodeOf(error) !== 'PASSKEY_NO_EXISTE') {
          this.notify.error(this.label('mine.passkeys.error.remove'));
          return;
        }
        this.notify.info(this.label('mine.passkeys.notice.gone'));
      }
      await this.load();
    });
  }

  private async enroll(): Promise<void> {
    const options = await firstValueFrom(this.api.passkeyChallenge());
    const response = await this.ceremony.register(options);
    await firstValueFrom(
      this.api.savePasskey({
        challenge: options.challenge,
        response,
        deviceName: (deviceLabel(navigator.userAgent) ?? '').slice(0, DEVICE_NAME_LIMIT),
      }),
    );
  }

  private async load(): Promise<void> {
    this.error.set(false);
    try {
      const { enabled, items } = await firstValueFrom(this.api.passkeys());
      this.visible.set(enabled);
      this.items.set(items);
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  private label(key: string): string {
    return this.translate.instant(key) as string;
  }
}
