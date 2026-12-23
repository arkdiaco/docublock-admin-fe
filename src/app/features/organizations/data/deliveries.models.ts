export type DeliveryState = 'preparing' | 'sending' | 'sent' | 'failed' | 'revoked';
export type DeliveryError = 'PREPARACION_FALLIDA' | 'SIN_DOCUMENTOS' | 'ENLACE_VENCIDO' | 'CORREO_NO_ENVIADO';

export interface DeliveryPackage {
  id: string;
  state: 'running' | 'done' | 'failed';
  total: number;
  processed: number;
  parts: { index: number; bytes: number; documents: number }[];
  omitted: { id: string; code: string | null; name: string; reason: 'MUY_GRANDE' | 'NO_DISPONIBLE' }[];
  incomplete: { id: string; code: string | null; name: string; missing: string[] }[];
  expiresAt: string | null;
  expired: boolean;
  url: string | null;
}

export interface OrgDelivery {
  id: string;
  state: DeliveryState;
  recipients: string[];
  subject: string;
  message: string;
  error: DeliveryError | null;
  createdAt: string;
  createdByName: string | null;
  sentAt: string | null;
  revokedAt: string | null;
  revokedByName: string | null;
  package: DeliveryPackage | null;
}

export interface DeliveryBody {
  recipients: string[];
  subject: string;
  message: string;
}

export interface DeliveryDraft {
  to: string;
  subject: string;
  message: string;
}
