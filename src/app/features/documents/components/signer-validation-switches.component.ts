import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { ToggleSwitch } from 'primeng/toggleswitch';
import type { EnabledValidations, SignerFeature } from '../data/documents.models';
import { NO_FEATURES } from '../data/signer-addition';
import {
  IDENTITY_FEATURES,
  VALIDATION_FEATURES,
  isLocked,
  registryCostOf,
  type FeatureValues,
} from '../data/signer-changes';

const INVERTED: ReadonlySet<SignerFeature> = new Set(['skipEmail']);

@Component({
  selector: 'dba-signer-validation-switches',
  imports: [TranslatePipe, FormsModule, ToggleSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="form">
      @for (group of groups(); track group.titleKey) {
        <h3 class="dba-eyebrow form__section">{{ group.titleKey | translate }}</h3>
        @for (row of group.rows; track row.feature) {
          <div class="form__switch">
            <p-toggleswitch
              [inputId]="'val-' + row.feature"
              [ngModel]="row.on"
              [disabled]="row.locked"
              (ngModelChange)="set(row.feature, $event)"
            />
            <span class="form__switchCopy">
              <label class="form__label" [for]="'val-' + row.feature">{{
                'docs.feat.' + row.feature | translate
              }}</label>
              <span class="dba-meta">{{
                (row.locked ? 'docs.feat.notEnabled' : 'docs.feat.hint.' + row.feature) | translate
              }}</span>
            </span>
          </div>
        }
      }
      @if (registryCost(); as cost) {
        <p class="notice" role="note">{{ cost.key | translate: cost.params }}</p>
      }
    </div>
  `,
  styleUrls: ['../../../shared/ui/modal-form.scss', '../../../shared/ui/confirm-notice.scss'],
  styles: `
    .form__switch p-toggleswitch {
      flex-shrink: 0;
    }
  `,
})
export class SignerValidationSwitchesComponent {
  readonly enabled = input.required<EnabledValidations>();
  readonly values = model.required<FeatureValues>();

  protected readonly groups = computed(() => [
    { titleKey: 'docs.feat.validations', rows: this.rowsOf(VALIDATION_FEATURES) },
    { titleKey: 'docs.feat.identity', rows: this.rowsOf(IDENTITY_FEATURES) },
  ]);
  protected readonly registryCost = computed(() =>
    this.values().checkDataRegistry ? registryCostOf(this.enabled().registryCredits) : null,
  );

  protected set(feature: SignerFeature, shown: boolean): void {
    const value = INVERTED.has(feature) ? !shown : shown;
    this.values.update((current) => ({ ...current, [feature]: value }));
  }

  private rowsOf(features: readonly SignerFeature[]) {
    const values = this.values();
    const enabled = this.enabled();
    return features.map((feature) => ({
      feature,
      on: INVERTED.has(feature) ? !values[feature] : values[feature],
      locked: isLocked(feature, NO_FEATURES, enabled),
    }));
  }
}
