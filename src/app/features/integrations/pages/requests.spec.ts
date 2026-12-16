import type { HttpTestingController } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Router } from '@angular/router';
import { conPermisos, configurar } from '../../catalogs/pages/catalogs-test-kit';
import { activityKeyOf } from '../../overview/data/activity-actions';
import type { RequestDetail, RequestRow } from '../data/requests.models';
import { RequestsComponent } from './requests.component';

const LLAVE_CRUDA = /\b(ireq|dlv|nav|common|orgPicker)\.[a-zA-Z]/;
const BASE = '/platform/integrations/requests';
const ORG = '6a979ef858233f68f8ba543a';
const DOC = '6b979ef858233f68f8ba5431';

const FILA: RequestRow = {
  id: 'p1',
  operation: 'pdf',
  receivedAt: '2026-12-16T10:00:00.000Z',
  durationMs: 420,
  status: 400,
  outcome: 'rejected',
  organizationId: ORG,
  organizationName: 'Org Uno',
  organizationVerified: true,
  credential: 'api_key',
  bytes: 1_500,
  documentName: 'Contrato de prueba',
  fileKinds: ['pdf'],
  documentCount: 0,
};

const DETALLE: RequestDetail = {
  ...FILA,
  path: '/api/documents/create-pdf-base64',
  ip: '200.1.2.3',
  userAgent: 'integrador/1.0',
  requestId: 'r-1',
  bodyFormat: 'json',
  body: '{"name":"Contrato de prueba","sobra":1}',
  bodyTruncated: false,
  files: [
    {
      path: 'baseFile',
      filename: 'contrato.pdf',
      detected: 'pdf',
      bytes: 2_000_000,
      sha256: 'a'.repeat(64),
      validBase64: true,
      dataPrefix: false,
      complete: false,
    },
  ],
  response: '{"message":["property sobra should not exist"]}',
  responseTruncated: false,
  documents: [],
};

const asentar = async (fixture: ComponentFixture<unknown>): Promise<void> => {
  await fixture.whenStable();
  fixture.detectChanges();
};

const lista = (http: HttpTestingController) => http.expectOne((req) => req.url.endsWith(BASE) && req.method === 'GET');

const montar = async (
  data: RequestRow[] = [FILA],
  nextCursor: string | null = null,
  permisos = ['platform:operations', 'platform:clients'],
) => {
  const http = await configurar();
  conPermisos(permisos);
  const fixture = TestBed.createComponent(RequestsComponent);
  lista(http).flush({ data, nextCursor });
  await asentar(fixture);
  return { fixture, http, root: fixture.nativeElement as HTMLElement };
};

const abrir = async (
  { fixture, http, root }: Awaited<ReturnType<typeof montar>>,
  detalle: Partial<RequestDetail> = {},
): Promise<string> => {
  root.querySelector<HTMLButtonElement>('button.bl-row')?.click();
  await asentar(fixture);
  http.expectOne(`${BASE}/p1`).flush({ ...DETALLE, ...detalle });
  await asentar(fixture);
  return root.querySelector('db-modal-shell')?.textContent ?? '';
};

const botonCon = (root: HTMLElement, texto: string) =>
  [...root.querySelectorAll<HTMLButtonElement>('button')].filter((b) => b.textContent?.trim().startsWith(texto));

