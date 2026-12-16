export const REQUEST_OPERATIONS = [
  'pdf',
  'word',
  'classic',
  'blocks',
  'massive_pdf',
  'massive_word',
  'massive_blocks',
  'link',
] as const;
export type RequestOperation = (typeof REQUEST_OPERATIONS)[number];

export const REQUEST_OUTCOMES = ['created', 'partial', 'rejected', 'failed', 'aborted'] as const;
export type RequestOutcome = (typeof REQUEST_OUTCOMES)[number];

export type RequestCredential = 'none' | 'api_key' | 'integration_key' | 'property_token' | 'unknown';

export type RequestFileKind = 'pdf' | 'docx' | 'doc' | 'zip' | 'image' | 'empty' | 'unknown';

interface RequestSummary {
  id: string;
  operation: RequestOperation;
  receivedAt: string;
  durationMs: number;
  status: number | null;
  outcome: RequestOutcome;
  organizationId: string | null;
  organizationName: string | null;
  organizationVerified: boolean;
  credential: RequestCredential;
  bytes: number;
}

export interface RequestRow extends RequestSummary {
  documentName: string | null;
  fileKinds: RequestFileKind[];
  documentCount: number;
}

export interface RequestsPage {
  data: RequestRow[];
  nextCursor: string | null;
}

export interface RequestsQuery {
  organizationId?: string | null;
  operation?: RequestOperation | null;
  outcome?: RequestOutcome | null;
  from?: string | null;
  cursor?: string | null;
  limit: number;
}

export interface RequestFile {
  path: string;
  filename?: string;
  declaredType?: string;
  detected: RequestFileKind;
  bytes: number;
  sha256: string;
  validBase64: boolean;
  dataPrefix: boolean;
  complete?: boolean;
}

export interface RequestDocument {
  id: string;
  name?: string;
  code?: string;
}

export interface RequestDetail extends RequestSummary {
  path: string;
  ip?: string;
  userAgent?: string;
  requestId?: string;
  documentName?: string | null;
  bodyFormat: 'json' | 'text' | 'unread' | 'empty';
  body: string;
  bodyTruncated: boolean;
  files: RequestFile[];
  response: string;
  responseTruncated: boolean;
  documents: RequestDocument[];
}
