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
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Select } from 'primeng/select';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { safeDate } from '../../../shared/i18n/safe-date';
import { FieldComponent } from '../../../shared/ui/field.component';
import { ModalShellComponent } from '../../../shared/ui/modal-shell.component';
import type {
  PlatformDocumentDetail,
  SignerAddition,
  SignerCandidate,
} from '../data/documents.models';
import { reasonReady } from '../data/reason';
import {
  NO_FEATURES,
  additionSummaryOf,
  additionValidationsOf,
  additionWarningsOf,
  turnChoicesOf,
} from '../data/signer-addition';
import type { FeatureValues } from '../data/signer-changes';
import { SignerCandidatePickerComponent } from './signer-candidate-picker.component';
import { SignerValidationSwitchesComponent } from './signer-validation-switches.component';

export interface SignerAdditionRequest {
  name: string;
  addition: SignerAddition;
}

@Component({
  selector: 'dba-signer-add-form',
  imports: [
    TranslatePipe,
    FormsModule,
    Select,
    ToggleSwitch,
    FieldComponent,
    ModalShellComponent,
    SignerCandidatePickerComponent,
    SignerValidationSwitchesComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <db-modal-shell
      icon="userRound"
      [title]="'docs.addSigner.title' | translate"
      [subtitle]="document().name"
      confirmLabel="docs.addSigner.confirm"
      [confirmDisabled]="!valid() || waiting()"
      [busy]="busy()"
      [note]="waiting() && !busy() ? 'docs.act.waiting' : ''"
      [maxWidth]="560"
      (confirmed)="submit()"
      (dismissed)="dismissed.emit()"
    >
      <div class="form">
        <p class="form__note--top">{{ 'docs.addSigner.lead' | translate }}</p>

        <div class="form__control">
          <label class="form__label" for="add-signer-who">{{
            'docs.addSigner.who' | translate
          }}</label>
          <dba-signer-candidate-picker
            inputId="add-signer-who"
            [document]="document()"
            (picked)="candidate.set($event)"
          />
        </div>

        <div class="form__control">
          <label class="form__label" for="add-signer-when">{{
            'docs.addSigner.when' | translate
          }}</label>
          <p-select
            inputId="add-signer-when"
            [options]="turnOptions()"
            optionLabel="label"
            optionValue="value"
            [ngModel]="choice().value"
            (ngModelChange)="turn.set($event)"
            appendTo="body"
            styleClass="form__select"
          />
        </div>
        <div class="form__summary">
          @for (line of summary(); track line.key) {
            <span>{{ line.key | translate: line.params }}</span>
          }
        </div>

        @if (choice().kind === 'now') {
          <div class="form__switch">
            <p-toggleswitch
              inputId="add-signer-notify"
              [ngModel]="notify()"
              (ngModelChange)="notify.set($event)"
            />
            <span class="form__switchCopy">
              <label class="form__label" for="add-signer-notify">{{
                'docs.addSigner.notify.label' | translate
              }}</label>
              <span class="dba-meta">{{ 'docs.addSigner.notify.hint' | translate }}</span>
            </span>
          </div>
        }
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
export class SignerAddFormComponent {
  private readonly locale = inject(LOCALE_ID);
  private readonly translate = inject(TranslateService);
  private readonly now = new Date();

  readonly document = input.required<PlatformDocumentDetail>();
  readonly busy = input(false);
  readonly waiting = input(false);
  readonly submitted = output<SignerAdditionRequest>();
  readonly dismissed = output<void>();

  protected readonly candidate = signal<SignerCandidate | null>(null);
  protected readonly turn = signal<string | null>(null);
  protected readonly notify = signal(true);
  protected readonly role = signal('');
  protected readonly reason = signal('');
  protected readonly features = signal<FeatureValues>({ ...NO_FEATURES });

  private readonly choices = computed(() => turnChoicesOf(this.document()));
  protected readonly choice = computed(
    () => this.choices().find((item) => item.value === this.turn()) ?? this.choices()[0],
  );
  protected readonly turnOptions = computed(() =>
    this.choices().map((item) => ({
      value: item.value,
      label: this.translate.instant(`docs.addSigner.choice.${item.kind}`, {
        order: item.order,
        names: item.names,
      }) as string,
    })),
  );
  protected readonly summary = computed(() => additionSummaryOf(this.document(), this.choice()));
  protected readonly warnings = computed(() => {
    const candidate = this.candidate();
    if (!candidate) return [];
    return additionWarningsOf(
      this.document(),
      candidate,
      this.choice(),
      this.notify(),
      this.now,
      (iso) => safeDate(iso, 'd/MM/y HH:mm', this.locale),
    );
  });
  protected readonly valid = computed(() => !!this.candidate() && reasonReady(this.reason()));

  protected submit(): void {
    const candidate = this.candidate();
    if (!candidate || !this.valid() || this.busy() || this.waiting()) return;
    const { kind, atTurn } = this.choice();
    const typeSign = this.role().trim();
    this.submitted.emit({
      name: candidate.name,
      addition: {
        signerId: candidate.id,
        ...(atTurn === undefined ? {} : { atTurn }),
        ...(typeSign ? { typeSign } : {}),
        ...additionValidationsOf(this.features()),
        notify: kind === 'now' && this.notify(),
        reason: this.reason().trim(),
      },
    });
  }
}
