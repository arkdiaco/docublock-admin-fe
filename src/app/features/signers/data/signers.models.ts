import type { RepresentativeRelation } from '../domain/signer-minor';

export interface PageOf<T> {
  total: number;
  items: T[];
}

export type SignerView = 'identified' | 'unidentified' | 'without';

export interface SignerCounts {
  all: number;
  identified: number;
  unidentified: number;
  without: number;
}

export interface SignersPage extends PageOf<PlatformSigner> {
  counts: SignerCounts;
}

export interface PlatformSigner {
  id: string;
  fullName: string;
  businessName?: string;
  identification?: string;
  email?: string;
  cellphone?: string;
  countryId?: string;
  countryName?: string;
  identified: boolean;
  autoSign: boolean;
  oneTouch: boolean;
  organizationsCount: number;
  createdAt?: string;
}

export interface SignerOrganization {
  id: string;
  name?: string;
  tributaryNumber?: string;
}

export interface SignerAutoSign {
  enabledAt?: string;
  otpVerifiedAt?: string;
  otpChannels?: string[];
  ip?: string;
  browser?: string;
}

export interface PlatformSignerDetail extends PlatformSigner {
  firstName: string;
  lastName: string;
  personalMail?: string;
  kindPersonId?: string;
  kindPersonName?: string;
  identificationTypeId?: string;
  identificationTypeName?: string;
  identificationRepLegal?: string;
  identificationTypeRepLegalId?: string;
  expeditionCityId?: string;
  expeditionCityName?: string;
  expeditionDate?: string;
  birthDate?: string;
  isLegalRep: boolean;
  identityId?: string;
  autoSignAuth?: SignerAutoSign;
  organizations: SignerOrganization[];
  representative?: SignerRepresentation;
  represents?: SignerRepresentation[];
}

export interface SignerRepresentation {
  id: string;
  fullName: string;
  identification?: string;
  relation?: RepresentativeRelation;
}

export interface RepresentativeCandidate extends SignerRepresentation {
  withoutBirthDate?: boolean;
  outsideOrganization?: boolean;
}

export interface SignerChanges {
  firstName?: string;
  lastName?: string;
  businessName?: string | null;
  email?: string;
  personalMail?: string | null;
  cellphone?: string;
  countryId?: string;
  kindPersonId?: string;
  identificationTypeId?: string;
  identification?: string;
  identificationRepLegal?: string | null;
  identificationTypeRepLegalId?: string;
  expeditionCityId?: string | null;
  expeditionDate?: string | null;
  birthDate?: string | null;
  representativeSignerId?: string | null;
  representativeRelation?: RepresentativeRelation | null;
}

export interface CountryOption {
  id: string;
  label: string;
}

export interface NamedOption {
  id: string;
  name: string;
}

export interface KindPersonOption extends NamedOption {
  type?: 'natural' | 'legal';
}

export interface SignerIdentificationImpact {
  usersWithNumber: number;
  legalRepCompanies: number;
  documentsInProgress: number;
}

export interface IdentificationTypeOption extends NamedOption {
  kindPersonId?: string;
}

export interface SignerPasskey {
  credentialId: string;
  deviceName?: string;
  backedUp: boolean;
  createdAt?: string;
  lastUsedAt?: string;
}

export interface SignerOneTouch {
  enabled: boolean;
  credentials: SignerPasskey[];
}

export interface SignerDocument {
  id: string;
  name: string;
  code?: string;
  organization: { id: string; businessName?: string };
  status: { state: number; progress: number };
  signer?: {
    identityId: string;
    checked: boolean;
    signedAt?: string;
    signingAttempts: number;
    blocked: boolean;
  };
}

export interface SignerLegalEntity {
  id: string;
  businessName: string;
  identification: string;
  active: boolean;
  isLegalRep: boolean;
}

export type SignerChangeField =
  'firstName' | 'lastName' | 'email' | 'cellphone' | 'expeditionCity' | 'expeditionDate';

export interface SignerIntegrationChange {
  id: string;
  source: string;
  organization: { id: string; name: string | null };
  changes: { field: SignerChangeField; before?: string; after: string }[];
  createdAt?: string;
}

export interface WalletSessionLink {
  url: string;
  expiresAt: string;
}
