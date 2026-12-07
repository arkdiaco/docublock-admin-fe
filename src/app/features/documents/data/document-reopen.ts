import type {
  DocumentVersion,
  PlatformDocumentDetail,
  PlatformDocumentSummary,
  ReopenOutcome,
  VersionComment,
} from './documents.models';
import type { Phrase } from './signer-changes';
import {
  deadlinePassed,
  isIntegration,
  namesOf,
  noticeWarningsOf,
  signersOf,
} from './turn-changes';

export interface RejectionView {
  by: string | null;
  reason: string;
  at?: string;
}

export interface ReopenPreview {
  signed: number;
  total: number;
  target: 'partial' | 'pending';
  rejection: RejectionView | null;
  invitable: string[];
}

export interface ReopenReport {
  done: Phrase;
  extra: Phrase[];
  failed: boolean;
}

const INTEGRATION_NOTICE = 'docs.turnNotice.warn.integration';
const DEADLINE_NOTICE = 'docs.turnNotice.warn.deadline';

export const canReopen = (doc: PlatformDocumentSummary): boolean =>
  doc.status.progress === 0 && (doc.status.state === 0 || doc.status.state === 1);

const latestOf = (versions: readonly DocumentVersion[]): DocumentVersion | null =>
  versions.reduce<DocumentVersion | null>(
    (top, v) => (!top || v.index > top.index ? v : top),
    null,
  );

const authorOf = (doc: PlatformDocumentDetail, comment: VersionComment): string | null => {
  const signer = comment.signerId
    ? doc.signers.find((s) => s.identityId === comment.signerId)
    : undefined;
  if (signer) return signer.name;
  if (comment.userId && comment.userId === doc.owner?.id) return doc.owner.names ?? null;
  return null;
};

const rejectionOf = (doc: PlatformDocumentDetail): RejectionView | null => {
  const comment = latestOf(doc.versions)?.comments?.at(-1);
  if (!comment) return null;
  return {
    by: authorOf(doc, comment),
    reason: comment.comment,
    ...(comment.date ? { at: comment.date } : {}),
  };
};

export const reopenPreviewOf = (doc: PlatformDocumentDetail): ReopenPreview => {
  const signed = doc.signers.filter((s) => s.checked).length;
  return {
    signed,
    total: doc.signers.length,
    target: signed > 0 ? 'partial' : 'pending',
    rejection: rejectionOf(doc),
    invitable: doc.signers
      .filter((s) => !s.checked && s.order === doc.turn.order)
      .map((s) => s.identityId),
  };
};

export const reopenWarningsOf = (
  doc: PlatformDocumentDetail,
  notify: boolean,
  now: Date,
  stamp: (iso: string) => string,
): Phrase[] => {
  const { signed, total, invitable } = reopenPreviewOf(doc);
  const warnings: Phrase[] = [];
  if (total > 0 && signed === total) warnings.push({ key: 'docs.reopen.warn.allSigned' });
  if (doc.status.state === 1) warnings.push({ key: 'docs.reopen.warn.archived' });
  if (doc.flow?.processId)
    warnings.push({
      key: 'docs.reopen.warn.flow',
      params: { name: doc.flow.processName ?? doc.flow.flowName ?? '' },
    });
  if (isIntegration(doc)) warnings.push({ key: 'docs.reopen.warn.integration' });
  const deadline = deadlinePassed(doc, now);
  if (deadline)
    warnings.push({ key: 'docs.reopen.warn.deadline', params: { date: stamp(deadline) } });
  if (invitable.length === 0) return warnings;
  if (!notify)
    return [
      ...warnings,
      { key: 'docs.reopen.warn.quiet', params: { names: namesOf(signersOf(doc, invitable)) } },
    ];
  return [
    ...warnings,
    ...noticeWarningsOf(doc, invitable, true, now, stamp).filter(
      (w) => w.key !== INTEGRATION_NOTICE && w.key !== DEADLINE_NOTICE,
    ),
  ];
};

const flowLabelOf = (ref: { code?: string; name: string }): string =>
  ref.code ? `${ref.code} ${ref.name}` : ref.name;

export const reopenReportOf = (
  outcome: ReopenOutcome,
  doc: PlatformDocumentDetail,
): ReopenReport => {
  const done: Phrase =
    outcome.status.progress === 2
      ? {
          key: 'docs.reopen.done.partial',
          params: { signed: outcome.signed, total: outcome.total },
        }
      : { key: 'docs.reopen.done.pending' };
  const extra: Phrase[] = [];
  const resend = outcome.resend;
  if (resend?.sent.length)
    extra.push({
      key: 'docs.reopen.sent',
      params: { names: namesOf(signersOf(doc, resend.sent)) },
    });
  if (resend?.failed.length)
    extra.push({
      key: 'docs.reopen.notSent',
      params: { names: namesOf(signersOf(doc, resend.failed)) },
    });
  if (resend?.error) extra.push({ key: 'docs.reopen.sendFailed', params: { code: resend.error } });
  if (outcome.cancelledInFlow.length > 0)
    extra.push({
      key: 'docs.reopen.flowCancelled',
      params: { docs: outcome.cancelledInFlow.map(flowLabelOf).join(', ') },
    });
  if (outcome.deadlinePassed) extra.push({ key: 'docs.reopen.deadline' });
  return {
    done,
    extra,
    failed: !!resend && (resend.failed.length > 0 || !!resend.error),
  };
};
