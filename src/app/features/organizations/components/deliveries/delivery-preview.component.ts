import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'dba-delivery-preview',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="preview">
      <p class="dba-eyebrow">{{ 'deliv.preview.title' | translate }}</p>
      <div class="mail" aria-hidden="true">
        <div class="mail__head">
          <span class="mail__eyebrow">{{ 'deliv.preview.eyebrow' | translate }}</span>
          <span class="mail__title">{{ subject() || ('deliv.preview.noSubject' | translate) }}</span>
        </div>
        <div class="mail__body">
          <p class="mail__hello">{{ 'deliv.preview.hello' | translate: { name: clientName() } }}</p>
          <p class="mail__text" [class.mail__text--empty]="!message()">
            {{ message() || ('deliv.preview.noMessage' | translate) }}
          </p>
          <span class="mail__button">{{ 'deliv.preview.button' | translate }}</span>
        </div>
      </div>
      <p class="preview__note">{{ 'deliv.preview.note' | translate }}</p>
    </div>
  `,
  styles: `
    .preview {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 16px;
      border: 1px solid var(--dba-border-card);
      border-radius: var(--dba-radius-panel);
      background: var(--dba-surface-head);
    }

    .preview p {
      margin: 0;
    }

    .mail {
      overflow: hidden;
      border: 1px solid var(--dba-border-card);
      border-radius: var(--dba-radius-panel);
      background: var(--dba-surface);
    }

    .mail__head {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 18px 16px;
      background: var(--dba-violet-700);
      color: var(--dba-surface);
      text-align: center;
    }

    .mail__eyebrow {
      font-size: var(--dba-text-meta);
      opacity: 0.85;
    }

    .mail__title {
      font-size: var(--dba-text-body);
      font-weight: 600;
      overflow-wrap: anywhere;
    }

    .mail__body {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 16px;
    }

    .mail__hello {
      font-weight: 600;
      color: var(--dba-ink);
      overflow-wrap: anywhere;
    }

    .mail__text {
      max-height: 240px;
      overflow: auto;
      white-space: pre-line;
      overflow-wrap: anywhere;
      font-size: var(--dba-text-cell);
      line-height: 1.55;
      color: var(--dba-text);
    }

    .mail__text--empty {
      color: var(--dba-text-muted);
      font-style: italic;
    }

    .mail__button {
      align-self: center;
      padding: 8px 18px;
      border-radius: var(--dba-radius-control);
      background: var(--dba-violet-500);
      color: var(--dba-surface);
      font-size: var(--dba-text-cell);
      font-weight: 600;
    }

    .preview__note {
      font-size: var(--dba-text-meta);
      line-height: 1.45;
      color: var(--dba-text-muted);
    }
  `,
})
export class DeliveryPreviewComponent {
  readonly clientName = input.required<string>();
  readonly subject = input('');
  readonly message = input('');
}
