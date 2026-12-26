import type { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { metricsRequestOf } from '../data/assistant-metrics';
import type { AssistantMetrics } from '../data/support.models';
import { AssistantMetricsComponent } from './assistant-metrics.component';
import { conPermisos, configurar } from './support-test-kit';

const URL = '/platform/support/metrics/assistant';
const metrics: AssistantMetrics = {
  attended: 20,
  solvedAlone: 11,
  confirmed: 8,
  closedByInactivity: 3,
  handedOver: 7,
  reopened: 2,
  avgFirstResponseSeconds: 42,
  topics: [{ topic: 'OTP_NO_LLEGA', attended: 12, solvedAlone: 9, handedOver: 2 }],
  reasons: [
    { reason: 'person_requested', count: 5 },
    { reason: null, count: 2 },
  ],
  actions: { proposed: 0, running: 0, done: 4, declined: 1, failed: 0 },
};

describe('Operación › Soporte › asistente', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    http = await configurar();
    conPermisos(['platform:operations']);
  });

  afterEach(() => http.verify());

  const montar = async (body: AssistantMetrics | null) => {
    const fixture = TestBed.createComponent(AssistantMetricsComponent);
    fixture.detectChanges();
    const request = http.expectOne(URL);
    expect(request.request.params.keys()).toEqual([]);
    if (body) request.flush(body);
    else request.flush(null, { status: 500, statusText: 'x' });
    const host = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('db-section-loader')).toBeNull();
    });
    return host;
  };

  it('muestra cuánto resolvió sola, cuánto pasó y por qué, sin llaves crudas', async () => {
    const host = await montar(metrics);
    const text = host.textContent;
    expect(text).toContain('55 %');
    expect(text).toContain('8 confirmados');
    expect(text).toContain('35 %');
    expect(text).toContain('42 s');
    expect(text).toContain('No llega el código');
    expect(text).toContain('Pidió hablar con una persona');
    expect(host.querySelectorAll('.am__card')[2].querySelectorAll('li')).toHaveLength(2);
    expect(text).not.toMatch(/support\.|vcon\./);
  });

  it('sin tickets lo dice, y si falla deja reintentar', async () => {
    const empty = await montar({ ...metrics, attended: 0 });
    expect(empty.querySelector('db-stat-band')).toBeNull();
    const failed = await montar(null);
    failed.querySelector<HTMLButtonElement>('.bl__panel button')!.click();
    http.expectOne(URL).flush(metrics);
  });

  it('las fechas cubren el día completo y vacías no recortan', () => {
    const filters = { from: '', to: '', organizationId: null };
    expect(metricsRequestOf(filters)).toEqual({});
    const day = metricsRequestOf({ ...filters, from: '2026-12-01', to: '2026-12-01' });
    expect(Date.parse(day.to!) - Date.parse(day.from!)).toBeGreaterThan(86_390_000);
  });
});
