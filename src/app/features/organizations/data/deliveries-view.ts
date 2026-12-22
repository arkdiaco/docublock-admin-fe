import type { DeliveryPackage, DeliveryState, OrgDelivery } from './deliveries.models';

export const DELIVERY_RECIPIENTS_MAX = 50;
export const DELIVERY_SUBJECT_MAX = 500;
export const DELIVERY_MESSAGE_MAX = 20_000;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;

const STATES: Record<DeliveryState, string> = {
  preparing: 'trial',
  sending: 'trial',
  sent: 'active',
  failed: 'suspended',
  revoked: 'closed',
};

export const recipientsOf = (text: string): string[] => [
  ...new Set(
    text
      .split(/[\s,;]+/)
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  ),
];

export const invalidRecipients = (recipients: string[]): string[] => recipients.filter((email) => !EMAIL.test(email));

export const deliveryStateOf = (state: DeliveryState): string => STATES[state] ?? 'closed';

export const isDeliveryOpen = (delivery: OrgDelivery): boolean =>
  delivery.state === 'preparing' || delivery.state === 'sending';

export const progressKeyOf = (delivery: OrgDelivery): string | null => {
  if (!isDeliveryOpen(delivery)) return null;
  if (!delivery.package) return 'deliv.progress.queued';
  return delivery.package.state === 'running' ? 'deliv.progress.running' : 'deliv.progress.leaving';
};

export const packagePercentOf = (item: DeliveryPackage): number =>
  item.total === 0 ? 0 : Math.min(100, Math.floor((item.processed / item.total) * 100));

export const canRetry = (delivery: OrgDelivery): boolean => delivery.state === 'failed';

export const canRevoke = (delivery: OrgDelivery): boolean => {
  if (delivery.state === 'preparing') return true;
  if (delivery.state === 'sent') return !!delivery.package?.url;
  return delivery.state === 'failed' && delivery.error === 'CORREO_NO_ENVIADO' && !!delivery.package?.url;
};