describe('Integraciones: peticiones', () => {
  it('lista organización, documento, tipo, resultado y código, sin llaves crudas', async () => {
    const { root, http } = await montar();
    const texto = root.textContent ?? '';
    for (const visible of ['Org Uno', 'Contrato de prueba', 'PDF', 'Rechazada', '400']) {
      expect(texto).toContain(visible);
    }
    expect(texto).toContain('30 días');
    expect(texto).not.toMatch(LLAVE_CRUDA);
    http.verify();
  });

  it('una petición sin organización y una sin verificar lo dicen', async () => {
    const { root } = await montar([
      { ...FILA, organizationId: null, organizationName: null, organizationVerified: false, documentName: null },
      { ...FILA, id: 'p2', organizationVerified: false },
    ]);
    const filas = [...root.querySelectorAll('.bl-row')].map((fila) => fila.textContent);
    expect(filas[0]).toContain('Sin identificar');
    expect(filas[0]).toContain('Sin nombre');
    expect(filas[0]).not.toContain('No verificada');
    expect(filas[1]).toContain('Org Uno');
    expect(filas[1]).toContain('No verificada');
  });

  it('una masiva dice cuántos documentos se crearon; una de uno solo, no', async () => {
    const { root } = await montar([
      { ...FILA, operation: 'massive_pdf', outcome: 'created', documentCount: 12 },
      { ...FILA, id: 'p2', outcome: 'created', documentCount: 1 },
    ]);
    const filas = [...root.querySelectorAll('.bl-row')].map((fila) => fila.textContent);
    expect(filas[0]).toContain('12 documentos creados');
    expect(filas[1]).not.toContain('documentos creados');
  });

  it('filtra por resultado y por tipo, y vuelve a la primera página', async () => {
    const { fixture, http, root } = await montar([FILA], 'c2');
    botonCon(root, 'Página siguiente')[0].click();
    await asentar(fixture);
    const segunda = lista(http);
    expect(segunda.request.params.get('cursor')).toBe('c2');
    segunda.flush({ data: [FILA], nextCursor: null });
    await asentar(fixture);
    botonCon(root, 'Rechazadas')[0].click();
    await asentar(fixture);
    const filtrada = lista(http);
    expect(filtrada.request.params.get('outcome')).toBe('rejected');
    expect(filtrada.request.params.has('cursor')).toBe(false);
    filtrada.flush({ data: [], nextCursor: null });
    await asentar(fixture);
    expect(root.textContent).toContain('Ninguna petición con estos filtros');
    const pagina = fixture.componentInstance as unknown as {
      operation: unknown;
      setFilter: (filter: unknown, value: string) => void;
    };
    pagina.setFilter(pagina.operation, 'word');
    expect(lista(http).request.params.get('operation')).toBe('word');
  });

  it('abre con la organización y el resultado del enlace', async () => {
    const http = await configurar();
    conPermisos(['platform:operations']);
    await TestBed.inject(Router).navigateByUrl(`/?organizacion=${ORG}&vista=failed`);
    TestBed.createComponent(RequestsComponent);
    const { params } = lista(http).request;
    expect(params.get('organizationId')).toBe(ORG);
    expect(params.get('outcome')).toBe('failed');
  });

  it('sin peticiones explica que aparecen al llegar', async () => {
    const { root } = await montar([]);
    expect(root.textContent).toContain('Todavía no hay peticiones');
  });

  it('si el bridge no responde lo dice y deja reintentar', async () => {
    const http = await configurar();
    conPermisos(['platform:operations']);
    const fixture = TestBed.createComponent(RequestsComponent);
    lista(http).flush({ code: 'BRIDGE_NO_DISPONIBLE' }, { status: 503, statusText: 'No disponible' });
    await asentar(fixture);
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(texto).toContain('El servicio de integraciones no responde');
    expect(texto).toContain('Reintentar');
  });

  it('el detalle muestra lo que llegó, lo que se respondió y qué le pasa al archivo', async () => {
    const texto = await abrir(await montar());
    for (const visible of [
      '"sobra": 1',
      'property sobra should not exist',
      'contrato.pdf',
      'El PDF llegó incompleto',
      '200.1.2.3',
      'integrador/1.0',
    ]) {
      expect(texto).toContain(visible);
    }
    expect(texto).toContain('No se creó ningún documento');
    expect(texto).not.toMatch(LLAVE_CRUDA);
  });

  it('solo dice que la llave fue rechazada cuando la respuesta fue por la llave', async () => {
    const rechazada = await abrir(await montar(), { organizationVerified: false, status: 401 });
    expect(rechazada).toContain('No verificada: la llave fue rechazada');
    TestBed.resetTestingModule();
    const malEscrita = await abrir(await montar(), { organizationVerified: false, status: 400 });
    expect(malEscrita).toContain('No verificada: no se alcanzó a revisar la llave');
    expect(malEscrita).not.toContain('la llave fue rechazada');
  });

  it('cada documento creado abre su ficha', async () => {
    const montado = await montar([{ ...FILA, outcome: 'created', status: 201 }]);
    await abrir(montado, { documents: [{ id: DOC, name: 'Contrato', code: 'GR-1' }] });
    const enlaces = [...montado.root.querySelectorAll<HTMLAnchorElement>('db-modal-shell a')];
    expect(enlaces.find((a) => a.textContent?.includes('GR-1'))?.getAttribute('href')).toContain(DOC);
  });

  it('sin permiso de Clientes la organización no es un enlace que termine en un 403', async () => {
    const montado = await montar([FILA], null, ['platform:operations']);
    expect(await abrir(montado)).toContain('Org Uno');
    const enlaces = [...montado.root.querySelectorAll('db-modal-shell a')];
    expect(enlaces.some((a) => a.textContent?.includes('Org Uno'))).toBe(false);
  });

  it('avisa si el contenido se cortó o no se pudo leer', async () => {
    expect(await abrir(await montar(), { bodyTruncated: true })).toContain('Se guardó solo una parte');
    TestBed.resetTestingModule();
    expect(await abrir(await montar(), { body: '', bodyFormat: 'unread', files: [] })).toContain(
      'No se pudo leer el contenido',
    );
  });

  it('copia lo que llegó', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const montado = await montar();
    await abrir(montado);
    botonCon(montado.root, 'Copiar')[0].click();
    await asentar(montado.fixture);
    expect(writeText).toHaveBeenCalledWith('{\n  "name": "Contrato de prueba",\n  "sobra": 1\n}');
    expect(botonCon(montado.root, 'Copiado')).toHaveLength(1);
  });

  it('una petición que ya se borró lo explica', async () => {
    const { fixture, http, root } = await montar();
    root.querySelector<HTMLButtonElement>('button.bl-row')?.click();
    await asentar(fixture);
    http.expectOne(`${BASE}/p1`).flush({ code: 'REQUEST_LOG_NOT_FOUND' }, { status: 404, statusText: 'No existe' });
    await asentar(fixture);
    expect(root.querySelector('db-modal-shell')?.textContent).toContain('ya se borró');
  });

  it('abrir una petición se lee en la actividad', () => {
    expect(activityKeyOf('integrations.request_view')).toBe('act.integrations.request_view');
  });
});
