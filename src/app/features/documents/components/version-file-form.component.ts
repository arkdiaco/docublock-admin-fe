import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonComponent } from '../../../shared/ui/button.component';
import { FieldComponent } from '../../../shared/ui/field.component';
import { IconComponent } from '../../../shared/ui/icon.component';
import { ModalShellComponent } from '../../../shared/ui/modal-shell.component';
import type { DocumentVersion } from '../data/documents.models';
import { reasonReady } from '../data/reason';
import { sizeText } from '../data/signer-view';

export interface VersionFileRequest {
  file: File;
  reason: string;
}

const isPdfFile = (file: File): boolean =>
  file.type === 'application/pdf' || (file.type === '' && /\.pdf$/i.test(file.name));

@Component({
  selector: 'dba-version-file-form',
  imports: [TranslatePipe, ButtonComponent, FieldComponent, IconComponent, ModalShellComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <db-modal-shell
      icon="uploadCloud"
      [title]="'docs.versionFile.title' | translate: { index: version().index }"
      [subtitle]="documentName()"
      confirmLabel="docs.versionFile.confirm"
      [confirmDisabled]="!valid()"
      [busy]="busy()"
      [maxWidth]="560"
      (confirmed)="submit()"
      (dismissed)="dismissed.emit()"
    >
      <div class="form">
        <p class="form__note--top">{{ 'docs.versionFile.lead' | translate }}</p>
        <div class="form__summary">
          <span>{{ 'docs.versionFile.kept' | translate }}</span>
          <span>{{
            current()
              ? ('docs.versionFile.current' | translate)
              : ('docs.versionFile.older' | translate: { current: currentIndex() })
          }}</span>
        </div>
        <div class="form__control">
          <span class="form__label">{{ 'docs.versionFile.pickLabel' | translate }}</span>
          <input
            #picker
            type="file"
            class="vf__input"
            accept="application/pdf,.pdf"
            [attr.aria-label]="'docs.versionFile.pickLabel' | translate"
            (change)="pick($event)"
          />
          <div class="vf__pick">
            <button dba-button variant="secondary" [disabled]="busy()" (click)="picker.click()">
              <db-icon name="uploadCloud" [size]="15" />
              {{ (file() ? 'docs.versionFile.change' : 'docs.versionFile.pick') | translate }}
            </button>
            @if (file(); as chosen) {
              <span class="vf__name" [attr.title]="chosen.name">{{ chosen.name }}</span>
              <span class="vf__size">{{ size() }}</span>
            } @else {
              <span class="vf__empty">{{ 'docs.versionFile.empty' | translate }}</span>
            }
          </div>
          @if (wrongType()) {
            <p class="vf__error" role="alert">
              {{ 'docs.error.NO_ES_PDF' | translate: { filename: wrongType() } }}
            </p>
          }
        </div>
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
  styleUrls: ['../../../shared/ui/modal-form.scss'],
  styles: `
    .vf__input {
      display: none;
    }

    .vf__pick {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }

    .vf__name {
      min-width: 0;
      overflow: hidden;
      font-weight: 600;
      color: var(--dba-text);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .vf__size,
    .vf__empty {
      flex: none;
      color: var(--dba-text-muted);
    }

    .vf__error {
      margin: 0;
      color: var(--dba-state-suspended-fg);
    }
  `,
})
export class VersionFileFormComponent {
  readonly version = input.required<DocumentVersion>();
  readonly documentName = input('');
  readonly current = input(false);
  readonly currentIndex = input<number | null>(null);
  readonly busy = input(false);
  readonly submitted = output<VersionFileRequest>();
  readonly dismissed = output<void>();

  protected readonly reason = signal('');
  protected readonly file = signal<File | null>(null);
  protected readonly wrongType = signal('');

  protected readonly size = computed(() => sizeText(this.file()?.size));
  protected readonly valid = computed(
    () => this.file() !== null && reasonReady(this.reason()) && !this.busy(),
  );

  protected pick(event: Event): void {
    const field = event.target as HTMLInputElement;
    const chosen = field.files?.[0];
    field.value = '';
    if (!chosen) return;
    if (!isPdfFile(chosen)) {
      this.wrongType.set(chosen.name);
      this.file.set(null);
      return;
    }
    this.wrongType.set('');
    this.file.set(chosen);
  }

  protected submit(): void {
    const file = this.file();
    if (file && this.valid()) this.submitted.emit({ file, reason: this.reason().trim() });
  }
}
