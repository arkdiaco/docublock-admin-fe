import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { sectionPath } from '../../../core/layout/console-nav';
import { IconComponent } from '../../../shared/ui/icon.component';
import { OrgLegacyFilesTabComponent } from '../components/legacy-files/org-legacy-files-tab.component';
import { unownedLegacyScope } from '../data/legacy-files.api';

@Component({
  selector: 'dba-legacy-files-unowned',
  imports: [TranslatePipe, RouterLink, IconComponent, OrgLegacyFilesTabComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="lfu">
      <a class="lfu__back" [routerLink]="listPath">
        <db-icon name="chevronLeft" [size]="14" />
        {{ 'lfu.back' | translate }}
      </a>
      <header class="lfu__head">
        <h1 class="dba-page">{{ 'lfu.title' | translate }}</h1>
        <span class="dba-meta">{{ 'lfu.lead' | translate }}</span>
      </header>
      <dba-org-legacy-files-tab [scope]="scope()" />
    </section>
  `,
  styles: `
    .lfu {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .lfu__head {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .lfu__back {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      align-self: flex-start;
      font-size: var(--dba-text-small);
      font-weight: 600;
      color: var(--dba-violet-700);
      text-decoration: none;
    }

    .lfu__back:focus-visible {
      outline: 2px solid var(--dba-violet-500);
      outline-offset: 2px;
    }
  `,
})
export class LegacyFilesUnownedComponent {
  private readonly translate = inject(TranslateService);

  protected readonly listPath = sectionPath('legacyFiles');
  protected readonly scope = computed(() => unownedLegacyScope(this.translate.instant('lfu.name') as string));
}
