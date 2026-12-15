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
  SignerFeature,
} from '../data/documents.models';
import { reasonReady } from '../data/reason';
import {
  NO_FEATURES,
  additionSummaryOf,
  additionValidationsOf,
  additionWarningsOf,
  turnChoicesOf,
} from '../data/signer-addition';
import {
  IDENTITY_FEATURES,
  VALIDATION_FEATURES,
  isLocked,
  registryCostOf,
  type FeatureValues,
} from '../data/signer-changes';
import { SignerCandidatePickerComponent } from './signer-candidate-picker.component';

export interface SignerAdditionRequest {
  name: string;
  addition: SignerAddition;
}

const INVERTED: ReadonlySet<SignerFeature> = new Set(['skipEmail']);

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

        @for (group of groups(); track group.titleKey) {
          <h3 class="dba-eyebrow form__section">{{ group.titleKey | translate }}</h3>
          @for (row of group.rows; track row.feature) {
            <div class="form__switch">
              <p-toggleswitch
                [inputId]="'add-' + row.feature"
                [ngModel]="row.on"
                [disabled]="row.locked"
                (ngModelChange)="set(row.feature, $event)"
              />
              <span class="form__switchCopy">
                <label class="form__label" [for]="'add-' + row.feature">{{
                  'docs.feat.' + row.feature | translate
                }}</label>
                <span class="dba-meta">{{
                  (row.locked ? 'docs.feat.notEnabled' : 'docs.feat.hint.' + row.feature)
                    | translate
                }}</span>
              </span>
            </div>
          }
        }
        @if (registryCost(); as cost) {
          <p class="notice" role="note">{{ cost.key | translate: cost.params }}</p>
        }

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
  private readonly features = signal<FeatureValues>({ ...NO_FEATURES });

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
  protected readonly groups = computed(() => [
    { titleKey: 'docs.feat.validations', rows: this.rowsOf(VALIDATION_FEATURES) },
    { titleKey: 'docs.feat.identity', rows: this.rowsOf(IDENTITY_FEATURES) },
  ]);
  protected readonly registryCost = computed(() =>
    this.features().checkDataRegistry
      ? registryCostOf(this.document().enabledValidations.registryCredits)
      : null,
  );
  protected readonly valid = computed(() => !!this.candidate() && reasonReady(this.reason()));

  protected set(feature: SignerFeature, shown: boolean): void {
    const value = INVERTED.has(feature) ? !shown : shown;
    this.features.update((current) => ({ ...current, [feature]: value }));
  }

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

  private rowsOf(features: readonly SignerFeature[]) {
    const values = this.features();
    const enabled = this.document().enabledValidations;
    return features.map((feature) => ({
      feature,
      on: INVERTED.has(feature) ? !values[feature] : values[feature],
      locked: isLocked(feature, NO_FEATURES, enabled),
    }));
  }
}
