import type {
  AdditionValidations,
  PlatformDocumentDetail,
  SignerAdditionOutcome,
  SignerCandidate,
} from './documents.models';
import type { FeatureValues, Phrase } from './signer-changes';
import { deadlinePassed, isIntegration, namesOf } from './turn-changes';

export const CANDIDATE_MIN = 2;

export type TurnChoiceKind = 'now' | 'later' | 'end';

export interface TurnChoice {
  value: string;
  kind: TurnChoiceKind;
  atTurn?: number;
  order: number;
  names: string;
}

export interface CandidateOption {
  id: string;
  label: string;
  present: boolean;
}

export const NO_FEATURES: Readonly<FeatureValues> = {
  identityValid: false,
  biometricValid: false,
  checkDataRegistry: false,
  fullIdentity: false,
  reqDocument: false,
  skipEmail: false,
};

export const turnChoicesOf = (doc: PlatformDocumentDetail): TurnChoice[] => {
  const open = doc.turn.order;
  const pending = doc.signers.filter(
    (s) => !s.checked && s.type !== 'guarantor' && s.order >= open,
  );
  const orders = [...new Set(pending.map((s) => s.order))].sort((a, b) => a - b);
  const joining = orders.map<TurnChoice>((order) => ({
    value: String(order),
    kind: order === open ? 'now' : 'later',
    atTurn: order,
    order,
    names: namesOf(pending.filter((s) => s.order === order)),
  }));
  const last = Math.max(0, ...doc.signers.map((s) => s.order));
  return [...joining, { value: 'end', kind: 'end', order: last + 1, names: '' }];
};

export const additionSummaryOf = (doc: PlatformDocumentDetail, choice: TurnChoice): Phrase[] => {
  const turn: Phrase = {
    key: `docs.addSigner.turn.${choice.kind}`,
    params: { order: choice.order, names: choice.names },
  };
  const stuck = choice.kind !== 'now' && doc.turn.pending === 0;
  return stuck ? [turn, { key: 'docs.addSigner.turn.fix' }] : [turn];
};

export const candidateOptionsOf = (
  doc: PlatformDocumentDetail,
  candidates: readonly SignerCandidate[],
): CandidateOption[] => {
  const present = new Set(doc.signers.map((s) => s.signerId));
  return candidates.map((candidate) => ({
    id: candidate.id,
    label: [candidate.name, candidate.identification, candidate.email]
      .filter((part) => !!part)
      .join(' · '),
    present: present.has(candidate.id),
  }));
};

export const personWarningsOf = (candidate: SignerCandidate, notify: boolean): Phrase[] => {
  const warnings: Phrase[] = candidate.minor ? [{ key: 'docs.addSigner.warn.minor' }] : [];
  if (!notify) return [...warnings, { key: 'docs.addSigner.warn.quiet' }];
  if (candidate.autoSign)
    warnings.push({ key: 'docs.turnNotice.warn.autoSign', params: { names: candidate.name } });
  if (!candidate.email) warnings.push({ key: 'docs.addSigner.warn.noEmail' });
  return warnings;
};

const invitationWarningsOf = (
  doc: PlatformDocumentDetail,
  now: Date,
  stamp: (iso: string) => string,
): Phrase[] => {
  const warnings: Phrase[] = [];
  if (isIntegration(doc)) warnings.push({ key: 'docs.turnNotice.warn.integration' });
  const deadline = deadlinePassed(doc, now);
  if (deadline)
    warnings.push({ key: 'docs.turnNotice.warn.deadline', params: { date: stamp(deadline) } });
  return warnings;
};

export const additionWarningsOf = (
  doc: PlatformDocumentDetail,
  candidate: SignerCandidate,
  choice: TurnChoice,
  notify: boolean,
  now: Date,
  stamp: (iso: string) => string,
): Phrase[] => {
  if (choice.kind === 'now' && notify)
    return [...personWarningsOf(candidate, true), ...invitationWarningsOf(doc, now, stamp)];
  const warnings: Phrase[] =
    choice.kind === 'now'
      ? personWarningsOf(candidate, false)
      : candidate.minor
        ? [{ key: 'docs.addSigner.warn.minor' }]
        : [];
  if (isIntegration(doc)) warnings.push({ key: 'docs.addSigner.warn.integration' });
  return warnings;
};

export const additionValidationsOf = ({
  fullIdentity,
  ...rest
}: FeatureValues): AdditionValidations =>
  Object.fromEntries(
    Object.entries({ ...rest, basicIdentityValid: fullIdentity }).filter(([, on]) => on),
  );

export const additionDoneOf = (name: string, outcome: SignerAdditionOutcome): Phrase => ({
  key: 'docs.addSigner.done',
  params: { name, order: outcome.order },
});
