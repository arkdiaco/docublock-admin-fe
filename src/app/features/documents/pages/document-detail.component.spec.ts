import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import {
  provideTranslateService,
  TranslateLoader,
  TranslateService,
  type TranslationObject,
} from '@ngx-translate/core';
import { MessageService } from 'primeng/api';
import { of, type Observable } from 'rxjs';
import es from '../../../../../public/i18n/es.json';
import { AuthStore } from '../../../core/auth/auth.store';
import { API_BASE_URL } from '../../../core/config/api.tokens';
import { sectionPath } from '../../../core/layout/console-nav';
import { DialogService } from '../../../core/ui/dialog.service';
import { NotificationService } from '../../../core/ui/notification.service';
import type { ActionMenuItem } from '../../../shared/ui/action-menu.component';
import { SignerCandidatePickerComponent } from '../components/signer-candidate-picker.component';
import { DocumentSignersComponent } from '../components/document-signers.component';
import type {
  PlatformDocumentDetail,
  PlatformSigner,
  RequestedAttachment,
  TraceEvent,
} from '../data/documents.models';
import { platformSigner } from '../documents-test-kit';
import { DocumentDetailComponent } from './document-detail.component';

class CatalogoEspanol implements TranslateLoader {
  getTranslation(): Observable<TranslationObject> {
    return of(es as unknown as TranslationObject);
  }
}

const detail = (over: Partial<PlatformDocumentDetail> = {}): PlatformDocumentDetail => ({
  id: 'd1',
  name: 'Contrato de arriendo',
  code: 'CA-0001',
  kind: 'WEB',
  portal: 'docublock',
  organization: { id: 'o1', businessName: 'Notaría 14' },
  owner: { id: 'u1', names: 'Marta Vidal' },
  status: { progress: 2, state: 0, label: 'parcialmente firmado' },
  signedCount: 2,
  signerCount: 2,
  anchored: false,
  createdAt: '2026-10-20T10:00:00.000Z',
  enabledValidations: {
    identityValid: true,
    biometricValid: false,
    checkDataRegistry: true,
    registryCredits: { unlimited: false, remaining: 7 },
  },
  signers: [
    platformSigner({ identityId: 'i1', name: 'Ana Ruiz', email: 'ana@x.co', checked: true }),
    platformSigner({
      identityId: 'i2',
      name: 'Luis Mora',
      order: 2,
      checked: true,
      signingAttempts: 3,
      blocked: true,
      checks: {
        liveness: { sessionId: 's', passed: true, confidence: 98 },
        providerResponses: [],
      },
    }),
  ],
  versions: [
    {
      id: 'v1',
      index: 1,
      checksum: 'a'.repeat(64),
      signatureProgress: '1',
      createdAt: '2026-10-20T10:00:00.000Z',
    },
    {
      id: 'v2',
      index: 2,
      checksum: 'b'.repeat(64),
      signatureProgress: '2',
      createdAt: '2026-10-21T10:00:00.000Z',
    },
  ],
  turn: { order: 2, onHold: false, pending: 0 },
  fields: [],
  attachments: [],
  principalFolder: false,
  sourceTemplates: [],
  ...over,
});

const stubObjectUrls = () => {
  const urls = URL as unknown as Record<string, unknown>;
  const before = { create: urls['createObjectURL'], revoke: urls['revokeObjectURL'] };
  urls['createObjectURL'] = vi.fn(() => 'blob:prueba');
  urls['revokeObjectURL'] = vi.fn();
  return () => {
    urls['createObjectURL'] = before.create;
    urls['revokeObjectURL'] = before.revoke;
  };
};

const events: TraceEvent[] = [
  {
    type: 'admin.document_finalized',
    timestamp: '2026-10-22T10:00:00.000Z',
    actor: { type: 'system' },
    details: { reason: 'pedido' },
  },
  {
    type: 'algo.nuevo',
    timestamp: '2026-10-21T10:00:00.000Z',
    actor: { type: 'signer', name: 'Ana Ruiz', ip: '10.0.0.1' },
  },
];

