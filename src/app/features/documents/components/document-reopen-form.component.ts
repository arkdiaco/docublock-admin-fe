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
import { reopenPreviewOf, reopenWarningsOf } from '../data/document-reopen';
import type { PlatformDocumentDetail } from '../data/documents.models';
import { reasonReady } from '../data/reason';
import { namesOf, signersOf, type NoticeRequest } from '../data/turn-changes';

@Component({
  selector: 'dba-document-reopen-form',
  imports: [TranslatePipe, FormsModule, ToggleSwitch, FieldComponent, ModalShellComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <db-modal-shell
      icon="undo"
      [title]="'docs.reopen.title' | translate"
      [subtitle]="document().name"
      confirmLabel="docs.reopen.confirm"
      [confirmDisabled]="!valid() || waiting()"
      [busy]="busy()"
      [note]="waiting() && !busy() ? 'docs.act.waiting' : ''"
      [maxWidth]="560"
      (confirmed)="submit()"
      (dismissed)="dismissed.emit()"
    >
      <div class="form">
        <div class="form__summary">
          @if (preview().rejection; as rejection) {
            <span>{{
              (rejection.by ? 'docs.reopen.who' : 'docs.reopen.whoUnknown')
                | translate: { name: rejection.by }
            }}</span>
            @if (rejection.at) {
              <span class="dba-meta">{{
                'docs.reopen.when' | translate: { date: stamp(rejection.at) }
              }}</span>
            }
            @if (rejection.reason) {
              <span>{{ 'docs.reopen.why' | translate: { reason: rejection.reason } }}</span>
            }
          }
          <span>{{
            'docs.reopen.kept.' + preview().target
              | translate: { signed: preview().signed, total: preview().total }
          }}</span>
        </div>
        @if (names()) {
          <div class="form__switch">
            <p-toggleswitch
              inputId="reopen-notify"
              [ngModel]="notify()"
              (ngModelChange)="notify.set($event)"
            />
            <span class="form__switchCopy">
              <label class="form__label" for="reopen-notify">{{
                'docs.reopen.notify.label' | translate
              }}</label>
              <span class="dba-meta">{{
                'docs.reopen.notify.hint' | translate: { names: names() }
              }}</span>
            </span>
          </div>
        }
        @for (warning of warnings(); track warning.key) {
          <p class="notice" role="note">{{ warning.key | translate: warning.params }}</p>
        }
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
export class DocumentReopenFormComponent {
  private readonly locale = inject(LOCALE_ID);
  private readonly now = new Date();

  readonly document = input.required<PlatformDocumentDetail>();
  readonly busy = input(false);
  readonly waiting = input(false);
  readonly submitted = output<NoticeRequest>();
  readonly dismissed = output<void>();

  protected readonly reason = signal('');
  protected readonly notify = signal(false);

  protected readonly preview = computed(() => reopenPreviewOf(this.document()));
  protected readonly names = computed(() =>
    namesOf(signersOf(this.document(), this.preview().invitable)),
  );
  protected readonly warnings = computed(() =>
    reopenWarningsOf(this.document(), this.notify(), this.now, (iso) => this.stamp(iso)),
  );
  protected readonly valid = computed(() => reasonReady(this.reason()));

  protected stamp(iso: string): string {
    return safeDate(iso, 'd/MM/y HH:mm', this.locale);
  }

  protected submit(): void {
    const reason = this.reason().trim();
    if (this.valid() && !this.busy() && !this.waiting())
      this.submitted.emit({ reason, notify: this.notify() && this.preview().invitable.length > 0 });
  }
}
