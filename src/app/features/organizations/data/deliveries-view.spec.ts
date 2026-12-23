import type { DeliveryPackage, OrgDelivery } from './deliveries.models';
import {
  canRetry,
  canRevoke,
  deliveryStateOf,
  isDeliveryOpen,
  invalidRecipients,
  packagePercentOf,
  progressKeyOf,
  recipientsOf,
} from './deliveries-view';

const paquete = (over: Partial<DeliveryPackage> = {}): DeliveryPackage => ({
  id: 'p-1',
  state: 'done',
  total: 10,
  processed: 10,
  parts: [],
  omitted: [],
  incomplete: [],
  expiresAt: '2027-01-21T15:00:00.000Z',
  expired: false,
  url: 'https://core/x',
  ...over,
});

const envio = (over: Partial<OrgDelivery> = {}): OrgDelivery => ({
  id: 'd-1',
  state: 'sent',
  recipients: ['ana@e2e.test'],
  subject: 'Tus documentos',
  message: 'Hola',
  error: null,
  createdAt: '2026-12-22T15:00:00.000Z',
  createdByName: 'Marta Vidal',
  sentAt: '2026-12-22T15:02:00.000Z',
  revokedAt: null,
  revokedByName: null,
  package: paquete(),
  ...over,
});

describe('Envío de documentos: reglas de la pantalla', () => {
  it('separa los correos por coma, punto y coma, espacio o línea, sin repetir', () => {
    expect(recipientsOf(' ana@e2e.test, ANA@e2e.test;luis@e2e.test\nsol@e2e.test ')).toEqual([
      'ana@e2e.test',
      'luis@e2e.test',
      'sol@e2e.test',
    ]);
    expect(recipientsOf('  ')).toEqual([]);
  });

  it('señala los correos mal escritos', () => {
    expect(invalidRecipients(['ana@e2e.test', 'luis@', 'sol'])).toEqual(['luis@', 'sol']);
  });

  it('cada estado tiene su color de la casa', () => {
    expect(['preparing', 'sending', 'sent', 'failed', 'revoked'].map((s) => deliveryStateOf(s as OrgDelivery['state']))).toEqual([
      'trial',
      'trial',
      'active',
      'suspended',
      'closed',
    ]);
  });

  it('dice en qué va lo que todavía no sale', () => {
    expect(progressKeyOf(envio({ state: 'preparing', package: null }))).toBe('deliv.progress.queued');
    expect(progressKeyOf(envio({ state: 'preparing', package: paquete({ state: 'running' }) }))).toBe('deliv.progress.running');
    expect(progressKeyOf(envio({ state: 'preparing' }))).toBe('deliv.progress.leaving');
    expect(progressKeyOf(envio({ state: 'sending' }))).toBe('deliv.progress.leaving');
    expect(progressKeyOf(envio())).toBeNull();
    expect(packagePercentOf(paquete({ processed: 3 }))).toBe(30);
    expect(packagePercentOf(paquete({ total: 0, processed: 0 }))).toBe(0);
  });

  it('solo se reintenta lo que falló y se anula lo que espera o sigue vigente', () => {
    expect(canRetry(envio({ state: 'failed' }))).toBe(true);
    expect(canRetry(envio())).toBe(false);
    expect(canRevoke(envio())).toBe(true);
    expect(canRevoke(envio({ state: 'preparing', package: null }))).toBe(true);
    expect(canRevoke(envio({ package: paquete({ expired: true, url: null }) }))).toBe(false);
    expect(canRevoke(envio({ state: 'sending' }))).toBe(false);
    expect(canRevoke(envio({ state: 'revoked' }))).toBe(false);
    expect(canRevoke(envio({ state: 'failed', error: 'CORREO_NO_ENVIADO' }))).toBe(true);
    expect(canRevoke(envio({ state: 'failed', error: 'PREPARACION_FALLIDA', package: paquete({ state: 'failed', url: null }) }))).toBe(false);
  });

  it('sabe cuándo seguir preguntando', () => {
    expect(isDeliveryOpen(envio({ state: 'preparing' }))).toBe(true);
    expect(isDeliveryOpen(envio({ state: 'sending' }))).toBe(true);
    expect(isDeliveryOpen(envio())).toBe(false);
  });
});
