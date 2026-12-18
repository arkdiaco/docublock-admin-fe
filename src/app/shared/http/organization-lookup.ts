import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map, type Observable } from 'rxjs';
import { toParams } from './query-params';

export interface OrganizationOption {
  id: string;
  businessName: string;
  tributaryNumber: string;
  isReseller?: boolean;
  resellerId?: string;
  resellerName?: string;
}

export type LookupScope = 'clients' | 'commercial' | 'resellers';

export interface OrganizationMatches {
  total: number;
  items: OrganizationOption[];
}

export const LOOKUP_LIMIT = 20;

const ROUTES: Record<LookupScope, string> = {
  clients: '/platform/organizations',
  commercial: '/platform/commercial/organizations',
  resellers: '/platform/intelligence/resellers',
};

@Injectable({ providedIn: 'root' })
export class OrganizationLookup {
  private readonly http = inject(HttpClient);

  search(term: string, scope: LookupScope = 'clients', page = 1): Observable<OrganizationMatches> {
    return this.http
      .get<{ total?: number; items: OrganizationOption[] }>(ROUTES[scope], {
        params: toParams({
          search: term || undefined,
          limit: LOOKUP_LIMIT,
          page: page > 1 ? page : undefined,
        }),
      })
      .pipe(
        map((found) => ({
          total: found.total ?? found.items.length,
          items: found.items.map(
            ({ id, businessName, tributaryNumber, isReseller, resellerId, resellerName }) => ({
              id,
              businessName,
              tributaryNumber,
              isReseller,
              resellerId,
              resellerName,
            }),
          ),
        })),
      );
  }

  byId(id: string, scope: LookupScope = 'clients'): Observable<OrganizationOption> {
    return this.http.get<OrganizationOption>(`${ROUTES[scope]}/${id}`).pipe(
      map(({ businessName, tributaryNumber, isReseller, resellerId, resellerName }) => ({
        id,
        businessName,
        tributaryNumber,
        isReseller,
        resellerId,
        resellerName,
      })),
    );
  }
}
