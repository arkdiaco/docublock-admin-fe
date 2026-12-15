import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { safeDate } from '../../../shared/i18n/safe-date';
import { FieldComponent } from '../../../shared/ui/field.component';
import { ModalShellComponent } from '../../../shared/ui/modal-shell.component';
import { returnSummaryOf, returnWarningsOf } from '../data/document-return';
import type {
  DocumentReturn,
  PlatformDocumentDetail,
  SignerCandidate,
} from '../data/documents.models';
import { reasonReady } from '../data/reason';
import { NO_FEATURES, additionValidationsOf } from '../data/signer-addition';
import type { FeatureValues } from '../data/signer-changes';
import { SignerCandidatePickerComponent } from './signer-candidate-picker.component';
import { SignerValidationSwitchesComponent } from './signer-validation-switches.component';

export interface DocumentReturnRequest {
  name: string;
  change: DocumentReturn;
}

@Component({
  selector: 'dba-document-return-form',
  imports: [
    TranslatePipe,
    FormsModule,
    ToggleSwitch,
    FieldComponent,
    ModalShellComponent,
    SignerCandidatePickerComponent,
    SignerValidationSwitchesComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <db-modal-shell
      icon="undo"
      [title]="'docs.return.title' | translate"
      [subtitle]="document().name"
      confirmLabel="docs.return.confirm"
      [confirmDisabled]="!valid() || waiting()"
      [busy]="busy()"
      [note]="waiting() && !busy() ? 'docs.act.waiting' : ''"
      [maxWidth]="560"
      (confirmed)="submit()"
      (dismissed)="dismissed.emit()"
    >
      <div class="form">
        <p class="form__note--top">{{ 'docs.return.lead' | translate }}</p>
        <div class="form__summary">
          @for (line of summary(); track line.key) {
            <span>{{ line.key | translate: line.params }}</span>
          }
        </div>

        <div class="form__control">
          <label class="form__label" for="return-who">{{ 'docs.return.who' | translate }}</label>
          <dba-signer-candidate-picker
            inputId="return-who"
            [document]="document()"
            (picked)="candidate.set($event)"
          />
        </div>
        <div class="form__switch">
          <p-toggleswitch
            inputId="return-notify"
            [ngModel]="notify()"
            (ngModelChange)="notify.set($event)"
          />
          <span class="form__switchCopy">
            <label class="form__label" for="return-notify">{{
              'docs.return.notify' | translate
            }}</label>
            <span class="dba-meta">{{ 'docs.addSigner.notify.hint' | translate }}</span>
          </span>
        </div>
        @for (warning of warnings(); track warning.key) {
          <p class="notice" role="note">{{ warning.key | translate: warning.params }}</p>
        }

        <dba-signer-validation-switches
          [enabled]="document().enabledValidations"
          [(values)]="features"
        />

        <dba-field
          label="docs.addSigner.role"
          placeholder="docs.addSigner.rolePlaceholder"
          [maxlength]="80"
          [(value)]="role"
        />
        <dba-field
          label="docs.act.reasonLabel"
          placeholder="docs.act.reasonPlaceholder"
          hint="docs.act.reasonMin"
          [maxlength]="500"
          [(value)]="reason"
        />
      </div>
    </db-modal-shell>
  `,
  styleUrls: ['../../../shared/ui/modal-form.scss', '../../../shared/ui/confirm-notice.scss'],
  styles: `
    .form__switch p-toggleswitch {
      flex-shrink: 0;
    }
  `,
})
export class DocumentReturnFormComponent {
  private readonly locale = inject(LOCALE_ID);
  private readonly now = new Date();

  readonly document = input.required<PlatformDocumentDetail>();
  readonly busy = input(false);
  readonly waiting = input(false);
  readonly submitted = output<DocumentReturnRequest>();
  readonly dismissed = output<void>();

  protected readonly candidate = signal<SignerCandidate | null>(null);
  protected readonly notify = signal(true);
  protected readonly role = signal('');
  protected readonly reason = signal('');
  protected readonly features = signal<FeatureValues>({ ...NO_FEATURES });

  protected readonly summary = computed(() => returnSummaryOf(this.document()));
  protected readonly warnings = computed(() =>
    returnWarningsOf(this.document(), this.candidate(), this.notify(), this.now, (iso) =>
      safeDate(iso, 'd/MM/y HH:mm', this.locale),
    ),
  );
  protected readonly valid = computed(() => !!this.candidate() && reasonReady(this.reason()));

  protected submit(): void {
    const candidate = this.candidate();
    if (!candidate || !this.valid() || this.busy() || this.waiting()) return;
    const typeSign = this.role().trim();
    this.submitted.emit({
      name: candidate.name,
      change: {
        signerId: candidate.id,
        ...(typeSign ? { typeSign } : {}),
        ...additionValidationsOf(this.features()),
        notify: this.notify(),
        reason: this.reason().trim(),
      },
    });
  }
}
