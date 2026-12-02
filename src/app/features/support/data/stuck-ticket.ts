import type { TicketSummary } from './support.models';

export interface StuckAttempt {
  code: string;
  reason: string;
  detail?: string;
  attempts: number;
  at: string;
}

export interface StuckTicket {
  identityId: string;
  documentName?: string;
  signerEmail?: string;
  attempts: StuckAttempt[];
}

export const STUCK_ORIGIN = 'signature_stuck';

type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value ? value : undefined;
const isDate = (value: unknown): value is string =>
  typeof value === 'string' && !Number.isNaN(new Date(value).getTime());

const attemptOf = (raw: unknown): StuckAttempt | null => {
  if (!isRecord(raw) || !text(raw['code']) || !isDate(raw['at'])) return null;
  const attempts = raw['attempts'];
  const detail = text(raw['detail']);
  return {
    code: raw['code'] as string,
    reason: text(raw['reason']) ?? '',
    ...(detail ? { detail } : {}),
    attempts: typeof attempts === 'number' && attempts > 0 ? attempts : 1,
    at: raw['at'],
  };
};

export const stuckTicketOf = (
  ticket: Pick<TicketSummary, 'createdByType' | 'metadata'>,
): StuckTicket | null => {
  const meta = ticket.metadata;
  const identityId = text(meta['identityId']);
  if (ticket.createdByType !== 'system' || meta['origin'] !== STUCK_ORIGIN || !identityId)
    return null;
  const list = Array.isArray(meta['stuck']) ? meta['stuck'] : [];
  const documentName = text(meta['documentName']);
  const signerEmail = text(meta['signerEmail']);
  return {
    identityId,
    ...(documentName ? { documentName } : {}),
    ...(signerEmail ? { signerEmail } : {}),
    attempts: list
      .map(attemptOf)
      .filter((item): item is StuckAttempt => item !== null)
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()),
  };
};