describe('Operación › Documentos › ficha', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        MessageService,
        provideTranslateService({
          loader: { provide: TranslateLoader, useClass: CatalogoEspanol },
          fallbackLang: 'es',
        }),
        { provide: API_BASE_URL, useValue: 'http://api.test/api/core' },
      ],
    }).compileComponents();
    TestBed.inject(TranslateService).use('es');
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  const conPermisos = (permisos: string[]) =>
    TestBed.inject(AuthStore).setProfile({
      user: {
        id: 'u1',
        names: 'Marta',
        surNames: 'Vidal',
        email: 'marta@docublock.co',
        identification: '',
        imageProfile: null,
      },
      platformStaff: true,
      platformPermissions: permisos,
    });

  const montar = async (
    body: PlatformDocumentDetail | null = detail(),
    trace: TraceEvent[] = events,
  ) => {
    const fixture = TestBed.createComponent(DocumentDetailComponent);
    fixture.componentRef.setInput('id', 'd1');
    fixture.detectChanges();
    const req = http.expectOne('/platform/documents/d1');
    if (body) req.flush(body);
    else req.flush({ code: 'DOCUMENTO_NO_ENCONTRADO' }, { status: 404, statusText: 'Not Found' });
    http
      .expectOne('/platform/documents/d1/traceability')
      .flush({ documentId: 'd1', total: trace.length, events: trace });
    const host = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('db-section-loader')).toBeNull();
    });
    return { fixture, host };
  };

  const tab = (host: HTMLElement, label: string) =>
    [...host.querySelectorAll<HTMLButtonElement>('db-underline-tabs .tab')].find((t) =>
      t.textContent?.includes(label),
    )!;

  const boton = (host: HTMLElement, label: string) =>
    [...host.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes(label),
    )!;

  it('cabecera, resumen y pestañas con conteos; solo lectura no ofrece acciones', async () => {
    conPermisos(['platform:operations']);
    const { host } = await montar();
    expect(host.querySelector('.rec__name')?.textContent?.trim()).toBe('Contrato de arriendo');
    expect(host.querySelector('.rec__card')?.textContent).toContain('En progreso');
    expect(host.querySelector('.rec__meta')?.textContent).toContain('CA-0001');
    expect(host.querySelector('.sm__dl')?.textContent).toContain('Marta Vidal');
    expect(host.querySelector('db-underline-tabs')?.textContent).toContain('Firmantes2');
    const acciones = host.querySelector('.dd__actions')?.textContent ?? '';
    expect(acciones).toContain('Datos completos');
    expect(acciones).toContain('Expediente');
    expect(acciones).not.toContain('Acciones del documento');
    expect(host.textContent).not.toMatch(/\b(docs|nav|common)\.[a-zA-Z]/);
  });

  it('con acceso a Plataforma ofrece «Ver fallos», que abre Fallos filtrado por este documento', async () => {
    conPermisos(['platform:operations', 'platform:platform']);
    const { host } = await montar();
    const enlace = [...host.querySelectorAll<HTMLAnchorElement>('.dd__actions a')].find((a) =>
      a.textContent?.includes('Ver fallos'),
    );
    expect(enlace?.getAttribute('href')).toBe('/plataforma/fallos?documento=d1');
  });

  it('sin acceso a Plataforma no ofrece «Ver fallos»', async () => {
    conPermisos(['platform:operations']);
    const { host } = await montar();
    expect(host.querySelector('.dd__actions')?.textContent).not.toContain('Ver fallos');
  });

  it('el resumen dice origen, plantilla, agrupación, turno del core, plazo, campos, integración y adjuntos', async () => {
    conPermisos(['platform:operations']);
    const { host } = await montar(
      detail({
        kind: 'API',
        portal: 'arkdia',
        template: { id: 't1', name: 'Arriendo', code: 'AR' },
        directory: { id: 'dir', name: 'Comercial' },
        folder: { id: 'd0', name: 'Contrato', code: 'CA-0000' },
        block: { id: 'b1', name: 'Paquete', signatureMode: 'independent', documents: 3 },
        flow: { flowId: 'f1', flowName: 'Vinculación', processId: 'p1', processName: 'Proceso 12' },
        turn: { order: 1, onHold: false, pending: 0 },
        signing: { deadline: '2026-12-31T00:00:00.000Z', reminders: { everyHours: 24, max: 3 } },
        quotaConsumedAt: '2026-10-22T10:00:00.000Z',
        fields: [{ name: 'ciudad', value: 'Cali' }],
        relatedInfo: { externalRef: 'PO-1' },
        attachments: [
          { index: 0, name: 'Anexo técnico', merge: true, available: true },
          { index: 1, name: 'Foto', merge: false, available: false },
        ],
      }),
    );
    const text = host.querySelector('dba-document-summary')?.textContent ?? '';
    for (const part of [
      'API',
      'Arkdia',
      'Arriendo · AR',
      'Comercial',
      'Contrato · CA-0000',
      'Paquete',
      'Firma por documento · 3 documentos',
      'Vinculación',
      'Proceso: Proceso 12',
      'Nadie por firmar en este turno',
      'Cada 24 h · hasta 3',
      'Sin tope',
      'ciudad',
      'Cali',
      'externalRef',
      'PO-1',
      'Anexo técnico',
      'Se une al PDF',
      'Sin archivo',
    ]) {
      expect(text, part).toContain(part);
    }
    expect(
      host.querySelector('dba-document-summary a[href="/operacion/documentos/d0"]'),
    ).not.toBeNull();
    expect(text).not.toMatch(/\b(docs|nav|common)\.[a-zA-Z]/);
  });

  it('sin política de firma ni datos dice qué aplica en vez de quedar en blanco', async () => {
    conPermisos(['platform:operations']);
    const { host } = await montar();
    const text = host.querySelector('dba-document-summary')?.textContent ?? '';
    for (const part of [
      'Web',
      'Docublock',
      'Sin plazo',
      'Los de la plataforma',
      'Sin tope',
      'Sin cobro registrado',
      'El documento no tiene campos llenos.',
      'Sin datos de la integración.',
      'El documento no tiene adjuntos.',
    ]) {
      expect(text, part).toContain(part);
    }
  });

  it('«Datos completos» muestra lo guardado sin secretos y dice qué se ocultó', async () => {
    conPermisos(['platform:operations']);
    const { fixture, host } = await montar();
    boton(host, 'Datos completos').click();
    fixture.detectChanges();
    http.expectOne('/platform/documents/d1/raw').flush({
      id: 'd1',
      data: { code: 'CA-0001', relatedInfo: { externalRef: 'R-1' } },
      hidden: [
        { path: 'token', reason: 'secret' },
        { path: 'pattern', reason: 'html' },
      ],
    });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('.raw__code')?.textContent).toContain('"externalRef": "R-1"');
    });
    const ocultos = host.querySelector('.raw__hidden')?.textContent ?? '';
    expect(ocultos).toContain('Secretos');
    expect(ocultos).toContain('token');
    expect(ocultos).toContain('HTML de la plantilla');
    expect(host.textContent).not.toMatch(/\b(docs|nav|common)\.[a-zA-Z]/);
  });

  it('el certificado se abre en otra pestaña, y un archivo perdido dice por qué', async () => {
    conPermisos(['platform:operations']);
    const { fixture, host } = await montar(
      detail({ certificate: { sha256: 'c'.repeat(64), issuedAt: '2026-10-22T10:00:00.000Z' } }),
    );
    const restore = stubObjectUrls();
    const pestana = { location: { href: '' }, close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue(pestana as unknown as Window);
    boton(host, 'Ver certificado').click();
    http.expectOne('/platform/documents/d1/certificate/file').flush(new Blob(['%PDF']));
    await vi.waitFor(() => expect(pestana.location.href).toBe('blob:prueba'));
    const mal = vi.spyOn(TestBed.inject(NotificationService), 'error');
    fixture.detectChanges();
    boton(host, 'Ver certificado').click();
    http
      .expectOne('/platform/documents/d1/certificate/file')
      .flush(new Blob([JSON.stringify({ code: 'ARCHIVO_NO_DISPONIBLE' })]), {
        status: 404,
        statusText: 'Not Found',
      });
    await vi.waitFor(() =>
      expect(mal).toHaveBeenCalledWith('El archivo no está en el almacenamiento.'),
    );
    expect(pestana.close).toHaveBeenCalled();
    restore();
  });

  it('el expediente se descarga con el nombre que manda el core', async () => {
    conPermisos(['platform:operations']);
    const { host } = await montar();
    const restore = stubObjectUrls();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const agregado = vi.spyOn(document.body, 'appendChild');
    boton(host, 'Expediente').click();
    http.expectOne('/platform/documents/d1/bundle').flush(new Blob(['zip']), {
      headers: { 'content-disposition': 'attachment; filename="expediente-CA-0001.zip"' },
    });
    await vi.waitFor(() => {
      const enlace = agregado.mock.calls
        .map(([node]) => node)
        .find((node): node is HTMLAnchorElement => node instanceof HTMLAnchorElement);
      expect(enlace?.download).toBe('expediente-CA-0001.zip');
    });
    restore();
  });

  it('la ficha muestra el radicado y descarga su constancia también con solo lectura', async () => {
    conPermisos(['platform:operations']);
    const { fixture, host } = await montar(
      detail({
        status: { progress: 3, state: 0, label: 'firmado' },
        filing: {
          requested: true,
          number: 'NT-2026-000123',
          filedAt: '2026-11-19T15:30:00.000Z',
          folios: 4,
          annexes: 1,
        },
      }),
    );
    const card = [...host.querySelectorAll<HTMLElement>('dba-document-summary .sm__card')].find(
      (section) => section.querySelector('h2')?.textContent?.includes('Radicación'),
    )!;
    expect(card).toBeDefined();
    for (const part of ['NT-2026-000123', 'Folios', '4', 'Anexos', '1', 'Radicado el']) {
      expect(card.textContent, part).toContain(part);
    }
    const restore = stubObjectUrls();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const agregado = vi.spyOn(document.body, 'appendChild');
    boton(card, 'Constancia de radicación').click();
    http.expectOne('/platform/documents/d1/filing-certificate').flush(new Blob(['%PDF']), {
      headers: { 'content-disposition': 'attachment; filename="constancia-NT-2026-000123.pdf"' },
    });
    await vi.waitFor(() => {
      const enlace = agregado.mock.calls
        .map(([node]) => node)
        .find((node): node is HTMLAnchorElement => node instanceof HTMLAnchorElement);
      expect(enlace?.download).toBe('constancia-NT-2026-000123.pdf');
    });

    const mal = vi.spyOn(TestBed.inject(NotificationService), 'error');
    fixture.detectChanges();
    boton(card, 'Constancia de radicación').click();
    http
      .expectOne('/platform/documents/d1/filing-certificate')
      .flush(new Blob([JSON.stringify({ code: 'DOCUMENTO_SIN_RADICADO' })]), {
        status: 409,
        statusText: 'Conflict',
      });
    await vi.waitFor(() =>
      expect(mal).toHaveBeenCalledWith(
        'El documento aún no tiene radicado; la constancia sale cuando se cierra.',
      ),
    );
    expect(host.textContent).not.toMatch(/\b(docs|nav|common)\.[a-zA-Z]/);
    restore();
  });

  it('pedida sin cerrar dice que el radicado se asigna al cerrar y no ofrece constancia', async () => {
    conPermisos(['platform:operations']);
    const { host } = await montar(detail({ filing: { requested: true } }));
    const text = host.querySelector('dba-document-summary')?.textContent ?? '';
    expect(text).toContain('Radicación');
    expect(text).toContain('Se asigna al cerrar');
    expect(boton(host, 'Constancia de radicación')).toBeUndefined();
  });

  it('sin radicación la ficha no pinta la tarjeta', async () => {
    conPermisos(['platform:operations']);
    const { host } = await montar();
    const titles = [...host.querySelectorAll('dba-document-summary .sm__card h2')].map((h) =>
      h.textContent?.trim(),
    );
    expect(titles).not.toContain('Radicación');
  });

  it('regenerar un radicado dice por qué el core lo niega', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const { fixture } = await montar(
      detail({ status: { progress: 3, state: 0, label: 'firmado' } }),
    );
    vi.spyOn(TestBed.inject(DialogService), 'confirm').mockResolvedValue(true);
    const mal = vi.spyOn(TestBed.inject(NotificationService), 'error');
    (
      fixture.componentInstance as unknown as { runDocument: (k: string) => Promise<void> }
    ).runDocument('regenerate');
    let req!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      req = http.expectOne(
        (r) => r.method === 'POST' && r.url === '/platform/documents/d1/regenerate',
      );
    });
    req.flush({ code: 'DOCUMENTO_RADICADO' }, { status: 409, statusText: 'Conflict' });
    await vi.waitFor(() =>
      expect(mal).toHaveBeenCalledWith(
        'El documento ya está radicado y sellado; regenerarlo desordenaría el foliado.',
      ),
    );
  });

  it('la traza dice el radicado, sus folios y anexos, y si se descontó del saldo', async () => {
    conPermisos(['platform:operations']);
    const { fixture, host } = await montar(detail(), [
      {
        type: 'document.filed',
        timestamp: '2026-11-19T15:30:00.000Z',
        actor: { type: 'system' },
        details: { number: 'NT-2026-000123', folios: 4, annexes: 1, charged: false },
      },
    ]);
    tab(host, 'Trazabilidad').click();
    fixture.detectChanges();
    const text = host.querySelector('dba-document-trace')?.textContent ?? '';
    for (const part of [
      'Documento radicado',
      'Radicado NT-2026-000123',
      'Folios: 4',
      'Anexos: 1',
      'No se descontó: la organización no tenía saldo',
    ]) {
      expect(text, part).toContain(part);
    }
    expect(text).not.toMatch(/\b(docs|nav|common)\.[a-zA-Z]/);
  });

  it('documento inexistente muestra su estado y vuelve a la lista', async () => {
    conPermisos(['platform:operations']);
    const { host } = await montar(null);
    expect(host.querySelector('dba-empty-state')?.textContent).toContain('Documento no encontrado');
    expect(host.querySelector('a[dba-button]')?.getAttribute('href')).toBe('/operacion/documentos');
  });

  it('finalizar pide razón, manda la razón y recarga la ficha', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const { fixture, host } = await montar();
    const abrir = vi
      .spyOn(TestBed.inject(DialogService), 'open')
      .mockResolvedValue({ answer: 'confirm', reason: ' faltaba el cierre ' });
    const ok = vi.spyOn(TestBed.inject(NotificationService), 'success');
    (
      fixture.componentInstance as unknown as { runDocument: (k: string) => Promise<void> }
    ).runDocument('finalize');
    await vi.waitFor(() => expect(abrir).toHaveBeenCalled());
    expect(abrir.mock.calls[0][0].reason?.required).toBe(true);
    let req!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      req = http.expectOne(
        (r) => r.method === 'POST' && r.url === '/platform/documents/d1/finalize',
      );
    });
    expect(req.request.body).toEqual({ reason: 'faltaba el cierre' });
    req.flush({});
    await vi.waitFor(() =>
      http
        .expectOne('/platform/documents/d1')
        .flush(detail({ status: { progress: 3, state: 0, label: '' } })),
    );
    http
      .expectOne('/platform/documents/d1/traceability')
      .flush({ documentId: 'd1', total: 0, events: [] });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('.rec__card')?.textContent).toContain('Completado');
    });
    expect(ok).toHaveBeenCalledWith('Documento finalizado');
  });

  it('un error conocido del core sale como frase', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const { fixture } = await montar();
    vi.spyOn(TestBed.inject(DialogService), 'open').mockResolvedValue({
      answer: 'confirm',
      reason: 'razón larga',
    });
    const mal = vi.spyOn(TestBed.inject(NotificationService), 'error');
    (
      fixture.componentInstance as unknown as { runDocument: (k: string) => Promise<void> }
    ).runDocument('cancel');
    let req!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      req = http.expectOne((r) => r.method === 'POST' && r.url === '/platform/documents/d1/cancel');
    });
    req.flush({ code: 'TRANSICION_INVALIDA' }, { status: 400, statusText: 'Bad Request' });
    await vi.waitFor(() =>
      expect(mal).toHaveBeenCalledWith('El documento no se puede anular en su estado actual.'),
    );
  });

  it('el menú del documento solo ofrece lo que el estado permite', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const { fixture } = await montar();
    const items = (fixture.componentInstance as unknown as { menuItems: () => { key: string }[] })
      .menuItems()
      .map((i) => i.key);
    expect(items).toEqual(['addSigner', 'finalize', 'cancel']);
  });

  const abrirPanel = (fixture: { detectChanges: () => void }, host: HTMLElement) => {
    tab(host, 'Firmantes').click();
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('.sg__toggle')!.click();
    fixture.detectChanges();
    return host.querySelector<HTMLElement>('dba-signer-panel')!;
  };

  const completo = (over: Partial<PlatformSigner> = {}): PlatformSigner =>
    platformSigner({
      identityId: 'i2',
      signerId: 's2',
      name: 'Luis Mora',
      email: 'luis@x.co',
      order: 2,
      signingAttempts: 1,
      requirements: {
        identityValid: true,
        biometricValid: true,
        liveness: true,
        checkDataRegistry: true,
        fullIdentity: true,
        reqDocument: true,
        skipEmail: false,
        fillsForms: false,
        photoMode: 'document',
      },
      identity: {
        check: { variant: 'full', verifiedAt: '2026-10-21T10:00:00.000Z', ip: '10.0.0.9' },
        maxAttempts: 3,
      },
      checks: {
        liveness: { passed: true, confidence: 97, threshold: 90, at: '2026-10-21T10:01:00.000Z' },
        faceCompare: { passed: false, score: 61, threshold: 80, at: '2026-10-21T10:02:00.000Z' },
        faceMatch: { passed: true, code: 'OK', fallback: false, at: '2026-10-21T10:03:00.000Z' },
        registry: { ok: true, code: 'VIGENTE', checkedAt: '2026-10-21T10:04:00.000Z' },
        providerResponses: [
          { type: 'faceMatch', date: '2026-10-21T10:03:00.000Z', data: { similitud: 0.93 } },
        ],
      },
      files: [{ kind: 'selfie', legacy: false, mime: 'image/jpeg', size: 2048 }],
      history: [{ index: 0, rejectedAt: '2026-10-21T09:00:00.000Z', files: ['selfie'] }],
      signature: {
        signedAt: '2026-10-21T10:05:00.000Z',
        method: 'otp',
        otpChannels: ['email', 'whatsapp'],
        location: { city: 'Cali', region: 'Valle', country: 'Colombia', provider: 'ipinfo' },
      },
      link: { state: 'active', issued: 2, live: 1, lastIssuedAt: '2026-10-21T08:00:00.000Z' },
      ...over,
    });

  it('firmantes con estado, panel desplegable y desbloqueo con razón', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const { fixture, host } = await montar(
      detail({ signers: [{ ...detail().signers[1], checked: false }] }),
    );
    tab(host, 'Firmantes').click();
    fixture.detectChanges();
    const row = host.querySelector('.sg__row');
    expect(row?.textContent).toContain('Luis Mora');
    expect(row?.textContent).toContain('Bloqueado');
    const panel = abrirPanel(fixture, host);
    expect(panel.textContent).toContain('Liveness');
    expect(panel.textContent).toContain('Aprobada');
    const abrir = vi
      .spyOn(TestBed.inject(DialogService), 'open')
      .mockResolvedValue({ answer: 'confirm', reason: 'llamó al soporte' });
    const signer = (
      fixture.componentInstance as unknown as { detail: () => PlatformDocumentDetail }
    ).detail()!.signers[0];
    (
      fixture.componentInstance as unknown as { runSigner: (a: unknown) => Promise<void> }
    ).runSigner({ kind: 'unblock', signer });
    await vi.waitFor(() => expect(abrir).toHaveBeenCalled());
    let req!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      req = http.expectOne(
        (r) => r.method === 'POST' && r.url === '/platform/documents/d1/signers/i2/unblock',
      );
    });
    expect(req.request.body).toEqual({ reason: 'llamó al soporte' });
    req.flush({ unblocked: true });
    await vi.waitFor(() => http.expectOne('/platform/documents/d1').flush(detail()));
    http
      .expectOne('/platform/documents/d1/traceability')
      .flush({ documentId: 'd1', total: 0, events: [] });
  });

  it('el panel del firmante reúne requisitos, validaciones con sus números, firma y enlace', async () => {
    conPermisos(['platform:operations']);
    const { fixture, host } = await montar(detail({ signers: [completo()] }));
    const text = abrirPanel(fixture, host).textContent?.replace(/\s+/g, ' ') ?? '';
    expect(host.querySelector('.sp__meta')?.textContent?.trim()).toBe('Firmante · luis@x.co');
    for (const part of [
      'Luis Mora',
      'Identidad y validaciones',
      'Validación contra documento',
      'Biometría avanzada',
      'Consultar Registraduría',
      'Del documento, frente y reverso',
      '97 / 90',
      '61 / 80',
      'VIGENTE',
      '"similitud": 0.93',
      '1 de 3',
      'Firma y expediente',
      'Clave dinámica',
      'Correo, WhatsApp',
      'Cali, Valle, Colombia',
      'según ipinfo',
      'Activo',
      'El enlace no se muestra.',
    ]) {
      expect(text, part).toContain(part);
    }
    expect(host.textContent).not.toMatch(/\b(docs|nav|common)\.[a-zA-Z]/);
  });

  it('los archivos del firmante se abren en otra pestaña, también los del historial, y uno que falta dice por qué', async () => {
    conPermisos(['platform:operations']);
    const { fixture, host } = await montar(detail({ signers: [completo()] }));
    const panel = abrirPanel(fixture, host);
    const restore = stubObjectUrls();
    const pestana = { location: { href: '' }, close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue(pestana as unknown as Window);
    const [actual, rechazada] = [
      ...panel.querySelectorAll<HTMLButtonElement>('dba-signer-record .sr__list button'),
    ];
    actual.click();
    http.expectOne('/platform/documents/d1/signers/i2/files/selfie').flush(new Blob(['jpg']));
    await vi.waitFor(() => expect(pestana.location.href).toBe('blob:prueba'));
    fixture.detectChanges();
    const mal = vi.spyOn(TestBed.inject(NotificationService), 'error');
    rechazada.click();
    http
      .expectOne('/platform/documents/d1/signers/i2/files/selfie?history=0')
      .flush(new Blob([JSON.stringify({ code: 'EVIDENCIA_NO_ENCONTRADA' })]), {
        status: 404,
        statusText: 'Not Found',
      });
    await vi.waitFor(() => expect(mal).toHaveBeenCalledWith('El firmante no tiene ese archivo.'));
    expect(pestana.close).toHaveBeenCalled();
    restore();
  });

  it('«Datos completos» del firmante dice qué se ocultó y que los archivos se ven en el panel', async () => {
    conPermisos(['platform:operations']);
    const { fixture, host } = await montar(detail({ signers: [completo()] }));
    boton(abrirPanel(fixture, host), 'Datos completos').click();
    fixture.detectChanges();
    http.expectOne('/platform/documents/d1/signers/i2/raw').flush({
      id: 'd1',
      identityId: 'i2',
      data: { names: 'Luis', checkDataRegistry: true },
      hidden: [
        { path: 'photoFront', reason: 'files' },
        { path: 'passkeyToken', reason: 'secret' },
      ],
    });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('.raw__code')?.textContent).toContain('"checkDataRegistry": true');
    });
    const ocultos = host.querySelector('.raw__hidden')?.textContent ?? '';
    expect(ocultos).toContain('Archivos (se ven en el panel del firmante, con auditoría)');
    expect(ocultos).toContain('photoFront');
    expect(ocultos).toContain('Secretos');
    expect(host.querySelector('dba-raw-data')?.textContent).toContain('Luis Mora');
    expect(host.textContent).not.toMatch(/\b(docs|nav|common)\.[a-zA-Z]/);
  });

  it('«Ver en Firmantes» sale solo con lectura de Clientes y lleva a la ficha del firmante', async () => {
    conPermisos(['platform:operations']);
    const { fixture, host } = await montar(detail({ signers: [completo()] }));
    const panel = abrirPanel(fixture, host);
    const enlace = () => panel.querySelector<HTMLAnchorElement>('a[dba-button]');
    expect(enlace()).toBeNull();
    conPermisos(['platform:operations', 'platform:clients']);
    fixture.detectChanges();
    expect(enlace()?.getAttribute('href')).toBe(`${sectionPath('signers')}/s2`);
    expect(enlace()?.textContent).toContain('Ver en Firmantes');
  });

  it('un firmante con la firma retenida sale «Por aprobar» y el panel dice desde cuándo', async () => {
    conPermisos(['platform:operations']);
    const { fixture, host } = await montar(
      detail({
        signers: [
          completo({
            signature: undefined,
            approval: {
              status: 'pending',
              held: true,
              heldSince: '2026-10-21T10:05:00.000Z',
              requestedAt: '2026-10-21T10:05:00.000Z',
            },
          }),
        ],
      }),
    );
    const panel = abrirPanel(fixture, host);
    expect(host.querySelector('.sg__row')?.textContent).toContain('Por aprobar');
    expect(panel.textContent).toContain('Firma retenida desde');
    expect(panel.textContent).toContain('Por aprobar');
  });

  const menusOf = (fixture: ComponentFixture<DocumentDetailComponent>) =>
    (
      fixture.debugElement.query(By.directive(DocumentSignersComponent))
        .componentInstance as unknown as {
        views: () => { signer: PlatformSigner; actions: { key: string; separated?: boolean }[] }[];
      }
    )
      .views()
      .map((view) => [
        view.signer.identityId,
        view.actions.map((item) => (item.separated ? `| ${item.key}` : item.key)),
      ]);

  const editar = (
    fixture: ComponentFixture<DocumentDetailComponent>,
    kind: 'reactivate' | 'features' | 'remove',
    signer: PlatformSigner,
  ) => {
    void (
      fixture.componentInstance as unknown as { runSigner: (a: unknown) => Promise<void> }
    ).runSigner({ kind, signer });
    fixture.detectChanges();
  };

  const escribir = (scope: HTMLElement, value: string) => {
    const input = scope.querySelector<HTMLInputElement>('dba-field input')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };

  const recargar = async () => {
    await vi.waitFor(() => http.expectOne('/platform/documents/d1').flush(detail()));
    http
      .expectOne('/platform/documents/d1/traceability')
      .flush({ documentId: 'd1', total: 0, events: [] });
  };

  const sinLlaves = (host: HTMLElement) =>
    expect(host.textContent).not.toMatch(/\b(docs|nav|common)\.[a-zA-Z]/);

  it('el menú del firmante ofrece reactivar y cambiar características solo donde se puede', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const { fixture, host } = await montar(
      detail({
        turn: { order: 2, onHold: false, pending: 1 },
        signers: [
          platformSigner({
            identityId: 'a',
            order: 1,
            checked: true,
            editBlock: 'FIRMANTE_YA_FIRMO',
          }),
          platformSigner({
            identityId: 'b',
            order: 2,
            blocked: true,
            reactivationScopes: ['biometric', 'document'],
          }),
          platformSigner({ identityId: 'c', order: 3 }),
          platformSigner({ identityId: 'd', order: 4, editBlock: 'FIRMA_RETENIDA' }),
          platformSigner({ identityId: 'e', order: 5, blocked: true }),
        ],
      }),
    );
    tab(host, 'Firmantes').click();
    fixture.detectChanges();
    expect(menusOf(fixture)).toEqual([
      ['a', ['revokeLinks']],
      ['b', ['resend', 'unblock', '| reactivate', 'features', '| revokeLinks']],
      ['c', ['features', '| revokeLinks']],
      ['d', ['revokeLinks']],
      ['e', ['unblock', '| features', '| revokeLinks']],
    ]);
    conPermisos(['platform:operations']);
    fixture.detectChanges();
    expect(menusOf(fixture).every(([, actions]) => actions.length === 0)).toBe(true);
  });

  it('reactivar validaciones elige entre biometría y documento, manda la razón y recarga', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const base = platformSigner();
    const luis = platformSigner({
      identityId: 'i2',
      name: 'Luis Mora',
      order: 2,
      blocked: true,
      signingAttempts: 3,
      reactivationScopes: ['biometric', 'document'],
      attempts: {
        ...base.attempts,
        retries: { biometric: { granted: 1, max: 2 }, document: { granted: 0, max: 5 } },
        reactivations: { biometric: 1, document: 0, registry: 2 },
      },
    });
    const { fixture, host } = await montar(detail({ signers: [luis] }));
    const ok = vi.spyOn(TestBed.inject(NotificationService), 'success');
    editar(fixture, 'reactivate', luis);
    const modal = host.querySelector<HTMLElement>('dba-signer-reactivate-form')!;
    expect(modal.querySelector('.head__title')?.textContent).toContain('Reactivar validaciones');
    expect(modal.querySelector('.head__sub')?.textContent).toContain('Luis Mora');
    const pills = () => [...modal.querySelectorAll<HTMLButtonElement>('db-filter-pills .pill')];
    expect(pills().map((pill) => pill.textContent?.trim())).toEqual([
      'Selfie y Liveness',
      'Documento de identidad',
      'Todo',
    ]);
    expect(pills()[2].getAttribute('aria-pressed')).toBe('true');
    const text = () => modal.textContent?.replace(/\s+/g, ' ') ?? '';
    for (const part of [
      'Reintentos de la organización: biometría 1 de 2, documento 0 de 5. Reactivar no los gasta.',
      'Reactivaciones anteriores desde la consola: Selfie y Liveness 1 · Documento de identidad 0',
      'Se quita el bloqueo de firma y sus intentos vuelven a cero.',
    ]) {
      expect(text(), part).toContain(part);
    }
    expect(text()).not.toContain('Registraduría');
    sinLlaves(host);
    const confirmar = () => modal.querySelector<HTMLButtonElement>('.foot__go')!;
    expect(confirmar().disabled).toBe(true);

    pills()[0].click();
    escribir(modal, '  la cámara del firmante falló  ');
    fixture.detectChanges();
    expect(text()).not.toContain('Registraduría ahora');
    expect(confirmar().disabled).toBe(false);
    confirmar().click();

    let req!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      req = http.expectOne(
        (r) =>
          r.method === 'POST' &&
          r.url === '/platform/documents/d1/signers/i2/reactivate-validations',
      );
    });
    expect(req.request.body).toEqual({
      reason: 'la cámara del firmante falló',
      scope: 'biometric',
    });
    req.flush({
      identityId: 'i2',
      scopes: ['biometric'],
      reactivations: { biometric: 2, document: 0, registry: 2 },
    });
    await recargar();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('dba-signer-reactivate-form')).toBeNull();
    });
    expect(ok).toHaveBeenCalledWith('Validaciones reactivadas');
  });

  it('reactivar ofrece solo biometría y documento, sin aviso de Registraduría; si el core no deja, dice por qué, cierra el modal y recarga la ficha', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const luis = platformSigner({
      identityId: 'i2',
      name: 'Luis Mora',
      order: 2,
      reactivationScopes: ['biometric', 'document'],
    });
    const { fixture, host } = await montar(
      detail({
        signers: [luis],
        enabledValidations: {
          identityValid: true,
          biometricValid: true,
          checkDataRegistry: true,
          registryCredits: { unlimited: false, remaining: 0 },
        },
      }),
    );
    const mal = vi.spyOn(TestBed.inject(NotificationService), 'error');
    editar(fixture, 'reactivate', luis);
    const modal = host.querySelector<HTMLElement>('dba-signer-reactivate-form')!;
    expect(modal.querySelector('.notice')).toBeNull();
    expect(modal.textContent).not.toContain('Registraduría');
    escribir(modal, 'pedido del cliente');
    fixture.detectChanges();
    modal.querySelector<HTMLButtonElement>('.foot__go')!.click();
    let req!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      req = http.expectOne((r) => r.url.endsWith('/signers/i2/reactivate-validations'));
    });
    expect(req.request.body).toEqual({ reason: 'pedido del cliente', scope: 'all' });
    req.flush({ code: 'FIRMA_RETENIDA' }, { status: 400, statusText: 'Bad Request' });
    await recargar();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('dba-signer-reactivate-form')).toBeNull();
    });
    expect(mal).toHaveBeenCalledWith(
      'La firma está retenida: espera la aprobación del responsable del documento.',
    );
  });

  it('cambiar características: lo no habilitado no se enciende, el correo va al derecho y lo de la integración no se toca', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const file = {
      originalName: 'archivo.pdf',
      mime: 'application/pdf',
      size: 2048,
      sha256: 'c'.repeat(64),
    };
    const adjunto = (index: number, name: string, over: Partial<RequestedAttachment> = {}) => ({
      index,
      name,
      info: '',
      required: true,
      includeInDocument: false,
      provided: false,
      ...over,
    });
    const luis = platformSigner({
      identityId: 'i2',
      name: 'Luis Mora',
      order: 2,
      type: 'guarantor',
      requirements: { ...platformSigner().requirements, reqDocument: true },
      attachments: [
        adjunto(0, 'Cámara de comercio', { provided: true, file }),
        adjunto(1, 'RUT'),
        adjunto(2, 'Carta', { required: false, file }),
      ],
    });
    const { fixture, host } = await montar(detail({ signers: [luis] }));
    const ok = vi.spyOn(TestBed.inject(NotificationService), 'success');
    editar(fixture, 'features', luis);
    const modal = host.querySelector<HTMLElement>('dba-signer-features-form')!;
    const text = () => modal.textContent?.replace(/\s+/g, ' ') ?? '';
    const interruptor = (feature: string) =>
      modal.querySelector<HTMLInputElement>(`#feat-${feature}`)!;
    const fila = (feature: string) => interruptor(feature).closest<HTMLElement>('.form__switch')!;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(interruptor('skipEmail').checked).toBe(true);
    });
    expect(text()).toContain('El tipo (Avalador)');
    expect(interruptor('biometricValid').hasAttribute('disabled')).toBe(true);
    expect(fila('biometricValid').textContent).toContain('La organización no la tiene habilitada');
    expect(interruptor('identityValid').hasAttribute('disabled')).toBe(false);
    expect(interruptor('reqDocument').checked).toBe(true);

    const items = () => [...modal.querySelectorAll<HTMLElement>('.ft__item')];
    const botones = (item: HTMLElement) =>
      [...item.querySelectorAll('button')].map((b) => b.textContent?.trim());
    expect(items()[0].textContent).toContain('Lo entregó la integración');
    expect(botones(items()[0])).toEqual([]);
    expect(botones(items()[1])).toEqual(['Volver opcional', 'Quitar']);
    expect(botones(items()[2])).toEqual(['Quitar']);
    const confirmar = () => modal.querySelector<HTMLButtonElement>('.foot__go')!;
    expect(confirmar().disabled).toBe(true);
    sinLlaves(host);

    for (const feature of ['identityValid', 'checkDataRegistry', 'reqDocument', 'skipEmail']) {
      fila(feature).querySelector<HTMLElement>('p-toggleswitch')!.click();
    }
    fila('biometricValid').querySelector<HTMLElement>('p-toggleswitch')!.click();
    items()[1].querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();
    items()[2].querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();
    expect(items()[1].textContent).toContain('Queda opcional');
    expect(botones(items()[1])).toEqual(['Deshacer']);
    expect(items()[2].textContent).toContain('Se quita');
    for (const part of [
      'El firmante tendrá que completar lo que se encendió antes de poder firmar.',
      'se gasta una de las 7 consultas que le quedan a la organización',
      'Lo que el firmante ya subió queda en la trazabilidad.',
    ]) {
      expect(text(), part).toContain(part);
    }
    expect(confirmar().disabled).toBe(true);
    escribir(modal, 'lo pidió el cliente');
    fixture.detectChanges();
    confirmar().click();

    let req!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      req = http.expectOne(
        (r) => r.method === 'PATCH' && r.url === '/platform/documents/d1/signers/i2',
      );
    });
    expect(req.request.body).toEqual({
      reason: 'lo pidió el cliente',
      identityValid: true,
      checkDataRegistry: true,
      reqDocument: false,
      skipEmail: true,
      attachments: [
        { index: 1, name: 'RUT', change: 'optional' },
        { index: 2, name: 'Carta', change: 'remove' },
      ],
    });
    req.flush({
      identityId: 'i2',
      changed: ['identityValid', 'checkDataRegistry', 'reqDocument', 'skipEmail'],
      attachments: { removed: 1, optional: 1 },
      registry: { ok: true, code: 'VIGENTE', checkedAt: '2026-11-06T10:00:00.000Z' },
    });
    await recargar();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('dba-signer-features-form')).toBeNull();
    });
    expect(ok).toHaveBeenCalledWith('Características guardadas. Registraduría respondió VIGENTE.');
  });

  it('cerrar el modal no manda nada', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const { fixture, host } = await montar(detail({ signers: [platformSigner({ order: 2 })] }));
    editar(fixture, 'features', platformSigner({ order: 2 }));
    host.querySelector<HTMLButtonElement>('dba-signer-features-form .head__close')!.click();
    fixture.detectChanges();
    expect(host.querySelector('dba-signer-features-form')).toBeNull();
  });

  const enFirma = { progress: 1, state: 0, label: '' } as const;

  const retiro = () => {
    const base = platformSigner();
    return {
      ana: platformSigner({ identityId: 'i1', name: 'Ana Ruiz', order: 1, checked: true }),
      luis: platformSigner({
        identityId: 'i2',
        name: 'Luis Mora',
        email: 'luis@x.co',
        order: 2,
        files: [{ kind: 'selfie', legacy: false }],
        attachments: [
          {
            index: 0,
            name: 'RUT',
            info: '',
            required: true,
            includeInDocument: true,
            provided: true,
          },
        ],
        attempts: { ...base.attempts, credits: { biometric: true, identity: false } },
        notices: { remindersSent: 1, notifiedAt: '2026-11-01T10:00:00.000Z' },
        link: { state: 'active', issued: 2, live: 1 },
        removal: {
          turn: { from: 2, to: 3 },
          nobodyPending: false,
          invitable: ['i3'],
          formLeftPending: true,
        },
      }),
      sara: platformSigner({ identityId: 'i3', name: 'Sara Paz', email: 'sara@x.co', order: 3 }),
    };
  };

  it('quitar del documento sale deshabilitado con la razón del core, y no sale si el core no lo ofrece', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const { fixture, host } = await montar(
      detail({
        status: enFirma,
        turn: { order: 2, onHold: false, pending: 1 },
        signers: [
          platformSigner({
            identityId: 'a',
            order: 1,
            checked: true,
            editBlock: 'FIRMANTE_YA_FIRMO',
            removalBlock: 'FIRMANTE_YA_FIRMO',
          }),
          platformSigner({ identityId: 'b', order: 2, removal: { nobodyPending: false } }),
          platformSigner({ identityId: 'c', order: 3, removalBlock: 'UNICO_FIRMANTE' }),
          platformSigner({ identityId: 'd', order: 4 }),
        ],
      }),
    );
    tab(host, 'Firmantes').click();
    fixture.detectChanges();
    const quitar = (id: string) =>
      (
        fixture.debugElement.query(By.directive(DocumentSignersComponent))
          .componentInstance as unknown as {
          views: () => { signer: PlatformSigner; actions: ActionMenuItem[] }[];
        }
      )
        .views()
        .find((view) => view.signer.identityId === id)
        ?.actions.find((item) => item.key === 'remove');
    expect(quitar('a')).toEqual({
      key: 'remove',
      labelKey: 'docs.signer.remove',
      danger: true,
      separated: true,
      disabled: true,
      hintKey: 'docs.error.FIRMANTE_YA_FIRMO',
    });
    expect(quitar('b')).toEqual({
      key: 'remove',
      labelKey: 'docs.signer.remove',
      danger: true,
      separated: true,
    });
    expect(quitar('c')?.hintKey).toBe('docs.error.UNICO_FIRMANTE');
    expect(quitar('d')).toBeUndefined();

    host
      .querySelectorAll<HTMLElement>('.sg__row')[2]
      .querySelector<HTMLButtonElement>('.sg__tools button[dba-button]')!
      .click();
    fixture.detectChanges();
    const item = await vi.waitFor(() => {
      const found = [
        ...document.querySelectorAll<HTMLButtonElement>('.p-popover button.item'),
      ].find((button) => button.textContent?.includes('Quitar del documento'));
      expect(found).toBeDefined();
      return found!;
    });
    expect(item.disabled).toBe(true);
    expect(item.querySelector('.item__hint')?.textContent?.trim()).toBe(
      es.docs.error.UNICO_FIRMANTE,
    );
    item.click();
    fixture.detectChanges();
    expect(host.querySelector('dba-signer-remove-form')).toBeNull();
  });

  it('quitar resume el turno y el corte, avisa lo que pasa, invita si se pide, dice el resultado y recarga', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const { ana, luis, sara } = retiro();
    const { fixture, host } = await montar(
      detail({
        kind: 'API',
        status: enFirma,
        turn: { order: 2, onHold: false, pending: 1 },
        signers: [ana, luis, sara],
      }),
    );
    const ok = vi.spyOn(TestBed.inject(NotificationService), 'success');
    const info = vi.spyOn(TestBed.inject(NotificationService), 'info');
    editar(fixture, 'remove', luis);
    const modal = host.querySelector<HTMLElement>('dba-signer-remove-form')!;
    expect(modal.querySelector('.head__title')?.textContent).toContain('Quitar firmante');
    expect(modal.querySelector('.head__sub')?.textContent).toContain('Luis Mora');
    const text = () => modal.textContent?.replace(/\s+/g, ' ') ?? '';
    for (const part of [
      'Luis Mora sale del documento con todas sus entradas.',
      'El turno abierto pasa del 2 al 3.',
      'Se cortan sus enlaces, sesiones de firma y pasos al celular.',
      'el sistema del cliente no recibe aviso del retiro',
      'salen del PDF final: RUT.',
      'Sus validaciones ya cobradas salen del informe de cobro',
      'Debía llenar su parte del formulario',
      'ábrelos y guárdalos antes desde el panel del firmante (la flecha al final de su fila).',
      'Turnos que quedan vacíos: 2.',
      'Se invita a Sara Paz con la invitación normal',
      'Sin invitación todavía: Sara Paz.',
    ]) {
      expect(text(), part).toContain(part);
    }
    sinLlaves(host);
    const confirmar = () => modal.querySelector<HTMLButtonElement>('.foot__go')!;
    expect(confirmar().disabled).toBe(true);

    modal.querySelector<HTMLElement>('p-toggleswitch')!.click();
    fixture.detectChanges();
    expect(text()).not.toContain('Sin invitación todavía');
    expect(text()).toContain('el sistema del cliente recibe la invitación por webhook');
    escribir(modal, '  se creó con el correo errado ');
    fixture.detectChanges();
    expect(confirmar().disabled).toBe(false);
    confirmar().click();

    let req!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      req = http.expectOne(
        (r) => r.method === 'POST' && r.url === '/platform/documents/d1/signers/i2/remove',
      );
    });
    expect(req.request.body).toEqual({ reason: 'se creó con el correo errado', notify: true });
    req.flush({
      identityId: 'i2',
      orders: [2],
      turn: { from: 2, to: 3 },
      nobodyPending: false,
      invitable: ['i3'],
      access: { links: 1, sessions: 0, handoffs: 0 },
      notice: { invited: 1, mailed: 1, whatsapp: 0, autoSigned: 0 },
    });
    await recargar();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('dba-signer-remove-form')).toBeNull();
    });
    expect(ok).toHaveBeenCalledWith('Luis Mora salió del documento. El turno pasó al 3.');
    expect(info).toHaveBeenCalledWith('Invitaciones: 1 · por correo: 1 · por WhatsApp: 0');
  });

  it('si el retiro no cortó el acceso, ofrece reintentar el corte con la misma razón hasta lograrlo', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const { ana, luis } = retiro();
    const solo = { ...luis, removal: { nobodyPending: true } };
    const { fixture, host } = await montar(
      detail({
        status: enFirma,
        turn: { order: 2, onHold: false, pending: 1 },
        signers: [ana, solo],
      }),
    );
    const ok = vi.spyOn(TestBed.inject(NotificationService), 'success');
    const mal = vi.spyOn(TestBed.inject(NotificationService), 'error');
    const reintentar = vi.spyOn(TestBed.inject(DialogService), 'confirm').mockResolvedValue(true);
    editar(fixture, 'remove', solo);
    const modal = host.querySelector<HTMLElement>('dba-signer-remove-form')!;
    expect(modal.textContent).toContain('No queda nadie por firmar');
    expect(modal.querySelector('p-toggleswitch')).toBeNull();
    escribir(modal, 'pedido del cliente');
    fixture.detectChanges();
    modal.querySelector<HTMLButtonElement>('.foot__go')!.click();

    let req!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      req = http.expectOne((r) => r.url === '/platform/documents/d1/signers/i2/remove');
    });
    expect(req.request.body).toEqual({ reason: 'pedido del cliente', notify: false });
    req.flush({ identityId: 'i2', orders: [2], nobodyPending: true });
    await recargar();
    await vi.waitFor(() => expect(reintentar).toHaveBeenCalledTimes(1));
    expect(reintentar.mock.calls[0][0]).toMatchObject({
      intent: 'warn',
      title: 'docs.remove.accessFailed.title',
      message: 'docs.remove.accessFailed.message',
      params: { name: 'Luis Mora' },
      confirmLabel: 'docs.remove.accessFailed.retry',
    });
    expect(ok).toHaveBeenCalledWith(
      'Luis Mora salió del documento. No queda nadie por firmar: ya se puede finalizar.',
    );

    await vi.waitFor(() => {
      req = http.expectOne((r) => r.url === '/platform/documents/d1/signers/i2/revoke-links');
    });
    expect(req.request.body).toEqual({ reason: 'pedido del cliente' });
    req.flush({ message: 'caído' }, { status: 503, statusText: 'Service Unavailable' });
    await vi.waitFor(() => expect(reintentar).toHaveBeenCalledTimes(2));
    expect(mal).toHaveBeenCalledWith('No se pudo completar la acción. Inténtalo de nuevo.');

    await vi.waitFor(() => {
      req = http.expectOne((r) => r.url === '/platform/documents/d1/signers/i2/revoke-links');
    });
    expect(req.request.body).toEqual({ reason: 'pedido del cliente' });
    req.flush({ identityId: 'i2', documents: 1, access: { links: 2, sessions: 1, handoffs: 0 } });
    await recargar();
    await vi.waitFor(() =>
      expect(ok).toHaveBeenCalledWith(
        'Enlaces revocados: 2 · Sesiones cerradas: 1 · Pasos al celular cerrados: 0',
      ),
    );
    expect(reintentar).toHaveBeenCalledTimes(2);
  });

  it('revocar enlaces dice cuántos siguen vivos, avisa el bloque y el recordatorio, manda la razón y dice lo cortado', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const { ana, luis: solo } = retiro();
    const luis = { ...solo, link: { ...solo.link, liveInSet: 3 } };
    const { fixture } = await montar(
      detail({
        status: enFirma,
        turn: { order: 2, onHold: false, pending: 1 },
        block: { id: 'k1', name: 'Bloque de arriendos', documents: 3 },
        signers: [ana, luis],
      }),
    );
    const ok = vi.spyOn(TestBed.inject(NotificationService), 'success');
    const abrir = vi
      .spyOn(TestBed.inject(DialogService), 'open')
      .mockResolvedValueOnce({ answer: 'cancel' })
      .mockResolvedValueOnce({ answer: 'confirm', reason: ' pidió cortar el enlace ' });
    const revocar = () =>
      (
        fixture.componentInstance as unknown as { runSigner: (a: unknown) => Promise<void> }
      ).runSigner({ kind: 'revokeLinks', signer: luis });

    await revocar();
    expect(abrir.mock.calls[0][0]).toMatchObject({
      intent: 'primary',
      icon: 'lock',
      title: 'docs.revoke.title',
      message: 'docs.revoke.message',
      confirmLabel: 'docs.revoke.confirm',
      context: { title: 'Luis Mora', detail: 'luis@x.co · Enlaces vivos: 3' },
      warnings: [
        'El documento es parte de un bloque: se revocan sus enlaces en todos los documentos del bloque.',
        'Sigue en el turno abierto: el próximo recordatorio automático le envía un enlace nuevo. Un reenvío o una aprobación también.',
      ],
    });
    expect(abrir.mock.calls[0][0].reason).toMatchObject({ required: true, min: 3 });

    void revocar();
    let req!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      req = http.expectOne(
        (r) => r.method === 'POST' && r.url === '/platform/documents/d1/signers/i2/revoke-links',
      );
    });
    expect(req.request.body).toEqual({ reason: 'pidió cortar el enlace' });
    req.flush({ identityId: 'i2', documents: 3, access: { links: 1, sessions: 1, handoffs: 1 } });
    await recargar();
    await vi.waitFor(() =>
      expect(ok).toHaveBeenCalledWith(
        'Documentos: 3 · Enlaces revocados: 1 · Sesiones cerradas: 1 · Pasos al celular cerrados: 1',
      ),
    );
  });

  it('corregir el turno sale deshabilitado con la razón del core, y si se puede pasa el turno, avisa y recarga', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const { ana, luis } = retiro();
    const pendiente = { ...luis, removal: undefined, notices: { remindersSent: 0 } };
    const corregir = (fixture: ComponentFixture<DocumentDetailComponent>) =>
      (fixture.componentInstance as unknown as { menuItems: () => ActionMenuItem[] })
        .menuItems()
        .find((item) => item.key === 'fixTurn');
    const correr = (fixture: ComponentFixture<DocumentDetailComponent>) => {
      void (
        fixture.componentInstance as unknown as { runDocument: (k: string) => Promise<void> }
      ).runDocument('fixTurn');
      fixture.detectChanges();
    };

    const bloqueado = await montar(
      detail({
        status: enFirma,
        turn: { order: 1, onHold: false, pending: 0, fixBlock: 'DOCUMENTO_EN_BLOQUE' },
        signers: [ana, pendiente],
      }),
    );
    expect(corregir(bloqueado.fixture)).toEqual({
      key: 'fixTurn',
      labelKey: 'docs.act.fixTurn.label',
      disabled: true,
      hintKey: 'docs.error.DOCUMENTO_EN_BLOQUE',
    });
    correr(bloqueado.fixture);
    expect(bloqueado.host.querySelector('dba-turn-fix-form')).toBeNull();
    bloqueado.fixture.destroy();

    const { fixture, host } = await montar(
      detail({
        status: enFirma,
        turn: { order: 1, onHold: false, pending: 0, fix: { from: 1, to: 2, invitable: ['i2'] } },
        signers: [ana, pendiente],
      }),
    );
    expect(corregir(fixture)).toEqual({ key: 'fixTurn', labelKey: 'docs.act.fixTurn.label' });
    const ok = vi.spyOn(TestBed.inject(NotificationService), 'success');
    correr(fixture);
    const modal = host.querySelector<HTMLElement>('dba-turn-fix-form')!;
    expect(modal.querySelector('.head__title')?.textContent).toContain('Corregir turno');
    expect(modal.querySelector('.head__sub')?.textContent).toContain('Contrato de arriendo');
    const text = modal.textContent?.replace(/\s+/g, ' ') ?? '';
    for (const part of [
      'El turno abierto pasa del 1 al 2, el primero con firmantes pendientes.',
      'Pendientes en el turno 2: Luis Mora',
      'Se invita a Luis Mora con la invitación normal',
      'Sin invitación todavía: Luis Mora.',
    ]) {
      expect(text, part).toContain(part);
    }
    sinLlaves(host);
    const confirmar = modal.querySelector<HTMLButtonElement>('.foot__go')!;
    expect(confirmar.disabled).toBe(true);
    expect(text).toContain('Mínimo 3 caracteres.');
    escribir(modal, ' ab ');
    fixture.detectChanges();
    expect(confirmar.disabled).toBe(true);
    escribir(modal, 'el turno quedó en un orden vacío');
    fixture.detectChanges();
    confirmar.click();

    let req!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      req = http.expectOne(
        (r) => r.method === 'POST' && r.url === '/platform/documents/d1/turn/fix',
      );
    });
    expect(req.request.body).toEqual({ reason: 'el turno quedó en un orden vacío', notify: false });
    modal.querySelector<HTMLButtonElement>('.head__close')!.click();
    fixture.detectChanges();
    expect(host.querySelector('dba-turn-fix-form')).not.toBeNull();
    req.flush({ turn: { from: 1, to: 2 }, invitable: ['i2'] });
    await recargar();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('dba-turn-fix-form')).toBeNull();
    });
    expect(ok).toHaveBeenCalledWith('El turno pasó al 2.');
  });

  it('con otra acción en curso, el modal no se marca como enviado: dice que espere y no deja confirmar', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const { ana, luis } = retiro();
    const { fixture, host } = await montar(
      detail({
        status: enFirma,
        turn: { order: 2, onHold: false, pending: 1 },
        signers: [ana, luis],
      }),
    );
    const restore = stubObjectUrls();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    boton(host, 'Expediente').click();
    const zip = http.expectOne('/platform/documents/d1/bundle');
    editar(fixture, 'remove', luis);
    const modal = host.querySelector<HTMLElement>('dba-signer-remove-form')!;
    escribir(modal, 'se creó con el correo errado');
    fixture.detectChanges();
    const confirmar = modal.querySelector<HTMLButtonElement>('.foot__go')!;
    expect(confirmar.disabled).toBe(true);
    expect(confirmar.classList.contains('foot__go--busy')).toBe(false);
    expect(modal.querySelector('.foot__note')?.textContent?.trim()).toBe(
      'Espera a que termine la acción que está en curso.',
    );
    zip.flush(new Blob(['zip']));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(confirmar.disabled).toBe(false);
    });
    expect(modal.querySelector('.foot__note')).toBeNull();
    restore();
  });

  it('un aviso que falla a medias dice lo que salió y después lo que falló', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const { ana, luis } = retiro();
    const { fixture } = await montar(
      detail({
        status: enFirma,
        turn: { order: 1, onHold: false, pending: 0, fix: { from: 1, to: 2, invitable: ['i2'] } },
        signers: [ana, { ...luis, removal: undefined }],
      }),
    );
    const mal = vi.spyOn(TestBed.inject(NotificationService), 'error');
    void (
      fixture.componentInstance as unknown as {
        fixTurn: (r: { reason: string; notify: boolean }) => Promise<void>;
      }
    ).fixTurn({ reason: 'el turno quedó quieto', notify: true });
    let req!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      req = http.expectOne((r) => r.url === '/platform/documents/d1/turn/fix');
    });
    req.flush({
      turn: { from: 1, to: 2 },
      invitable: ['i2'],
      notice: {
        invited: 1,
        mailed: 1,
        whatsapp: 0,
        autoSigned: 0,
        error: { reason: 'La invitación falló por un error interno' },
      },
    });
    await recargar();
    await vi.waitFor(() =>
      expect(mal).toHaveBeenCalledWith(
        'Invitaciones: 1 · por correo: 1 · por WhatsApp: 0. Después algo falló y no todo salió. Puedes invitar después con «Reenviar invitación».',
      ),
    );
  });

  it('la trazabilidad del retiro dice a quién y el turno, y abre la copia guardada también con solo lectura', async () => {
    conPermisos(['platform:operations']);
    const { fixture, host } = await montar(detail(), [
      {
        type: 'admin.signer_removed',
        timestamp: '2026-11-05T10:00:00.000Z',
        actor: { type: 'user', name: 'Marta Vidal' },
        details: {
          reason: 'se creó con el correo errado',
          identityId: 'i9',
          name: 'Pedro Gil',
          identification: 'CC 10',
          email: 'p@x.co',
          orders: [2],
          turn: { from: 2, to: 3 },
          nobodyPending: false,
          access: { links: 1, sessions: 0, handoffs: 0 },
          copied: 1,
        },
      },
    ]);
    tab(host, 'Trazabilidad').click();
    fixture.detectChanges();
    const trace = host.querySelector<HTMLElement>('dba-document-trace')!;
    const text = trace.textContent?.replace(/\s+/g, ' ') ?? '';
    for (const part of [
      'Firmante quitado por administración',
      'Razón: se creó con el correo errado',
      'Firmante: Pedro Gil · CC 10 · p@x.co',
      'El turno abierto pasó del 2 al 3',
      'Enlaces revocados: 1 · Sesiones cerradas: 0 · Pasos al celular cerrados: 0',
    ]) {
      expect(text, part).toContain(part);
    }
    sinLlaves(host);
    boton(trace, 'Ver la copia guardada').click();
    fixture.detectChanges();
    http.expectOne('/platform/documents/d1/signers/i9/removed-copy').flush({
      id: 'd1',
      identityId: 'i9',
      data: { entries: [{ order: 2, name: 'Pedro Gil' }] },
      hidden: [],
    });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('.raw__code')?.textContent).toContain('"order": 2');
    });
    expect(host.querySelector('dba-raw-data')?.textContent).toContain('Pedro Gil');
    expect(boton(trace, 'Revocar enlaces')).toBeUndefined();
  });

  const retiroSinCorte: TraceEvent = {
    type: 'admin.signer_removed',
    timestamp: '2026-11-05T10:00:00.000Z',
    actor: { type: 'user', name: 'Marta Vidal' },
    details: { reason: 'pedido del cliente', identityId: 'i9', name: 'Pedro Gil', orders: [2] },
  };

  it('si el retiro no cortó el acceso, la traza ofrece cortarlo con su propia razón y avisa el bloque', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const { fixture, host } = await montar(
      detail({ block: { id: 'k1', name: 'Bloque de arriendos', documents: 3 } }),
      [retiroSinCorte],
    );
    const ok = vi.spyOn(TestBed.inject(NotificationService), 'success');
    const abrir = vi
      .spyOn(TestBed.inject(DialogService), 'open')
      .mockResolvedValue({ answer: 'confirm', reason: ' se quedó con un enlace vivo ' });
    tab(host, 'Trazabilidad').click();
    fixture.detectChanges();
    const trace = host.querySelector<HTMLElement>('dba-document-trace')!;
    expect(trace.textContent).toContain('No se pudo cortar su acceso');
    sinLlaves(host);
    boton(trace, 'Revocar enlaces').click();
    await vi.waitFor(() => expect(abrir).toHaveBeenCalledTimes(1));
    expect(abrir.mock.calls[0][0]).toMatchObject({
      title: 'docs.revoke.title',
      message: 'docs.revoke.removedMessage',
      params: { name: 'Pedro Gil' },
      confirmLabel: 'docs.revoke.confirm',
      reason: { required: true, min: 3 },
      warnings: [
        'El documento es parte de un bloque: se revocan sus enlaces en todos los documentos del bloque.',
      ],
    });
    let req!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      req = http.expectOne(
        (r) => r.method === 'POST' && r.url === '/platform/documents/d1/signers/i9/revoke-links',
      );
    });
    expect(req.request.body).toEqual({ reason: 'se quedó con un enlace vivo' });
    req.flush({ identityId: 'i9', documents: 3, access: { links: 1, sessions: 0, handoffs: 0 } });
    await recargar();
    await vi.waitFor(() =>
      expect(ok).toHaveBeenCalledWith(
        'Documentos: 3 · Enlaces revocados: 1 · Sesiones cerradas: 0 · Pasos al celular cerrados: 0',
      ),
    );
  });

  it('la traza no ofrece cortar sin permiso de gestión ni después de un corte posterior', async () => {
    conPermisos(['platform:operations']);
    const lectura = await montar(detail(), [retiroSinCorte]);
    tab(lectura.host, 'Trazabilidad').click();
    lectura.fixture.detectChanges();
    expect(boton(lectura.host, 'Revocar enlaces')).toBeUndefined();
    lectura.fixture.destroy();

    conPermisos(['platform:operations', 'platform:operations:manage']);
    const cortado = await montar(detail(), [
      {
        type: 'admin.signer_links_revoked',
        timestamp: '2026-11-05T10:05:00.000Z',
        actor: { type: 'user', name: 'Marta Vidal' },
        details: { identityId: 'i9', links: 1, sessions: 0, handoffs: 0, documents: 1 },
      },
      retiroSinCorte,
    ]);
    tab(cortado.host, 'Trazabilidad').click();
    cortado.fixture.detectChanges();
    expect(boton(cortado.host, 'Revocar enlaces')).toBeUndefined();
  });

  it('el panel cuenta las reactivaciones y el historial dice qué se reactivó y qué respondió Registraduría', async () => {
    conPermisos(['platform:operations']);
    const base = completo();
    const { fixture, host } = await montar(
      detail({
        signers: [
          completo({
            attempts: {
              ...base.attempts,
              reactivations: { biometric: 2, document: 1, registry: 0 },
            },
            history: [
              {
                index: 0,
                rejectedAt: '2026-10-21T09:00:00.000Z',
                reactivatedAt: '2026-10-22T09:00:00.000Z',
                scopes: ['biometric', 'registry'],
                registry: { ok: true, code: 'VIGENTE', checkedAt: '2026-10-21T10:04:00.000Z' },
                files: ['selfie'],
              },
            ],
          }),
        ],
      }),
    );
    const panel = abrirPanel(fixture, host);
    const eyebrow = [...panel.querySelectorAll('.sc__eyebrow')].find((p) =>
      p.textContent?.includes('Reactivaciones desde la consola'),
    )!;
    expect(
      [...eyebrow.nextElementSibling!.querySelectorAll('dt')].map(
        (dt) => `${dt.textContent?.trim()} ${dt.nextElementSibling?.textContent?.trim()}`,
      ),
    ).toEqual(['Selfie y Liveness 2', 'Documento de identidad 1', 'Registraduría 0']);
    const consultas = [...panel.querySelectorAll('.sc__eyebrow')].find((p) =>
      p.textContent?.includes('Consultas a la Registraduría (Idéntica)'),
    )!;
    expect(
      [...consultas.nextElementSibling!.querySelectorAll('dt')].map(
        (dt) => `${dt.textContent?.trim()} ${dt.nextElementSibling?.textContent?.trim()}`,
      ),
    ).toEqual(['Rostro 2 de 3', 'Datos 1 de 3']);
    const entrada = panel.querySelector('dba-signer-record .sr__note')?.textContent ?? '';
    const limpio = entrada.replace(/\s+/g, ' ');
    expect(limpio).toContain('Reactivada desde la consola');
    expect(limpio).not.toContain('Rechazada');
    expect(limpio).toContain('Selfie y Liveness, Registraduría');
    expect(limpio).toContain('Consulta anterior a Registraduría: VIGENTE ·');
    sinLlaves(host);
  });

  it('versiones de la más nueva a la vieja con la actual marcada y separar solo con permiso', async () => {
    conPermisos(['platform:operations']);
    const { fixture, host } = await montar();
    tab(host, 'Versiones').click();
    fixture.detectChanges();
    const rows = host.querySelectorAll('.vs__row');
    expect(rows[0].textContent).toContain('v2');
    expect(rows[0].textContent).toContain('Actual');
    expect(rows[0].textContent).toContain('bbbbbbbb…bbbbbbbb');
    expect(rows[1].textContent).not.toContain('Actual');
    expect(host.querySelector('[aria-label="Separar"]')).toBeNull();
    expect(host.textContent).toContain('Ver PDF');
    expect(host.querySelector('dba-document-versions')?.textContent).not.toContain('Vence');
  });

  it('la trazabilidad usa la etiqueta conocida, cae al código y muestra la razón', async () => {
    conPermisos(['platform:operations']);
    const { fixture, host } = await montar();
    tab(host, 'Trazabilidad').click();
    fixture.detectChanges();
    const text = host.querySelector('dba-document-trace')?.textContent ?? '';
    expect(text).toContain('Finalizado por administración');
    expect(text).toContain('Razón: pedido');
    expect(text).toContain('Sistema');
    expect(host.querySelector('dba-document-trace code.dba-ref')?.textContent).toBe('algo.nuevo');
    expect(text).toContain('10.0.0.1');
  });

  it('la trazabilidad explica invitaciones, causas y validaciones, y filtra solo lo que falló', async () => {
    conPermisos(['platform:operations']);
    const { fixture, host } = await montar(detail(), [
      {
        type: 'document.close_failed',
        timestamp: '2026-10-24T10:00:00.000Z',
        actor: { type: 'system' },
        details: { error: 'El servicio de firma rechazó la petición' },
      },
      {
        type: 'identity.failed',
        timestamp: '2026-10-23T12:00:00.000Z',
        actor: { type: 'signer', name: 'Luis Mora' },
        details: { fields: ['email', 'phone'], variant: 'basic', attempts: 2, max: 6 },
      },
      {
        type: 'notification.sent',
        timestamp: '2026-10-23T10:00:00.000Z',
        actor: { type: 'user', name: 'Marta Vidal' },
        details: { sent: false, error: 'sin correo' },
      },
      {
        type: 'notification.sent',
        timestamp: '2026-10-22T10:00:00.000Z',
        actor: { type: 'user', name: 'Marta Vidal' },
        details: { sent: true, email: 'ana@x.co' },
      },
    ]);
    tab(host, 'Trazabilidad').click();
    fixture.detectChanges();
    const trace = host.querySelector('dba-document-trace')!;
    expect(trace.textContent).toContain('Causa: El servicio de firma rechazó la petición');
    expect(trace.textContent).toContain('Datos que no coinciden: Correo, Celular');
    expect(trace.textContent).toContain('Intento 2 de 6');
    expect(trace.textContent).toContain('Invitación no enviada');
    expect(trace.textContent).toContain('Sin correo: el firmante no tiene correo registrado');
    expect(trace.textContent).toContain('Correo enviado a ana@x.co');
    expect(trace.querySelectorAll('.tr__line--failed').length).toBe(3);

    const pills = [...trace.querySelectorAll<HTMLButtonElement>('db-filter-pills .pill')];
    expect(pills.map((pill) => pill.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Todo 4',
      'Solo lo que falló 3',
    ]);
    pills[1].click();
    fixture.detectChanges();
    expect(trace.querySelectorAll('dba-audit-event')).toHaveLength(3);
    expect(trace.textContent).not.toContain('Correo enviado a ana@x.co');
  });

  it('sin fallas, «Solo lo que falló» lo dice en vez de quedar en blanco', async () => {
    conPermisos(['platform:operations']);
    const { fixture, host } = await montar(detail(), [events[0]]);
    tab(host, 'Trazabilidad').click();
    fixture.detectChanges();
    const trace = host.querySelector('dba-document-trace')!;
    trace.querySelectorAll<HTMLButtonElement>('db-filter-pills .pill')[1].click();
    fixture.detectChanges();
    expect(trace.querySelectorAll('dba-audit-event')).toHaveLength(0);
    expect(trace.textContent).toContain('Nada falló en este documento.');
  });

  it('Versiones pinta los comentarios con su autor, de lo más nuevo a lo más viejo', async () => {
    conPermisos(['platform:operations']);
    const base = detail();
    const { fixture, host } = await montar(
      detail({
        versions: [
          {
            ...base.versions[0],
            comments: [
              {
                signerId: 'i1',
                comment: 'Falta la cláusula de mora',
                date: '2026-10-20T12:00:00.000Z',
              },
              { signerId: 'i1', comment: '   ' },
            ],
          },
          {
            ...base.versions[1],
            comments: [
              {
                signerId: '',
                userId: 'u9',
                comment: 'Se agregó la cláusula',
                date: '2026-10-21T12:00:00.000Z',
              },
              { signerId: 'i404', comment: 'Revisado', date: '2026-10-21T09:00:00.000Z' },
            ],
          },
        ],
      }),
    );
    tab(host, 'Versiones').click();
    fixture.detectChanges();
    const section = host.querySelector('.vs__comments')!;
    expect(section.textContent).toContain('Comentarios de las versiones (3)');
    const items = [...section.querySelectorAll('dba-audit-event')].map((item) =>
      item.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(items).toHaveLength(3);
    expect(items[0]).toContain('Usuario de la organización');
    expect(items[0]).toContain('Se agregó la cláusula');
    expect(items[0]).toContain('v2');
    expect(items[1]).toContain('Firmante');
    expect(items[1]).toContain('Revisado');
    expect(items[2]).toContain('Ana Ruiz');
    expect(items[2]).toContain('Falta la cláusula de mora');
    expect(items[2]).toContain('v1');
  });

  it('Versiones sin comentarios no pinta la sección', async () => {
    conPermisos(['platform:operations']);
    const { fixture, host } = await montar();
    tab(host, 'Versiones').click();
    fixture.detectChanges();
    expect(host.querySelector('.vs__comments')).toBeNull();
  });

  describe('agregar firmante', () => {
    const enProceso = (over: Partial<PlatformDocumentDetail> = {}) =>
      detail({
        turn: { order: 2, onHold: false, pending: 1 },
        signers: [
          platformSigner({ identityId: 'i1', signerId: 's1', name: 'Ana Ruiz', checked: true }),
          platformSigner({ identityId: 'i2', signerId: 's2', name: 'Luis Mora', order: 2 }),
        ],
        ...over,
      });
    const item = (fixture: ComponentFixture<DocumentDetailComponent>) =>
      (fixture.componentInstance as unknown as { menuItems: () => ActionMenuItem[] })
        .menuItems()
        .find((entry) => entry.key === 'addSigner');
    const abrir = (fixture: ComponentFixture<DocumentDetailComponent>, host: HTMLElement) => {
      void (
        fixture.componentInstance as unknown as { runDocument: (k: string) => Promise<void> }
      ).runDocument('addSigner');
      fixture.detectChanges();
      return host.querySelector<HTMLElement>('dba-signer-add-form');
    };
    const buscar = async (fixture: ComponentFixture<DocumentDetailComponent>, text: string) => {
      const picker = fixture.debugElement.query(By.directive(SignerCandidatePickerComponent))
        .componentInstance as unknown as {
        typed: (event: { filter: string }) => void;
        options: () => { id: string; label: string; present: boolean }[];
        pick: (id: string) => void;
      };
      picker.typed({ filter: text });
      let req!: ReturnType<HttpTestingController['expectOne']>;
      await vi.waitFor(() => {
        req = http.expectOne((r) => r.url === '/platform/documents/signer-candidates');
      });
      return { picker, req };
    };
    const pedro = {
      id: 's9',
      name: 'Pedro Gil',
      identification: '2000',
      email: 'pedro@x.co',
      minor: false,
      autoSign: false,
    };
    const campo = (modal: HTMLElement, index: number, value: string) => {
      const control = modal.querySelectorAll<HTMLInputElement>('dba-field input')[index];
      control.value = value;
      control.dispatchEvent(new Event('input'));
    };

    it('se ofrece en proceso, sale deshabilitado con la razón del core y no aparece en un documento firmado', async () => {
      conPermisos(['platform:operations', 'platform:operations:manage']);
      const abierto = await montar(enProceso());
      expect(item(abierto.fixture)).toEqual({
        key: 'addSigner',
        labelKey: 'docs.act.addSigner.label',
      });
      abierto.fixture.destroy();

      const bloque = await montar(
        enProceso({
          turn: { order: 2, onHold: false, pending: 1, addBlock: 'DOCUMENTO_EN_BLOQUE' },
        }),
      );
      expect(item(bloque.fixture)).toEqual({
        key: 'addSigner',
        labelKey: 'docs.act.addSigner.label',
        disabled: true,
        hintKey: 'docs.error.DOCUMENTO_EN_BLOQUE',
      });
      expect(abrir(bloque.fixture, bloque.host)).toBeNull();
      bloque.fixture.destroy();

      const firmado = await montar(enProceso({ status: { progress: 3, state: 0, label: '' } }));
      expect(item(firmado.fixture)).toBeUndefined();
    });

    it('busca a la persona, la agrega junto a quien está en turno, la invita y recarga', async () => {
      conPermisos(['platform:operations', 'platform:operations:manage']);
      const { fixture, host } = await montar(enProceso());
      const ok = vi.spyOn(TestBed.inject(NotificationService), 'success');
      const info = vi.spyOn(TestBed.inject(NotificationService), 'info');
      const modal = abrir(fixture, host)!;
      const confirmar = modal.querySelector<HTMLButtonElement>('.foot__go')!;
      expect(modal.textContent).toContain('al mismo tiempo que Luis Mora');
      expect(confirmar.disabled).toBe(true);

      const { picker, req } = await buscar(fixture, ' gil ');
      expect(req.request.params.get('search')).toBe('gil');
      expect(req.request.params.get('organization')).toBe('o1');
      req.flush([pedro, { ...pedro, id: 's2', name: 'Luis Mora' }]);
      await vi.waitFor(() => expect(picker.options()).toHaveLength(2));
      expect(picker.options().map((o) => o.present)).toEqual([false, true]);
      picker.pick('s9');
      campo(modal, 0, ' Codeudor ');
      campo(modal, 1, ' faltaba el codeudor ');
      fixture.detectChanges();
      sinLlaves(host);
      expect(confirmar.disabled).toBe(false);
      confirmar.click();

      let post!: ReturnType<HttpTestingController['expectOne']>;
      await vi.waitFor(() => {
        post = http.expectOne(
          (r) => r.method === 'POST' && r.url === '/platform/documents/d1/signers',
        );
      });
      expect(post.request.body).toEqual({
        signerId: 's9',
        atTurn: 2,
        typeSign: 'Codeudor',
        notify: true,
        reason: 'faltaba el codeudor',
      });
      post.flush({
        identityId: 'i9',
        order: 2,
        joins: true,
        invitable: true,
        notice: { invited: 1, mailed: 1, whatsapp: 1, autoSigned: 0 },
      });
      await recargar();
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(host.querySelector('dba-signer-add-form')).toBeNull();
      });
      expect(ok).toHaveBeenCalledWith('Pedro Gil quedó como firmante en el turno 2.');
      expect(info).toHaveBeenCalledWith('Invitaciones: 1 · por correo: 1 · por WhatsApp: 1');
    });

    it('si el core lo rechaza dice por qué y deja el formulario abierto con lo escrito', async () => {
      conPermisos(['platform:operations', 'platform:operations:manage']);
      const { fixture, host } = await montar(enProceso());
      const mal = vi.spyOn(TestBed.inject(NotificationService), 'error');
      const modal = abrir(fixture, host)!;
      const { picker, req } = await buscar(fixture, 'gil');
      req.flush([pedro]);
      await vi.waitFor(() => expect(picker.options()).toHaveLength(1));
      picker.pick('s9');
      campo(modal, 1, 'faltaba el codeudor');
      fixture.detectChanges();
      modal.querySelector<HTMLButtonElement>('.foot__go')!.click();
      await vi.waitFor(() =>
        http
          .expectOne((r) => r.url === '/platform/documents/d1/signers')
          .flush({ code: 'FIRMANTE_YA_ESTA' }, { status: 409, statusText: 'Conflict' }),
      );
      await vi.waitFor(() => http.expectOne('/platform/documents/d1').flush(enProceso()));
      http
        .expectOne('/platform/documents/d1/traceability')
        .flush({ documentId: 'd1', total: 0, events: [] });
      await vi.waitFor(() =>
        expect(mal).toHaveBeenCalledWith('Esa persona ya es firmante de este documento.'),
      );
      fixture.detectChanges();
      expect(
        host.querySelectorAll<HTMLInputElement>('dba-signer-add-form dba-field input')[1].value,
      ).toBe('faltaba el codeudor');
    });
  });

  describe('rehabilitar un documento rechazado', () => {
    const rechazado = () =>
      detail({
        status: { progress: 0, state: 0, label: 'rechazado' },
        turn: { order: 1, onHold: false, pending: 1 },
        signers: [
          platformSigner({ identityId: 'i1', name: 'Ana Ruiz', checked: true }),
          platformSigner({ identityId: 'i3', name: 'Pedro Gil', email: 'pedro@x.co' }),
        ],
        versions: [
          {
            id: 'v2',
            index: 2,
            signatureProgress: '0',
            comments: [
              { signerId: 'i3', comment: 'No era este contrato', date: '2026-12-01T09:30:00.000Z' },
            ],
          },
        ],
      });
    const items = (fixture: ComponentFixture<DocumentDetailComponent>) =>
      (fixture.componentInstance as unknown as { menuItems: () => ActionMenuItem[] })
        .menuItems()
        .map((item) => item.key);

    it('solo se ofrece con el documento rechazado y con permiso de gestionar', async () => {
      conPermisos(['platform:operations', 'platform:operations:manage']);
      const { fixture } = await montar(rechazado());
      expect(items(fixture)).toEqual(['reopen', 'regenerate', 'cancel']);
      conPermisos(['platform:operations']);
      fixture.detectChanges();
      expect(items(fixture)).toEqual([]);
    });

    it('no aparece en un documento en firma', async () => {
      conPermisos(['platform:operations', 'platform:operations:manage']);
      const { fixture } = await montar();
      expect(items(fixture)).not.toContain('reopen');
    });

    it('muestra el rechazo, conserva las firmas, manda motivo y envío, y dice el resultado', async () => {
      conPermisos(['platform:operations', 'platform:operations:manage']);
      const { fixture, host } = await montar(rechazado());
      const ok = vi.spyOn(TestBed.inject(NotificationService), 'success');
      const info = vi.spyOn(TestBed.inject(NotificationService), 'info');
      void (
        fixture.componentInstance as unknown as { runDocument: (k: string) => Promise<void> }
      ).runDocument('reopen');
      fixture.detectChanges();
      const modal = host.querySelector<HTMLElement>('dba-document-reopen-form')!;
      expect(modal.querySelector('.head__title')?.textContent).toContain('Rehabilitar documento');
      const text = () => modal.textContent?.replace(/\s+/g, ' ') ?? '';
      for (const part of [
        'Lo rechazó Pedro Gil.',
        'Motivo del rechazo: «No era este contrato»',
        'Se conservan las 1 firmas de 2',
        'nadie vuelve a firmar',
        'Enviar de nuevo el enlace a quien le toca',
        'Sin enviar el enlace, Pedro Gil no recibe aviso.',
      ]) {
        expect(text(), part).toContain(part);
      }
      sinLlaves(host);
      const confirmar = modal.querySelector<HTMLButtonElement>('.foot__go')!;
      expect(confirmar.disabled).toBe(true);
      modal.querySelector<HTMLElement>('p-toggleswitch')!.click();
      escribir(modal, 'Pedro rechazó por error, lo confirmó');
      fixture.detectChanges();
      expect(text()).not.toContain('Sin enviar el enlace');
      confirmar.click();
      let req!: ReturnType<HttpTestingController['expectOne']>;
      await vi.waitFor(() => {
        req = http.expectOne(
          (r) => r.method === 'POST' && r.url === '/platform/documents/d1/reopen',
        );
      });
      expect(req.request.body).toEqual({
        reason: 'Pedro rechazó por error, lo confirmó',
        resend: true,
      });
      req.flush({
        status: { progress: 2, state: 0 },
        signed: 1,
        total: 2,
        deadlinePassed: false,
        cancelledInFlow: [],
        resend: { sent: ['i3'], failed: [] },
      });
      await recargar();
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(host.querySelector('dba-document-reopen-form')).toBeNull();
      });
      expect(ok).toHaveBeenCalledWith('Documento rehabilitado: 1 de 2 firmas conservadas.');
      expect(info).toHaveBeenCalledWith('Enlace enviado a Pedro Gil.');
    });

    it('si el core ya no lo deja, lo dice con su frase', async () => {
      conPermisos(['platform:operations', 'platform:operations:manage']);
      const { fixture, host } = await montar(rechazado());
      const mal = vi.spyOn(TestBed.inject(NotificationService), 'error');
      void (
        fixture.componentInstance as unknown as { runDocument: (k: string) => Promise<void> }
      ).runDocument('reopen');
      fixture.detectChanges();
      const modal = host.querySelector<HTMLElement>('dba-document-reopen-form')!;
      escribir(modal, 'por error');
      fixture.detectChanges();
      modal.querySelector<HTMLButtonElement>('.foot__go')!.click();
      let req!: ReturnType<HttpTestingController['expectOne']>;
      await vi.waitFor(() => {
        req = http.expectOne(
          (r) => r.method === 'POST' && r.url === '/platform/documents/d1/reopen',
        );
      });
      expect(req.request.body).toEqual({ reason: 'por error', resend: false });
      req.flush({ code: 'REHABILITAR_NO_PERMITIDO' }, { status: 400, statusText: 'Bad Request' });
      await recargar();
      await vi.waitFor(() =>
        expect(mal).toHaveBeenCalledWith(
          'Solo se rehabilita un documento rechazado; este ya no lo está. Recarga la ficha.',
        ),
      );
    });
  });

  describe('devolver un documento firmado', () => {
    const firmado = (over: Partial<PlatformDocumentDetail> = {}) =>
      detail({
        status: { progress: 3, state: 0, label: 'firmado' },
        anchored: true,
        turn: { order: 2, onHold: false, pending: 0 },
        signers: [
          platformSigner({ identityId: 'i1', signerId: 's1', name: 'Ana Ruiz', checked: true }),
          platformSigner({
            identityId: 'i2',
            signerId: 's2',
            name: 'Luis Mora',
            order: 2,
            checked: true,
          }),
        ],
        signedReturn: { allowed: true },
        previousClosings: [],
        ...over,
      });
    const item = (fixture: ComponentFixture<DocumentDetailComponent>) =>
      (fixture.componentInstance as unknown as { menuItems: () => ActionMenuItem[] })
        .menuItems()
        .find((entry) => entry.key === 'return');
    const abrir = (fixture: ComponentFixture<DocumentDetailComponent>, host: HTMLElement) => {
      void (
        fixture.componentInstance as unknown as { runDocument: (k: string) => Promise<void> }
      ).runDocument('return');
      fixture.detectChanges();
      return host.querySelector<HTMLElement>('dba-document-return-form');
    };
    const elegir = async (fixture: ComponentFixture<DocumentDetailComponent>) => {
      const picker = fixture.debugElement.query(By.directive(SignerCandidatePickerComponent))
        .componentInstance as unknown as {
        typed: (event: { filter: string }) => void;
        options: () => unknown[];
        pick: (id: string) => void;
      };
      picker.typed({ filter: 'gil' });
      await vi.waitFor(() =>
        http
          .expectOne((r) => r.url === '/platform/documents/signer-candidates')
          .flush([
            { id: 's9', name: 'Pedro Gil', email: 'pedro@x.co', minor: false, autoSign: false },
          ]),
      );
      await vi.waitFor(() => expect(picker.options()).toHaveLength(1));
      picker.pick('s9');
    };
    const campo = (modal: HTMLElement, index: number, value: string) => {
      const control = modal.querySelectorAll<HTMLInputElement>('dba-field input')[index];
      control.value = value;
      control.dispatchEvent(new Event('input'));
    };
    const enviado = async () => {
      let post!: ReturnType<HttpTestingController['expectOne']>;
      await vi.waitFor(() => {
        post = http.expectOne(
          (r) => r.method === 'POST' && r.url === '/platform/documents/d1/return',
        );
      });
      return post;
    };
    const responderFicha = async (body: PlatformDocumentDetail) => {
      await vi.waitFor(() => http.expectOne('/platform/documents/d1').flush(body));
      http
        .expectOne('/platform/documents/d1/traceability')
        .flush({ documentId: 'd1', total: 0, events: [] });
    };

    it('se ofrece si el core lo permite, sale deshabilitado con su razón y pide permiso de gestionar', async () => {
      conPermisos(['platform:operations', 'platform:operations:manage']);
      const listo = await montar(firmado());
      expect(item(listo.fixture)).toEqual({ key: 'return', labelKey: 'docs.act.return.label' });
      conPermisos(['platform:operations']);
      listo.fixture.detectChanges();
      expect(item(listo.fixture)).toBeUndefined();
      listo.fixture.destroy();

      conPermisos(['platform:operations', 'platform:operations:manage']);
      const sinBase = await montar(
        firmado({ signedReturn: { allowed: false, block: 'SIN_PDF_BASE' } }),
      );
      expect(item(sinBase.fixture)).toEqual({
        key: 'return',
        labelKey: 'docs.act.return.label',
        disabled: true,
        hintKey: 'docs.error.SIN_PDF_BASE',
      });
      expect(abrir(sinBase.fixture, sinBase.host)).toBeNull();
      sinBase.fixture.destroy();

      const abierto = await montar();
      expect(item(abierto.fixture)).toBeUndefined();
    });

    it('explica lo que implica, agrega a la persona, la invita y recarga', async () => {
      conPermisos(['platform:operations', 'platform:operations:manage']);
      const { fixture, host } = await montar(
        firmado({ signing: { deadline: '2026-01-01T00:00:00.000Z' } }),
      );
      const ok = vi.spyOn(TestBed.inject(NotificationService), 'success');
      const info = vi.spyOn(TestBed.inject(NotificationService), 'info');
      const modal = abrir(fixture, host)!;
      const texto = () => modal.textContent?.replace(/\s+/g, ' ') ?? '';
      for (const parte of [
        'Devolver a en proceso',
        'Se conservan las 2 firmas: nadie vuelve a firmar.',
        'en el turno 3',
        'blockchain',
        'dejan de ser la versión final',
      ])
        expect(texto(), parte).toContain(parte);
      const confirmar = modal.querySelector<HTMLButtonElement>('.foot__go')!;
      expect(confirmar.disabled).toBe(true);
      await elegir(fixture);
      campo(modal, 0, ' Codeudor ');
      campo(modal, 1, ' faltaba el codeudor ');
      fixture.detectChanges();
      modal.querySelector<HTMLElement>('p-toggleswitch:has(#val-identityValid)')!.click();
      fixture.detectChanges();
      sinLlaves(host);
      expect(confirmar.disabled).toBe(false);
      confirmar.click();
      const post = await enviado();
      expect(post.request.body).toEqual({
        signerId: 's9',
        typeSign: 'Codeudor',
        identityValid: true,
        notify: true,
        reason: 'faltaba el codeudor',
      });
      post.flush({
        identityId: 'i9',
        order: 3,
        withdrawnVersions: [2],
        wasAnchored: true,
        removedDeadline: '2026-01-01T00:00:00.000Z',
        notice: { invited: 1, mailed: 1, whatsapp: 0, autoSigned: 0 },
      });
      await recargar();
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(host.querySelector('dba-document-return-form')).toBeNull();
      });
      expect(ok).toHaveBeenCalledWith(
        'Documento devuelto. Pedro Gil quedó como firmante en el turno 3. Se quitó el plazo para firmar, que ya había vencido.',
      );
      expect(info).toHaveBeenCalledWith('Invitaciones: 1 · por correo: 1 · por WhatsApp: 0');
    });

    it('si el core lo rechaza dice por qué y deja lo escrito; si ya no está firmado, cierra el formulario', async () => {
      conPermisos(['platform:operations', 'platform:operations:manage']);
      const { fixture, host } = await montar(firmado());
      const mal = vi.spyOn(TestBed.inject(NotificationService), 'error');
      const modal = abrir(fixture, host)!;
      await elegir(fixture);
      campo(modal, 1, 'faltaba el codeudor');
      fixture.detectChanges();
      const confirmar = modal.querySelector<HTMLButtonElement>('.foot__go')!;
      confirmar.click();
      (await enviado()).flush(
        { code: 'PDF_BASE_ILEGIBLE' },
        { status: 409, statusText: 'Conflict' },
      );
      await responderFicha(firmado());
      await vi.waitFor(() =>
        expect(mal).toHaveBeenCalledWith(
          'El PDF sin la hoja de firmas no se pudo leer: sin él no se puede volver a cerrar el documento.',
        ),
      );
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(confirmar.disabled).toBe(false);
      });
      expect(modal.querySelectorAll<HTMLInputElement>('dba-field input')[1].value).toBe(
        'faltaba el codeudor',
      );

      confirmar.click();
      (await enviado()).flush(
        { code: 'DOCUMENTO_NO_FIRMADO' },
        { status: 400, statusText: 'Bad Request' },
      );
      await responderFicha(detail());
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(host.querySelector('dba-document-return-form')).toBeNull();
      });
      expect(mal).toHaveBeenLastCalledWith(
        'El documento ya no está firmado: otra persona pudo devolverlo. Revisa la ficha.',
      );
    });

    it('Versiones lista los cierres anteriores y abre su PDF y su certificado, también con solo lectura', async () => {
      conPermisos(['platform:operations']);
      const restaurar = stubObjectUrls();
      vi.spyOn(window, 'open').mockReturnValue(null);
      const { fixture, host } = await montar(
        detail({
          previousClosings: [
            {
              index: 0,
              returnedAt: '2026-12-15T15:00:00.000Z',
              reason: 'Faltaba el codeudor',
              version: 2,
              checksum: 'c'.repeat(64),
              blockchainUrl: 'https://cadena/0xabc',
              certificate: { sha256: 's', issuedAt: '2026-12-01T00:00:00.000Z' },
              filing: { requested: true, number: 'R-7' },
            },
          ],
        }),
      );
      tab(host, 'Versiones').click();
      fixture.detectChanges();
      const historial = host.querySelector<HTMLElement>('dba-previous-closings')!;
      const texto = historial.textContent?.replace(/\s+/g, ' ') ?? '';
      for (const parte of ['Cierres anteriores', 'v2', 'Faltaba el codeudor', 'R-7'])
        expect(texto, parte).toContain(parte);
      expect(historial.querySelector('a')?.getAttribute('href')).toBe('https://cadena/0xabc');
      sinLlaves(host);
      const botones = [...historial.querySelectorAll<HTMLButtonElement>('button')];
      expect(botones).toHaveLength(2);
      for (const [boton, archivo] of [
        [botones[0], 'document'],
        [botones[1], 'certificate'],
      ] as const) {
        boton.click();
        await vi.waitFor(() =>
          http
            .expectOne(`/platform/documents/d1/previous-closings/0/${archivo}`)
            .flush(new Blob(['%PDF'])),
        );
        await vi.waitFor(() => {
          fixture.detectChanges();
          expect(boton.getAttribute('aria-busy')).not.toBe('true');
        });
      }
      restaurar();
    });

    it('sin cierres anteriores no pinta la sección', async () => {
      conPermisos(['platform:operations']);
      const { fixture, host } = await montar();
      tab(host, 'Versiones').click();
      fixture.detectChanges();
      expect(host.querySelector('dba-previous-closings section')).toBeNull();
    });
  });
});
