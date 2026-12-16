import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Select, type SelectFilterEvent } from 'primeng/select';
import { Subject, debounceTime, firstValueFrom } from 'rxjs';
import { LatestRequest } from '../http/latest-request';
import {
  LOOKUP_LIMIT,
  OrganizationLookup,
  type LookupScope,
  type OrganizationOption,
} from '../http/organization-lookup';
import { ButtonComponent } from './button.component';
import { LoaderComponent } from './loader.component';

export const SEARCH_PAUSE_MS = 250;
const ANY = '';

type SearchState = 'idle' | 'searching' | 'ready' | 'failed';

const MESSAGES: Record<SearchState, string> = {
  idle: 'orgPicker.searching',
  searching: 'orgPicker.searching',
  ready: 'orgPicker.empty',
  failed: 'orgPicker.failed',
};

@Component({
  selector: 'dba-org-picker',
  imports: [TranslatePipe, FormsModule, Select, ButtonComponent, LoaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p-select
      [options]="options()"
      optionLabel="label"
      optionValue="id"
      filterBy="match"
      [filter]="true"
      [resetFilterOnHide]="false"
      [filterPlaceholder]="'orgPicker.filter' | translate"
      [emptyFilterMessage]="message() | translate"
      [ngModel]="value() ?? ''"
      (ngModelChange)="pick($event)"
      (onFilter)="search($event)"
      (onShow)="warm()"
      [ariaLabel]="labelKey() | translate"
      appendTo="body"
      styleClass="pick"
    >
      <ng-template #footer>
        @if (state() === 'searching') {
          <div class="foot foot--center"><db-loader size="20px" /></div>
        } @else if (state() === 'failed') {
          <div class="foot">
            @if (answered() === typed()) {
              <span class="dba-meta" role="alert">{{ 'orgPicker.failed' | translate }}</span>
            }
            <button dba-button type="button" variant="secondary" (click)="retry()">
              {{ 'orgPicker.retry' | translate }}
            </button>
          </div>
        } @else if (hasMore()) {
          <div class="foot">
            <span class="dba-meta">{{
              'orgPicker.count' | translate: { shown: found().length, total: total() }
            }}</span>
            <button dba-button type="button" variant="secondary" (click)="more()">
              {{ 'orgPicker.more' | translate }}
            </button>
          </div>
        }
      </ng-template>
    </p-select>
  `,
  styles: `
    :host {
      display: inline-flex;
      max-width: 100%;
    }

    :host ::ng-deep .pick.p-select {
      width: 240px;
      max-width: 100%;
      height: var(--dba-height-control);
    }

    .foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 8px 12px;
      border-top: 1px solid var(--dba-border-row);
    }

    .foot--center {
      justify-content: center;
    }

    @media (max-width: 520px) {
      :host {
        width: 100%;
      }

      :host ::ng-deep .pick.p-select {
        width: 100%;
      }
    }
  `,
})
export class OrgPickerComponent {
  private readonly lookup = inject(OrganizationLookup);
  private readonly translate = inject(TranslateService);
  private readonly latest = new LatestRequest();

  readonly value = input<string | null>(null);
  readonly scope = input<LookupScope>('clients');
  readonly anyKey = input('orgPicker.any');
  readonly labelKey = input('orgPicker.label');
  readonly picked = output<string | null>();
  readonly selection = output<OrganizationOption | null>();

  private readonly terms = new Subject<string>();
  protected readonly typed = signal('');
  protected readonly answered = signal('');
  private readonly page = signal(1);
  private wanted = 1;
  protected readonly total = signal(0);
  protected readonly state = signal<SearchState>('idle');
  protected readonly found = signal<OrganizationOption[]>([]);
  private readonly selected = signal<OrganizationOption | null>(null);

  protected readonly message = computed(() => MESSAGES[this.state()]);
  protected readonly hasMore = computed(() => this.page() * LOOKUP_LIMIT < this.total());

  protected readonly options = computed(() => {
    const chosen = this.selected();
    const found = this.found();
    const matched = new Set(this.answered() === this.typed() ? found.map((org) => org.id) : []);
    const rest = found.filter((org) => org.id !== chosen?.id);
    const any = this.translate.instant(this.anyKey()) as string;
    return [
      { id: ANY, label: any, match: any },
      ...(chosen ? [chosen] : []).concat(rest).map((org) => {
        const label = org.tributaryNumber
          ? `${org.businessName} · ${org.tributaryNumber}`
          : org.businessName;
        return { id: org.id, label, match: matched.has(org.id) ? this.typed() || label : label };
      }),
    ];
  });

  constructor() {
    this.terms
      .pipe(debounceTime(SEARCH_PAUSE_MS), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => void this.load(1));
    effect(() => {
      const id = this.value();
      untracked(() => void this.resolve(id));
    });
  }

  protected pick(id: string): void {
    const chosen = this.found().find((org) => org.id === id) ?? null;
    if (chosen) this.selected.set(chosen);
    this.picked.emit(id || null);
    this.selection.emit(chosen);
  }

  protected warm(): void {
    if (this.state() === 'idle' || this.state() === 'failed') void this.load(1);
  }

  protected search(event: SelectFilterEvent): void {
    this.typed.set((event.filter ?? '').trim());
    this.latest.start();
    this.state.set('searching');
    this.terms.next(this.typed());
  }

  protected more(): void {
    void this.load(this.page() + 1);
  }

  protected retry(): void {
    void this.load(this.wanted);
  }

  private async resolve(id: string | null): Promise<void> {
    if (!id) {
      this.selected.set(null);
      return;
    }
    if (this.selected()?.id === id) return;
    const known = this.found().find((org) => org.id === id);
    if (known) {
      this.selected.set(known);
      return;
    }
    try {
      this.selected.set(await firstValueFrom(this.lookup.byId(id, this.scope())));
    } catch {
      this.selected.set(null);
    }
  }

  private async load(page: number): Promise<void> {
    const current = this.latest.start();
    const term = this.typed();
    this.wanted = page;
    this.state.set('searching');
    try {
      const { items, total } = await firstValueFrom(this.lookup.search(term, this.scope(), page));
      if (!current()) return;
      const known = page > 1 ? this.found() : [];
      const ids = new Set(known.map((org) => org.id));
      this.found.set([...known, ...items.filter((org) => !ids.has(org.id))]);
      this.total.set(total);
      this.page.set(page);
      this.answered.set(term);
      this.state.set('ready');
    } catch {
      if (current()) this.state.set('failed');
    }
  }
}
