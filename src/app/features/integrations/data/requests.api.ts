import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import { SILENT_ERRORS } from '../../../core/http/http.interceptors';
import { toParams } from '../../../shared/http/query-params';
import type { RequestDetail, RequestsPage, RequestsQuery } from './requests.models';

const BASE = '/platform/integrations/requests';
const silent = (): HttpContext => new HttpContext().set(SILENT_ERRORS, true);

@Injectable({ providedIn: 'root' })
export class RequestsApi {
  private readonly http = inject(HttpClient);

  list(query: RequestsQuery): Observable<RequestsPage> {
    return this.http.get<RequestsPage>(BASE, { params: toParams({ ...query }), context: silent() });
  }

  detail(id: string): Observable<RequestDetail> {
    return this.http.get<RequestDetail>(`${BASE}/${id}`, { context: silent() });
  }
}
