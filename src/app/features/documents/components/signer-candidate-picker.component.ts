import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { Select, type SelectFilterEvent } from 'primeng/select';
import { Subject, debounceTime, firstValueFrom } from 'rxjs';
import { LatestRequest } from '../../../shared/http/latest-request';
import { DocumentsApi } from '../data/documents.api';
import type { PlatformDocumentDetail, SignerCandidate } from '../data/documents.models';
import { CANDIDATE_MIN, candidateOptionsOf } from '../data/signer-addition';

const TYPING_PAUSE_MS = 250;

type SearchState = 'type' | 'searching' | 'none' | 'searchError';

@Component({
  selector: 'dba-signer-candidate-picker',
  imports: [TranslatePipe, FormsModule, Select],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p-select
      [inputId]="inputId()"
      [options]="options()"
      optionLabel="label"
      optionValue="id"
      optionDisabled="present"
      filterBy="match"
      [filter]="true"
      [resetFilterOnHide]="false"
      [placeholder]="'docs.addSigner.whoPlaceholder' | translate"
      [filterPlaceholder]="'docs.addSigner.filter' | translate"
      [emptyMessage]="message() | translate"
      [emptyFilterMessage]="message() | translate"
      [ngModel]="chosen()?.id ?? null"
      (ngModelChange)="pick($event)"
      (onFilter)="typed($event)"
      appendTo="body"
      styleClass="form__select"
    >
      <ng-template #item let-option>
        <span class="cand">
          <span class="cand__label">{{ option.label }}</span>
          @if (option.present) {
            <span class="dba-meta">{{ 'docs.addSigner.present' | translate }}</span>
          }
        </span>
      </ng-template>
    </p-select>
  `,
  styleUrl: '../../../shared/ui/modal-form.scss',
  styles: `
    .cand {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .cand__label {
      overflow-wrap: anywhere;
      white-space: normal;
    }
  `,
})
export class SignerCandidatePickerComponent {
  readonly document = input.required<PlatformDocumentDetail>();
  readonly inputId = input('');
  readonly picked = output<SignerCandidate | null>();

  private readonly api = inject(DocumentsApi);
  private readonly latest = new LatestRequest();
  private readonly terms = new Subject<string>();
  private readonly found = signal<SignerCandidate[]>([]);
  private readonly term = signal('');
  private readonly state = signal<SearchState>('type');
  protected readonly chosen = signal<SignerCandidate | null>(null);

  protected readonly message = computed(() => `docs.addSigner.${this.state()}`);

  protected readonly options = computed(() => {
    const chosen = this.chosen();
    const rest = this.found().filter((candidate) => candidate.id !== chosen?.id);
    return candidateOptionsOf(this.document(), chosen ? [chosen, ...rest] : rest).map((option) => ({
      ...option,
      match: this.term(),
    }));
  });

  constructor() {
    this.terms
      .pipe(debounceTime(TYPING_PAUSE_MS), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((term) => void this.load(term));
  }

  protected pick(id: string | null): void {
    const chosen = this.found().find((candidate) => candidate.id === id) ?? this.chosen();
    this.chosen.set(chosen);
    this.picked.emit(chosen);
  }

  protected typed(event: SelectFilterEvent): void {
    const typed = event.filter ?? '';
    const ready = typed.trim().length >= CANDIDATE_MIN;
    this.state.set(ready ? 'searching' : 'type');
    this.terms.next(typed);
  }

  private async load(typed: string): Promise<void> {
    const current = this.latest.start();
    const term = typed.trim();
    if (term.length < CANDIDATE_MIN) {
      this.found.set([]);
      this.term.set(typed);
      return;
    }
    try {
      const found = await firstValueFrom(
        this.api.signerCandidates(this.document().organization.id, term),
      );
      if (!current()) return;
      this.found.set(found);
      this.term.set(typed);
      this.state.set('none');
    } catch {
      if (!current()) return;
      this.found.set([]);
      this.state.set('searchError');
    }
  }
}
