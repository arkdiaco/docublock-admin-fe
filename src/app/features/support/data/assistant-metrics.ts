import { dayEnd, dayStart } from '../../billing/data/billing-view';
import type { BarListItem } from '../../../shared/ui/bar-list.component';
import type { AssistantActionStatus, AssistantMetrics } from './support.models';
import { ACTION_STATUS_FAMILY, reasonKeyOf, topicKeyOf } from './assistant-review';

export interface AssistantMetricsFilters {
  from: string;
  to: string;
  organizationId: string | null;
}

export interface AssistantMetricsRequest {
  from?: string;
  to?: string;
  organizationId?: string;
}

type Label = (key: string, params?: Record<string, unknown>) => string;

export const metricsRangeInvalid = ({ from, to }: AssistantMetricsFilters): boolean =>
  !!from && !!to && from > to;

export const metricsRequestOf = ({
  from,
  to,
  organizationId,
}: AssistantMetricsFilters): AssistantMetricsRequest => ({
  ...(from ? { from: dayStart(from) } : {}),
  ...(to ? { to: dayEnd(to) } : {}),
  ...(organizationId ? { organizationId } : {}),
});

export const percentOf = (part: number, total: number): string =>
  total > 0 ? `${Math.round((part / total) * 100)} %` : '—';

export const topicBarsOf = ({ topics }: AssistantMetrics, label: Label): BarListItem[] =>
  topics.map(({ topic, attended, solvedAlone, handedOver }) => ({
    key: topic ?? 'none',
    label: label(topicKeyOf(topic) ?? 'support.am.noTopic'),
    value: attended,
    valueText: String(attended),
    note: label('support.am.topicNote', { solved: solvedAlone, handed: handedOver }),
  }));

export const reasonBarsOf = ({ reasons }: AssistantMetrics, label: Label): BarListItem[] =>
  reasons.map(({ reason, count }) => ({
    key: reason ?? 'none',
    label: label(reasonKeyOf(reason) ?? 'support.am.noReason'),
    value: count,
    valueText: String(count),
  }));

export const actionBarsOf = ({ actions }: AssistantMetrics, label: Label): BarListItem[] =>
  (Object.keys(ACTION_STATUS_FAMILY) as AssistantActionStatus[])
    .filter((status) => actions[status] > 0)
    .map((status) => ({
      key: status,
      label: label(`support.assistant.actionStatus.${status}`),
      value: actions[status],
      valueText: String(actions[status]),
    }));
