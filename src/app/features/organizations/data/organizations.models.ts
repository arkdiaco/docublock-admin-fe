export type PlatformOrgState = 'active' | 'suspended' | 'expired' | 'no_subscription';

export interface PlatformOrgRow {
  id: string;
  businessName: string;
  tributaryNumber: string;
  countryId?: string;
  countryName?: string;
  state: PlatformOrgState;
  plan?: { code: string; name: string };
  periodEnd?: string | null;
  source?: string;
  documents: { used: number; limit: number | null };
  members: number;
  warning: boolean;
  isReseller: boolean;
  isTest?: boolean;
  createdAt?: string;
}

export interface PlatformStateCounts {
  total: number;
  active: number;
  suspended: number;
  expired: number;
  no_subscription: number;
}

export type PlatformOrgKind = 'company' | 'person';

export type PlatformKindCounts = Record<PlatformOrgKind, number>;

export interface PlatformOrgPage {
  total: number;
  items: PlatformOrgRow[];
  counts: PlatformStateCounts;
  kinds: PlatformKindCounts;
}

export interface PlatformOrgQuery {
  page?: number;
  limit?: number;
  search?: string;
  state?: PlatformOrgState;
  countryId?: string;
  reseller?: boolean;
  kind?: PlatformOrgKind;
}

export interface PlatformOrgDetail {
  id: string;
  businessName: string;
  tributaryNumber: string;
  type: number;
  countryId?: string;
  countryName?: string;
  cityId?: string;
  cityName?: string;
  language?: string;
  phone?: string;
  email?: string;
  address?: string;
  webSite?: string;
  constitutionDate?: string;
  logo?: string;
  state: PlatformOrgState;
  suspendedAt?: string;
  isReseller: boolean;
  resellerId?: string;
  resellerName?: string;
  isTest: boolean;
  createdAt?: string;
  plan?: {
    code: string;
    name: string;
    source: string;
    periodStart: string;
    periodEnd: string | null;
  };
  lastPlan?: {
    code: string;
    name: string;
    state: 'ACTIVE' | 'EXPIRED' | 'CANCELLED';
    periodEnd: string | null;
    documents: { used: number; limit: number | null };
  };
  documents: { used: number; limit: number | null };
  members: number;
  modules: string[];
  planModules?: string[];
}

export interface PlatformOrgUpdate {
  businessName?: string;
  tributaryNumber?: string;
  cityId?: string;
  phone?: string;
  address?: string;
  email?: string;
  webSite?: string;
  language?: string;
  constitutionDate?: string;
  isTest?: boolean;
  reason?: string;
}

export interface CityOption {
  id: string;
  name: string;
}

export interface ResellerOption {
  id: string;
  businessName: string;
  tributaryNumber: string;
}

export interface CountryOption {
  id: string;
  name: string;
}

export interface CreateOrganizationBody {
  businessName: string;
  tributaryNumber: string;
  type: number;
  countryId: string;
  cityId: string;
  phone: string;
  address: string;
  email: string;
  webSite?: string;
  language?: string;
  resellerId?: string;
  isTest: boolean;
  admin: { identification: string; email: string };
  reason: string;
}

export interface CreatedOrganization {
  id: string;
  businessName: string;
  invitation: { id: string; email: string; expiresAt: string } | null;
  invitationError: string | null;
}

export interface DocumentsBalance {
  limit: number | null;
  used: number;
  remaining: number | null;
}

export interface DocumentTransferResult {
  transferred: number;
  source: DocumentsBalance;
  target: DocumentsBalance;
}

export type PurgeGroup = 'operation' | 'consumption' | 'membership';

export type PurgeMode = 'delete' | 'pull' | 'reset';

export interface PurgePreviewTarget {
  collection: string;
  mode: PurgeMode;
  count: number;
}

export interface PurgePreviewGroup {
  group: PurgeGroup;
  total: number;
  targets: PurgePreviewTarget[];
}

export interface OrganizationPurgePreview {
  organizationId: string;
  businessName: string;
  tributaryNumber: string;
  total: number;
  groups: PurgePreviewGroup[];
  kept: string[];
  previewToken: string;
}

export interface PurgeTargetCount extends PurgePreviewTarget {
  group: PurgeGroup;
}

export interface PurgeBody {
  previewToken: string;
  tributaryNumber: string;
  phrase: string;
  reason: string;
}

export interface PurgeJob {
  id: string;
  organizationId: string;
  state: 'running' | 'done' | 'failed';
  report: PurgeTargetCount[];
  error?: string;
}
