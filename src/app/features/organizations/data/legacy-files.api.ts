import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import { SILENT_ERRORS } from '../../../core/http/http.interceptors';
import type {
  FileMigrationView,
  LegacyFileOrganizations,
  LegacyFilesScope,
  LegacyFilesSummary,
} from './legacy-files.models';

const silent = (): HttpContext => new HttpContext().set(SILENT_ERRORS, true);

export const UNOWNED_LEGACY_BASE = '/platform/legacy-files/unowned';

export const organizationLegacyScope = (id: string, name: string): LegacyFilesScope => ({
  kind: 'organization',
  base: `/platform/organizations/${id}/legacy-files`,
  name,
});

export const unownedLegacyScope = (name: string): LegacyFilesScope => ({
  kind: 'unowned',
  base: UNOWNED_LEGACY_BASE,
  name,
});

@Injectable({ providedIn: 'root' })
export class LegacyFilesApi {
  private readonly http = inject(HttpClient);

  organizations(): Observable<LegacyFileOrganizations> {
    return this.http.get<LegacyFileOrganizations>('/platform/legacy-files/organizations');
  }

  inventory(scope: LegacyFilesScope): Observable<LegacyFilesSummary> {
    return this.http.get<LegacyFilesSummary>(scope.base);
  }

  migration(scope: LegacyFilesScope, quiet = false): Observable<FileMigrationView | null> {
    return this.http.get<FileMigrationView | null>(this.migrationPath(scope), {
      ...(quiet ? { context: silent() } : {}),
    });
  }

  start(scope: LegacyFilesScope): Observable<FileMigrationView> {
    return this.act(scope, '');
  }

  retry(scope: LegacyFilesScope): Observable<FileMigrationView> {
    return this.act(scope, '/retry');
  }

  cancel(scope: LegacyFilesScope): Observable<FileMigrationView> {
    return this.act(scope, '/cancel');
  }

  revert(scope: LegacyFilesScope): Observable<FileMigrationView> {
    return this.act(scope, '/revert');
  }

  private act(scope: LegacyFilesScope, action: string): Observable<FileMigrationView> {
    return this.http.post<FileMigrationView>(`${this.migrationPath(scope)}${action}`, {}, { context: silent() });
  }

  private migrationPath(scope: LegacyFilesScope): string {
    return `${scope.base}/migration`;
  }
}
