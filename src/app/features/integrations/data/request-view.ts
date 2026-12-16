import { formatNumber } from '@angular/common';
import type { OrgState } from '../../../shared/domain/org-state';
import type { FilterPill } from '../../../shared/ui/filter-pills.component';
import { REQUEST_OUTCOMES, type RequestFile, type RequestFileKind, type RequestOutcome } from './requests.models';

export const ALL_OUTCOMES = '';

const STATES: Record<RequestOutcome, OrgState> = {
  created: 'active',
  partial: 'warning',
  rejected: 'warning',
  failed: 'suspended',
  aborted: 'closed',
};

const KINDS: Record<RequestFileKind, string> = {
  pdf: 'pdf',
  docx: 'word',
  doc: 'word',
  zip: 'zip',
  image: 'image',
  empty: 'empty',
  unknown: 'unknown',
};

const UNITS = ['B', 'KB', 'MB', 'GB'];

export const outcomeStateOf = (outcome: RequestOutcome): OrgState => STATES[outcome];

export const outcomePills = (): FilterPill[] => [
  { key: ALL_OUTCOMES, labelKey: 'ireq.filter.all' },
  ...REQUEST_OUTCOMES.map((outcome) => ({ key: outcome, labelKey: `ireq.filter.${outcome}` })),
];

export const kindLabelOf = (kind: RequestFileKind): string => `ireq.kind.${KINDS[kind]}`;

export const fileProblemOf = (file: RequestFile): string | null => {
  if (file.detected === 'empty') return 'ireq.problem.empty';
  if (!file.validBase64) return 'ireq.problem.encoding';
  if (file.complete === false) return 'ireq.problem.incomplete';
  return file.detected === 'unknown' ? 'ireq.problem.unknown' : null;
};

export const prettyText = (text: string): string => {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
};

export const sizeOf = (bytes: number, locale: string): string => {
  const step = bytes < 1000 ? 0 : Math.min(Math.floor(Math.log10(bytes) / 3), UNITS.length - 1);
  return `${formatNumber(bytes / 1000 ** step, locale, '1.0-1')} ${UNITS[step]}`;
};
