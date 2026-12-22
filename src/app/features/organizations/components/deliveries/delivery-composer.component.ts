import {
  ChangeDetectionStrategy,
  Component,
  type OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { NotificationService } from '../../../../core/ui/notification.service';
import { errorCodeOf } from '../../../../shared/http/error-code';
import { FieldComponent } from '../../../../shared/ui/field.component';
import { ModalShellComponent } from '../../../../shared/ui/modal-shell.component';
import { TextAreaComponent } from '../../../../shared/ui/text-area.component';
import { DeliveriesApi } from '../../data/deliveries.api';
import type { DeliveryDraft, OrgDelivery } from '../../data/deliveries.models';
import {
  DELIVERY_MESSAGE_MAX,
  DELIVERY_RECIPIENTS_MAX,
  DELIVERY_SUBJECT_MAX,
  invalidRecipients,
  recipientsOf,
} from '../../data/deliveries-view';
import type { PlatformOrgDetail } from '../../data/organizations.models';
import { DeliveryPreviewComponent } from './delivery-preview.component';

const SEND_ERRORS = ['ORGANIZACION_SIN_DOCUMENTOS', 'ORGANIZACION_NO_ENCONTRADA'];

@Component({
  selector: 'dba-delivery-composer',
  imports: [TranslatePipe, ModalShellComponent, FieldComponent, TextAreaComponent, DeliveryPreviewComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <db-modal-shell
      icon="send"
      [title]="'deliv.compose.title' | translate"
      [subtitle]="org().businessName"
      confirmLabel="deliv.compose.send"
      [confirmDisabled]="!ready()"
      [busy]="sending()"
      [maxWidth]="940"
      (confirmed)="send()"
      (dismissed)="dismiss()"
    >
      <p class="compose__lead">{{ 'deliv.compose.lead' | translate }}</p>
      <div class="compose">
        <div class="compose__fields">
          <dba-field
            label="deliv.compose.to"
            placeholder="deliv.compose.toPlaceholder"
            hint="deliv.compose.toHint"
            inputmode="email"
            [error]="recipientsError()"
            [(value)]="to"
          />
          <dba-field label="deliv.compose.subject" [maxlength]="subjectMax" [(value)]="subject" />
          <dba-text-area
            label="deliv.compose.message"
            hint="deliv.compose.messageHint"
            [rows]="9"
            [maxlength]="messageMax"
            [(value)]="message"
          />
        </div>
        <dba-delivery-preview [clientName]="org().businessName" [subject]="subject().trim()" [message]="message().trim()" />
      </div>
      <p class="notice" role="note">{{ 'deliv.compose.notice' | translate }}</p>
    </db-modal-shell>
  `,
  styleUrls: ['../../../../shared/ui/confirm-notice.scss'],
  styles: `
    .compose {
      display: grid;
      grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
      gap: 20px;
      align-items: start;
    }

    .compose__lead {
      margin: 0;
      font-size: var(--dba-text-cell);
      line-height: 1.5;
      color: var(--dba-text);
    }

    .compose__fields {
      display: flex;
      flex-direction: column;
      gap: 14px;
      min-width: 0;
    }

    @media (max-width: 760px) {
      .compose {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class DeliveryComposerComponent implements OnInit {
  readonly org = input.required<PlatformOrgDetail>();
  readonly draft = input<DeliveryDraft | null>(null);
  readonly sent = output<OrgDelivery>();
  readonly dismissed = output<DeliveryDraft>();

  private readonly api = inject(DeliveriesApi);
  private readonly notify = inject(NotificationService);
  private readonly translate = inject(TranslateService);

  protected readonly subjectMax = DELIVERY_SUBJECT_MAX;
  protected readonly messageMax = DELIVERY_MESSAGE_MAX;
  protected readonly to = signal('');
  protected readonly subject = signal('');
  protected readonly message = signal('');
  protected readonly sending = signal(false);
  protected readonly recipients = computed(() => recipientsOf(this.to()));

  protected readonly recipientsError = computed(() => {
    const wrong = invalidRecipients(this.recipients());
    if (wrong.length > 0) return this.label('deliv.compose.wrongEmail', { emails: wrong.join(', ') });
    return this.recipients().length > DELIVERY_RECIPIENTS_MAX
      ? this.label('deliv.compose.tooMany', { max: DELIVERY_RECIPIENTS_MAX })
      : '';
  });

  protected readonly ready = computed(
    () => this.recipients().length > 0 && !this.recipientsError() && !!this.subject().trim() && !!this.message().trim(),
  );

  ngOnInit(): void {
    const draft = this.draft();
    this.to.set(draft?.to ?? this.org().email ?? '');
    this.subject.set(draft?.subject ?? this.label('deliv.compose.defaultSubject'));
    this.message.set(draft?.message ?? this.label('deliv.compose.defaultMessage', { name: this.org().businessName }));
  }

  protected dismiss(): void {
    if (this.sending()) return;
    this.dismissed.emit({ to: this.to(), subject: this.subject(), message: this.message() });
  }

  protected async send(): Promise<void> {
    if (!this.ready() || this.sending()) return;
    this.sending.set(true);
    try {
      const delivery = await firstValueFrom(
        this.api.send(this.org().id, {
          recipients: this.recipients(),
          subject: this.subject().trim(),
          message: this.message().trim(),
        }),
      );
      this.notify.success(this.label('deliv.compose.done'));
      this.sent.emit(delivery);
    } catch (error) {
      const code = errorCodeOf(error);
      this.notify.error(
        this.label(code && SEND_ERRORS.includes(code) ? `deliv.sendError.${code}` : 'deliv.sendError.generic'),
      );
    } finally {
      this.sending.set(false);
    }
  }

  private label(key: string, params?: Record<string, unknown>): string {
    return this.translate.instant(key, params) as string;
  }
}
