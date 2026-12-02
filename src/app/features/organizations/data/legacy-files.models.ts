export const LEGACY_FILE_KINDS = [
  'documents',
  'evidence',
  'attachments',
  'logos',
  'template-logos',
  'stamps',
  'letterheads',
  'exports',
  'profiles',
] as const;

export type LegacyFileKind = (typeof LEGACY_FILE_KINDS)[number];

export interface LegacyFileKindCount {
  kind: LegacyFileKind;
  files: number;
  references: number;
}

export interface LegacyFileNamedCount {
  name: string;
  count: number;
}

export interface LegacyFilesSummary {
  organizationId: string;
  files: number;
  references: number;
  byKind: LegacyFileKindCount[];
  byBucket: LegacyFileNamedCount[];
  byCollection: LegacyFileNamedCount[];
}

export interface OrganizationLegacyFiles extends LegacyFilesSummary {
  businessName: string;
}

export type LegacyFilesScopeKind = 'organization' | 'unowned';

export interface LegacyFilesScope {
  kind: LegacyFilesScopeKind;
  base: string;
  name: string;
}

export interface UnownedCollection {
  collection: string;
  records: number;
  movable: boolean;
}

export interface UnownedRecords {
  records: number;
  movable: number;
  collections: UnownedCollection[];
}

export interface LegacyFileOrganization {
  organizationId: string;
  businessName: string | null;
  records: number;
}

export interface LegacyFileOrganizations {
  organizations: LegacyFileOrganization[];
  records: number;
  unowned: UnownedRecords;
}

export type MigrationMode = 'copy' | 'revert';

export type MigrationState = 'planning' | 'running' | 'finished' | 'cancelled';

export interface MigrationProgress {
  pending: number;
  copied: number;
  reverted: number;
  failed: number;
  repointed: number;
  unchanged: number;
}

export interface MigrationFailure {
  url: string;
  kind: LegacyFileKind;
  code: string;
  detail?: string;
  references: number;
}

export interface FileMigrationView {
  id: string;
  organizationId: string;
  mode: MigrationMode;
  state: MigrationState;
  startedBy: string;
  startedAt: string;
  files: number;
  references: number;
  finishedAt?: string;
  cancelledBy?: string;
  cancelledAt?: string;
  progress: MigrationProgress;
  failures: MigrationFailure[];
  revertible: boolean;
}
