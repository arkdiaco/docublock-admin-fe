import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import { SILENT_ERRORS } from '../../../core/http/http.interceptors';
import type {
  FileMigrationView,
  LegacyFileOrganizations,
  OrganizationLegacyFiles,
} from './legacy-files.models';

const silent = (): HttpContext => new HttpContext().set(SILENT_ERRORS, true);

@Injectable({ providedIn: 'root' })
export class LegacyFilesApi {
  private readonly http = inject(HttpClient);

  organizations(): Observable<LegacyFileOrganizations> {
    return this.http.get<LegacyFileOrganizations>('/platform/legacy-files/organizations');
  }

  inventory(orgId: string): Observable<OrganizationLegacyFiles> {
    return this.http.get<OrganizationLegacyFiles>(`/platform/organizations/${orgId}/legacy-files`);
  }

  migration(orgId: string, quiet = false): Observable<FileMigrationView | null> {
    return this.http.get<FileMigrationView | null>(this.migrationPath(orgId), {
      ...(quiet ? { context: silent() } : {}),
    });
  }

  start(orgId: string): Observable<FileMigrationView> {
    return this.act(orgId, '');
  }

  retry(orgId: string): Observable<FileMigrationView> {
    return this.act(orgId, '/retry');
  }

  cancel(orgId: string): Observable<FileMigrationView> {
    return this.act(orgId, '/cancel');
  }

  revert(orgId: string): Observable<FileMigrationView> {
    return this.act(orgId, '/revert');
  }

  private act(orgId: string, action: string): Observable<FileMigrationView> {
    return this.http.post<FileMigrationView>(`${this.migrationPath(orgId)}${action}`, {}, { context: silent() });
  }

  private migrationPath(orgId: string): string {
    return `/platform/organizations/${orgId}/legacy-files/migration`;
  }
}
