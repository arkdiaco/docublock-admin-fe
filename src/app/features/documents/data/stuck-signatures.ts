export interface SignatureStuckInfo {
  code: string;
  reason: string;
  detail?: string;
  firstAt: string;
  at: string;
  attempts: number;
}

export interface StuckSignatureRow {
  documentId: string;
  documentName: string;
  documentCode?: string;
  organizationId: string;
  organizationName: string;
  identityId: string;
  signerName: string;
  identification: string;
  order: number;
  signedAt?: string;
  approvedAt?: string;
  approvedById?: string;
  stuck?: SignatureStuckInfo;
  canApply: boolean;
}

export interface StuckSignaturePage {
  total: number;
  page: number;
  limit: number;
  items: StuckSignatureRow[];
}

export interface StuckSignatureQuery {
  organization?: string;
  page: number;
  limit: number;
}

export interface StuckSignatureRef {
  documentId: string;
  identityId: string;
}

export type ApplyOutcome = StuckSignatureRef &
  (
    | { applied: true; allSigned: boolean; currentOrder: number }
    | {
        applied: false;
        stuck?: Pick<SignatureStuckInfo, 'code' | 'reason' | 'attempts' | 'at'>;
        error?: { code?: string; reason: string };
      }
  );

export interface ApplyManyOutcome {
  applied: number;
  failed: number;
  results: ApplyOutcome[];
}

export interface ApplyMessage {
  tone: 'success' | 'error';
  key: string;
  params: Record<string, string | number>;
}

export const applyMessageOf = (outcome: ApplyOutcome, name: string): ApplyMessage => {
  if (outcome.applied)
    return {
      tone: 'success',
      key: outcome.allSigned ? 'docs.stuck.appliedClosed' : 'docs.stuck.applied',
      params: { name },
    };
  return {
    tone: 'error',
    key: 'docs.stuck.stillStuck',
    params: {
      name,
      reason: outcome.stuck?.reason || outcome.error?.reason || '—',
    },
  };
};

export const applyManyMessageOf = (outcome: ApplyManyOutcome): ApplyMessage => ({
  tone: outcome.failed === 0 ? 'success' : 'error',
  key: outcome.failed === 0 ? 'docs.stuck.allApplied' : 'docs.stuck.someFailed',
  params: { applied: outcome.applied, failed: outcome.failed },
});

export const applicableRefsOf = (rows: readonly StuckSignatureRow[]): StuckSignatureRef[] =>
  rows
    .filter((row) => row.canApply)
    .map((row) => ({ documentId: row.documentId, identityId: row.identityId }));
