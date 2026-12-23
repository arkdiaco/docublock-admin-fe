import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import { SILENT_ERRORS } from '../../../core/http/http.interceptors';
import type { DeliveryBody, OrgDelivery } from './deliveries.models';

const silent = (): HttpContext => new HttpContext().set(SILENT_ERRORS, true);
const base = (orgId: string): string => `/platform/organizations/${encodeURIComponent(orgId)}/documents-deliveries`;

@Injectable({ providedIn: 'root' })
export class DeliveriesApi {
  private readonly http = inject(HttpClient);

  history(orgId: string): Observable<OrgDelivery[]> {
    return this.http.get<OrgDelivery[]>(base(orgId), { context: silent() });
  }

  send(orgId: string, body: DeliveryBody): Observable<OrgDelivery> {
    return this.http.post<OrgDelivery>(base(orgId), body, { context: silent() });
  }

  retry(orgId: string, id: string): Observable<OrgDelivery> {
    return this.http.post<OrgDelivery>(`${base(orgId)}/${id}/retry`, {}, { context: silent() });
  }

  revoke(orgId: string, id: string): Observable<OrgDelivery> {
    return this.http.post<OrgDelivery>(`${base(orgId)}/${id}/revoke`, {}, { context: silent() });
  }
}
