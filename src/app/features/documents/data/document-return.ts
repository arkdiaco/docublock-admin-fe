import type {
  DocumentReturnOutcome,
  PlatformDocumentDetail,
  PreviousClosing,
  ReturnBlock,
  SignerCandidate,
} from './documents.models';
import { shortHash } from './document-view';
import { personWarningsOf } from './signer-addition';
import type { Phrase } from './signer-changes';
import { deadlinePassed, isIntegration } from './turn-changes';

export interface ClosingView {
  index: number;
  version: number | null;
  returnedAt: string;
  reason: string;
  checksum: string | null;
  hash: string | null;
  filing: string | null;
  chainUrl: string | null;
  hasCertificate: boolean;
}

export const canReturn = (doc: PlatformDocumentDetail): boolean =>
  doc.signedReturn?.allowed === true;

export const returnBlockOf = (doc: PlatformDocumentDetail): ReturnBlock | null =>
  doc.signedReturn?.block ?? null;

export const returnSummaryOf = (doc: PlatformDocumentDetail): Phrase[] => {
  const signed = doc.signers.filter((s) => s.checked).length;
  const order = Math.max(0, ...doc.signers.map((s) => s.order)) + 1;
  return [
    signed === 1
      ? { key: 'docs.return.sum.keptOne' }
      : { key: 'docs.return.sum.kept', params: { signed } },
    { key: 'docs.return.sum.turn', params: { order } },
    { key: doc.certificate ? 'docs.return.sum.historyCert' : 'docs.return.sum.history' },
    { key: 'docs.return.sum.close' },
  ];
};

export const returnWarningsOf = (
  doc: PlatformDocumentDetail,
  candidate: SignerCandidate | null,
  notify: boolean,
  now: Date,
  stamp: (iso: string) => string,
): Phrase[] => {
  const warnings: Phrase[] = [{ key: 'docs.return.warn.copies' }];
  if (doc.anchored) warnings.push({ key: 'docs.return.warn.chain' });
  if (doc.filing?.number)
    warnings.push({ key: 'docs.return.warn.filing', params: { number: doc.filing.number } });
  if (doc.status.state === 1) warnings.push({ key: 'docs.return.warn.archived' });
  if (isIntegration(doc)) warnings.push({ key: 'docs.return.warn.integration' });
  const deadline = deadlinePassed(doc, now);
  if (deadline)
    warnings.push({ key: 'docs.return.warn.deadline', params: { date: stamp(deadline) } });
  return candidate ? [...warnings, ...personWarningsOf(candidate, notify)] : warnings;
};

export const returnReportOf = (name: string, outcome: DocumentReturnOutcome): Phrase[] => {
  const done: Phrase = { key: 'docs.return.done', params: { name, order: outcome.order } };
  return outcome.removedDeadline ? [done, { key: 'docs.return.deadlineRemoved' }] : [done];
};

const webUrlOf = (url?: string): string | null => (url && /^https?:\/\//i.test(url) ? url : null);

export const closingViewsOf = (closings: readonly PreviousClosing[] = []): ClosingView[] =>
  closings
    .map((closing) => ({
      index: closing.index,
      version: closing.version ?? null,
      returnedAt: closing.returnedAt,
      reason: closing.reason,
      checksum: closing.checksum ?? null,
      hash: closing.checksum ? shortHash(closing.checksum) : null,
      filing: closing.filing?.number ?? null,
      chainUrl: webUrlOf(closing.anchor?.url) ?? webUrlOf(closing.blockchainUrl),
      hasCertificate: !!closing.certificate,
    }))
    .sort((a, b) => b.index - a.index);
