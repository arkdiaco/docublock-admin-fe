import type { StateFamily } from './ticket-view';
import type {
  AssistantActionStatus,
  AssistantStage,
  AssistantTopic,
  EscalationReason,
  TicketSummary,
} from './support.models';

export const ASSISTANT_STAGE_FAMILY: Record<AssistantStage, StateFamily> = {
  attending: 'trial',
  waiting_person: 'warning',
  with_person: 'trial',
  solved_alone: 'active',
  closed_by_person: 'closed',
};

export const ASSISTANT_TOPICS: readonly AssistantTopic[] = [
  'FIRMANTE_DUPLICADO',
  'FIRMANTE_CORREGIR',
  'BIOMETRIA_FOTO',
  'DATOS_NO_COINCIDEN',
  'OTP_NO_LLEGA',
  'FIRMA_NO_SE_REFLEJA',
  'APROBACION_EVIDENCIAS',
  'GESTION_DOCUMENTO',
  'CUPO_PLAN',
  'FACTURA_PAGO',
  'REP_LEGAL_SELLO',
  'ORGANIZACION_USUARIOS',
  'PERMISOS_ROLES',
  'PLANTILLAS',
  'CATALOGOS_FORMULARIO',
  'ACCESO_PANTALLA',
  'COMO_SE_HACE',
  'SOLICITUD_FUNCIONALIDAD',
  'ACOMPANAMIENTO',
  'FALLA_PLATAFORMA',
  'PRUEBA_O_DUPLICADO',
  'OTRO',
];

export const ESCALATION_REASONS: readonly EscalationReason[] = [
  'fraud',
  'legal',
  'incident',
  'person_requested',
  'condition_failed',
  'action_needed',
  'unexplained',
  'session_needed',
  'assistant_unavailable',
];

export const ACTION_STATUS_FAMILY: Record<AssistantActionStatus, StateFamily> = {
  proposed: 'trial',
  running: 'warning',
  done: 'active',
  declined: 'closed',
  failed: 'suspended',
};

export const actionStatusKeyOf = (status: unknown): string | null =>
  typeof status === 'string' && status in ACTION_STATUS_FAMILY
    ? `support.assistant.actionStatus.${status}`
    : null;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const reasonKeyOf = (reason: unknown): string | null =>
  ESCALATION_REASONS.includes(reason as EscalationReason)
    ? `support.assistant.reason.${reason as string}`
    : null;

export const topicKeyOf = (topic: unknown): string | null =>
  ASSISTANT_TOPICS.includes(topic as AssistantTopic)
    ? `support.assistant.topic.${topic as string}`
    : null;

export const assistantLineKeyOf = (ticket: Pick<TicketSummary, 'metadata'>): string | null => {
  const work = ticket.metadata['assistant'];
  if (!isRecord(work)) return null;
  const escalation = work['escalation'];
  return (isRecord(escalation) && reasonKeyOf(escalation['reason'])) || topicKeyOf(work['topic']);
};
