import type { FileMigrationView, LegacyFileKind, LegacyFilesScopeKind } from './legacy-files.models';

const KIND_KEYS: Record<LegacyFileKind, string> = {
  documents: 'documents',
  evidence: 'evidence',
  attachments: 'attachments',
  logos: 'logos',
  'template-logos': 'templateLogos',
  stamps: 'stamps',
  letterheads: 'letterheads',
  exports: 'exports',
  profiles: 'profiles',
};

const FAILURE_CODES = new Set([
  'NO_EXISTE_EN_S3',
  'S3_NO_RESPONDE',
  'ARCHIVO_VACIO',
  'ARCHIVO_DEMASIADO_GRANDE',
  'TIPO_DESCONOCIDO',
  'TIPO_NO_ADMITIDO',
  'SIN_USUARIO',
  'NO_ES_DE_S3',
]);

const ACTION_ERRORS = new Set([
  'TRASLADO_EN_CURSO',
  'TRASLADO_NO_ACTIVO',
  'TRASLADO_NO_EXISTE',
  'SIN_ARCHIVOS_TRASLADADOS',
  'ORG_NO_EXISTE',
]);

export const kindLabelKey = (kind: string): string =>
  `olf.kind.${KIND_KEYS[kind as LegacyFileKind] ?? 'other'}`;

export const failureLabelKey = (code: string): string =>
  `olf.reason.${FAILURE_CODES.has(code) ? code : 'ERROR'}`;

export const actionErrorKey = (code: string | null): string =>
  `olf.error.${code && ACTION_ERRORS.has(code) ? code : 'generic'}`;

export const isRunningJob = (job: FileMigrationView | null): boolean =>
  !!job && (job.state === 'planning' || job.state === 'running');

export const doneOf = (job: FileMigrationView): number =>
  job.mode === 'revert' ? job.progress.reverted : job.progress.copied;

export const canResume = (job: FileMigrationView): boolean =>
  job.state === 'cancelled' && job.progress.pending > 0;

export const canRetryFailed = (job: FileMigrationView): boolean =>
  !isRunningJob(job) && job.progress.failed > 0;

export const canRevert = (job: FileMigrationView | null): boolean =>
  !!job && !isRunningJob(job) && job.mode === 'copy' && job.revertible;

export const fileNameOfUrl = (url: string): string => {
  const last = url.split('?')[0].split('/').filter(Boolean).pop() ?? url;
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
};

const UNOWNED_TEXT: Readonly<Record<string, string>> = {
  'olf.lead': 'olf.unowned.lead',
  'olf.inventory.emptyLead': 'olf.unowned.emptyLead',
  'olf.job.planning': 'olf.unowned.planning',
  'olf.confirm.startWarning': 'olf.unowned.startWarning',
};

export const scopedTextKey = (kind: LegacyFilesScopeKind, key: string): string =>
  kind === 'unowned' ? (UNOWNED_TEXT[key] ?? key) : key;

const COLLECTION_KEYS: Readonly<Record<string, string>> = {
  documents: 'documents',
  versions: 'versions',
  document_traceability: 'traceability',
  templates: 'templates',
  blocks: 'blocks',
  organization: 'organizations',
  signers: 'signers',
  users: 'users',
  invoices: 'invoices',
  support_tickets: 'supportTickets',
  'property-forms': 'propertyForms',
  properties: 'properties',
  'request-real-state': 'realEstateRequests',
};

export const collectionLabelKey = (collection: string): string | null =>
  COLLECTION_KEYS[collection] ? `lfo.collection.${COLLECTION_KEYS[collection]}` : null;
