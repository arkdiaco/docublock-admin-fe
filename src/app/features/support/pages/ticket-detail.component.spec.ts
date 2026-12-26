import { TestBed } from '@angular/core/testing';
import type { HttpTestingController, TestRequest } from '@angular/common/http/testing';
import { DialogService } from '../../../core/ui/dialog.service';
import { NotificationService } from '../../../core/ui/notification.service';
import type { TicketDetail } from '../data/support.models';
import { TicketDetailComponent } from './ticket-detail.component';
import { automatico, conPermisos, configurar, ficha } from './support-test-kit';

describe('Operación › Soporte › ficha del ticket', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    http = await configurar();
  });

  afterEach(() => http.verify());

  const montar = async (body: TicketDetail | null = ficha(), gestiona = false) => {
    const fixture = TestBed.createComponent(TicketDetailComponent);
    fixture.componentRef.setInput('id', 't1');
    fixture.detectChanges();
    if (gestiona)
      http
        .expectOne('/platform/support/agents')
        .flush([{ id: 'a1', name: 'Sam Soporte', email: 'sam@docublock.co' }]);
    const req = http.expectOne('/platform/support/tickets/t1');
    if (body) req.flush(body);
    else req.flush({ code: 'TICKET_NO_ENCONTRADO' }, { status: 404, statusText: 'Not Found' });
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

  it('solo lectura: cabecera, conversación con la nota marcada y sin gestión ni composer', async () => {
    conPermisos(['platform:operations']);
    const { host } = await montar();
    expect(host.querySelector('.rec__name')?.textContent?.trim()).toBe('No llega la clave');
    expect(host.querySelector('.rec__card')?.textContent).toContain('Abierto');
    expect(host.querySelector('.rec__meta')?.textContent).toContain('TKT-2026-000001');
    expect(host.querySelector('.rec__meta')?.textContent).toContain('Flujo de firma');
    expect(host.querySelector('db-underline-tabs')?.textContent).toContain('Conversación2');
    expect(host.querySelectorAll('.msg').length).toBe(2);
    expect(host.querySelector('.msg--note')?.textContent).toContain('Nota interna');
    expect(host.querySelector('.msg__files')?.textContent).toContain('captura.png');
    expect(host.querySelector('.td__manage')).toBeNull();
    expect(host.querySelector('.th__composer')).toBeNull();
    expect(host.textContent).not.toMatch(/\b(support|nav|common)\.[a-zA-Z]/);
  });

  it('un ticket inexistente lo dice y vuelve a la bandeja', async () => {
    conPermisos(['platform:operations']);
    const { host } = await montar(null);
    expect(host.querySelector('dba-empty-state')?.textContent).toContain('Este ticket no existe');
    expect(host.querySelector('a[dba-button]')?.getAttribute('href')).toBe('/operacion/soporte');
  });

  it('SLA, historial y datos salen en frases', async () => {
    conPermisos(['platform:operations', 'platform:clients']);
    const { fixture, host } = await montar();
    tab(host, 'SLA').click();
    fixture.detectChanges();
    expect(host.querySelector('.sla')?.textContent).toContain('Matriz por defecto');
    expect(host.querySelector('.sla')?.textContent).toContain('4 h');
    expect(host.querySelector('.sla')?.textContent).toContain('1 d');
    tab(host, 'Historial').click();
    fixture.detectChanges();
    expect(host.querySelector('.hi')?.textContent).toContain('Cambió la prioridad');
    expect(host.querySelector('.hi')?.textContent).toContain('Normal → Alta');
    tab(host, 'Datos').click();
    fixture.detectChanges();
    expect(host.querySelector('.td__dl')?.textContent).toContain('ana@x.co');
    expect(host.querySelector('.td__link')?.getAttribute('href')).toBe(
      '/clientes/organizaciones/o1',
    );
    expect(host.textContent).not.toMatch(/\b(support|nav|common)\.[a-zA-Z]/);
  });

  it('un ticket que atendió el asistente muestra qué hizo, por qué lo pasó y qué consultó', async () => {
    conPermisos(['platform:operations']);
    const { fixture, host } = await montar(
      ficha({
        messages: [
          {
            authorType: 'assistant',
            authorName: 'Asistente virtual',
            body: 'Ya lo revisa una persona',
            attachments: [],
            internalNote: false,
            createdAt: '2026-12-23T10:00:00.000Z',
          },
        ],
        auditLog: [
          {
            action: 'escalated',
            byType: 'assistant',
            byName: 'Asistente virtual',
            from: 'open',
            to: 'action_needed',
            createdAt: '2026-12-23T10:00:00.000Z',
          },
        ],
        assistant: {
          stage: 'waiting_person',
          topic: 'FIRMANTE_CORREGIR',
          level: 'IA_ACCION',
          reads: ['Detalle del documento «Contrato»'],
          replies: 1,
          firstRespondedAt: '2026-12-23T10:00:00.000Z',
          escalation: {
            reason: 'action_needed',
            summary: 'Hay que corregir el correo del firmante',
            at: '2026-12-23T10:00:00.000Z',
          },
        },
      }),
    );
    expect(host.querySelector('.msg')?.textContent).toContain('Asistente (IA)');
    tab(host, 'Asistente').click();
    fixture.detectChanges();
    const panel = host.querySelector('.ta')?.textContent ?? '';
    expect(panel).toContain('Espera a una persona');
    expect(panel).toContain('Corregir un firmante');
    expect(panel).toContain('Pide un cambio que la IA no hace');
    expect(panel).toContain('Hay que corregir el correo del firmante');
    expect(panel).toContain('Detalle del documento «Contrato»');
    tab(host, 'Historial').click();
    fixture.detectChanges();
    const historial = host.querySelector('.hi')?.textContent ?? '';
    expect(historial).toContain('Pasó el ticket a una persona');
    expect(historial).toContain('Pide un cambio que la IA no hace');
    expect(host.textContent).not.toMatch(/\b(support|nav|common)\.[a-zA-Z]/);
  });

  it('sin asistente no hay pestaña del asistente', async () => {
    conPermisos(['platform:operations']);
    const { host } = await montar(ficha({ assistant: null }));
    expect(tab(host, 'Asistente')).toBeUndefined();
  });

  it('con gestión responde como nota interna y recarga', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const { fixture, host } = await montar(ficha(), true);
    const ok = vi.spyOn(TestBed.inject(NotificationService), 'success');
    expect(host.querySelector('.td__manage')).not.toBeNull();
    const area = host.querySelector<HTMLTextAreaElement>('.th__composer textarea')!;
    area.value = '  Escalado al operador  ';
    area.dispatchEvent(new Event('input'));
    host.querySelector<HTMLElement>('#ticket-internal')!.click();
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('.th__bar button[dba-button]')!.click();
    let req!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      req = http.expectOne(
        (r) => r.method === 'POST' && r.url === '/platform/support/tickets/t1/messages',
      );
    });
    expect(req.request.body).toEqual({ body: 'Escalado al operador', internalNote: true });
    req.flush({});
    await vi.waitFor(() => http.expectOne('/platform/support/tickets/t1').flush(ficha()));
    await vi.waitFor(() => expect(ok).toHaveBeenCalledWith('Nota guardada'));
  });

  it('cambiar la prioridad confirma; si se cancela, el selector vuelve al valor real', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const { fixture } = await montar(ficha(), true);
    const confirmar = vi.spyOn(TestBed.inject(DialogService), 'confirm').mockResolvedValue(false);
    const cmp = fixture.componentInstance as unknown as {
      changePriority: (p: string) => Promise<void>;
      priorityDraft: () => string;
    };
    await cmp.changePriority('critical');
    expect(confirmar.mock.calls[0][0].params).toEqual({ from: 'Alta', to: 'Crítica' });
    expect(cmp.priorityDraft()).toBe('high');
  });

  it('asignar manda el agente y un error conocido sale como frase', async () => {
    conPermisos(['platform:operations', 'platform:operations:manage']);
    const { fixture } = await montar(ficha(), true);
    vi.spyOn(TestBed.inject(DialogService), 'confirm').mockResolvedValue(true);
    const mal = vi.spyOn(TestBed.inject(NotificationService), 'error');
    const cmp = fixture.componentInstance as unknown as {
      changeAgent: (id: string) => Promise<void>;
      agentDraft: () => string | null;
    };
    void cmp.changeAgent('a1');
    let req!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      req = http.expectOne(
        (r) => r.method === 'PATCH' && r.url === '/platform/support/tickets/t1/assign',
      );
    });
    expect(req.request.body).toEqual({ assignedToId: 'a1' });
    req.flush({ code: 'ASIGNADO_NO_ES_AGENTE' }, { status: 400, statusText: 'Bad Request' });
    await vi.waitFor(() =>
      expect(mal).toHaveBeenCalledWith('Esa persona no es agente activo de la plataforma.'),
    );
    expect(cmp.agentDraft()).toBeNull();
  });

  it('un ticket automático abre en el fallo: resumen, cada fallo en palabras y cada WhatsApp', async () => {
    conPermisos(['platform:operations']);
    const { host } = await montar(automatico());
    expect(host.querySelector('db-underline-tabs')?.textContent).toContain('Fallo en la firma2');
    const fallo = host.querySelector('.tf')!;
    const resumen = fallo.querySelector('.tf__summary')!.textContent!;
    expect(resumen).toContain('Julián Ruiz');
    expect(resumen).toContain('+573001112233');
    expect(resumen).toContain('julian@x.co');
    expect(resumen).toContain('Quedó bloqueado');
    expect(fallo.querySelector('.tf__summary a')?.getAttribute('href')).toBe(
      '/operacion/documentos/d1',
    );
    expect(fallo.querySelector('.tf__summary a')?.textContent).toContain('Contrato de obra');
    const fallos = fallo.querySelector('.tf__failures')!.textContent!;
    expect(fallos).toContain('El número de cédula leído no coincide con el registrado');
    expect(fallos).toContain('Intento 3 de 3');
    expect(fallos).toContain('CEDULA_NO_COINCIDE');
    const envios = fallo.querySelector('.tf__notices')!.textContent!;
    expect(envios).toContain('Al creador del documento');
    expect(envios).toContain('Enviado a +573109998877');
    expect(envios).toContain('wamid.HBgM');
    expect(envios).toContain('No se envió: Plantilla no aprobada');
    expect(host.textContent).not.toMatch(/\b(support|nav|common)\.[a-zA-Z]/);
  });

  describe('firma aprobada sin aplicar', () => {
    const atascado = (): TicketDetail =>
      ficha({
        subject: 'La firma aprobada de Hugo Blandón no se aplicó en «Contrato de arrendamiento»',
        createdByType: 'system',
        category: 'signature',
        requesterName: 'Hugo Blandón',
        requesterEmail: undefined,
        documentId: 'd1',
        tags: ['automatico', 'firma-atascada'],
        metadata: {
          origin: 'signature_stuck',
          identityId: 'i1',
          signerEmail: 'hugo@x.co',
          documentName: 'Contrato de arrendamiento',
          stuck: [
            {
              code: 'ALMACENAMIENTO_NO_DISPONIBLE',
              reason: 'No se pudo leer el archivo almacenado',
              attempts: 1,
              at: '2026-11-27T14:15:44Z',
            },
          ],
        },
      });

    it('abre en su pestaña con el motivo y, sin permiso de gestión, sin botón', async () => {
      conPermisos(['platform:operations']);
      const { host } = await montar(atascado());
      expect(host.querySelector('db-underline-tabs')?.textContent).toContain('Firma sin aplicar1');
      const panel = host.querySelector('.ts')!.textContent!;
      expect(panel).toContain('Hugo Blandón');
      expect(panel).toContain('hugo@x.co');
      expect(panel).toContain('No se pudo leer el archivo almacenado');
      expect(panel).toContain('Intento 1');
      expect(panel).toContain('ALMACENAMIENTO_NO_DISPONIBLE');
      expect(host.querySelector('.ts a')?.getAttribute('href')).toBe('/operacion/documentos/d1');
      expect(host.querySelector('.ts button')).toBeNull();
      expect(host.textContent).not.toMatch(/\b(support|nav|common)\.[a-zA-Z]/);
    });

    it('«Aplicar firma» pide motivo, llama al documento y recarga el ticket', async () => {
      conPermisos(['platform:operations', 'platform:operations:manage']);
      const { fixture, host } = await montar(atascado(), true);
      const abrir = vi
        .spyOn(TestBed.inject(DialogService), 'open')
        .mockResolvedValue({ answer: 'confirm', reason: ' AWS volvió ' });
      const exito = vi.spyOn(TestBed.inject(NotificationService), 'success');
      const boton = [...host.querySelectorAll<HTMLButtonElement>('.ts button')].find((b) =>
        b.textContent?.includes('Aplicar firma'),
      )!;
      boton.click();
      let pedido: TestRequest | undefined;
      await vi.waitFor(() => {
        pedido = http.expectOne('/platform/documents/d1/signers/i1/apply-signature');
      });
      expect(abrir.mock.calls[0][0].params).toEqual({ name: 'Hugo Blandón' });
      expect(pedido!.request.body).toEqual({ reason: 'AWS volvió' });
      pedido!.flush({ applied: true, allSigned: true, currentOrder: 2 });
      await vi.waitFor(() => {
        fixture.detectChanges();
        http.expectOne('/platform/support/tickets/t1').flush(atascado());
      });
      await vi.waitFor(() =>
        expect(exito).toHaveBeenCalledWith('Se aplicó la firma y el documento quedó firmado'),
      );
    });
  });

  it('un ticket automático sin WhatsApp lo dice, y uno normal no tiene la pestaña', async () => {
    conPermisos(['platform:operations']);
    const sinEnvios = automatico();
    sinEnvios.metadata = { ...sinEnvios.metadata, notices: [] };
    const { host } = await montar(sinEnvios);
    expect(host.querySelector('.tf__notices')?.textContent).toContain(
      'No se ha enviado ningún WhatsApp',
    );
    TestBed.resetTestingModule();
    http = await configurar();
    conPermisos(['platform:operations']);
    const normal = await montar(ficha());
    expect(normal.host.querySelector('db-underline-tabs')?.textContent).not.toContain('Fallo');
    expect(normal.host.querySelector('.tf')).toBeNull();
  });

  describe('conversación por WhatsApp', () => {
    const haceHoras = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();
    const conversando = (ultimo: string): TicketDetail => {
      const base = automatico();
      return {
        ...base,
        metadata: {
          ...base.metadata,
          whatsappChat: {
            phone: '+573001112233',
            to: 'signer',
            lastInboundAt: ultimo,
            lastInboundId: 'wamid.in2',
          },
        },
        messages: [
          {
            authorType: 'signer',
            authorName: 'Julián Ruiz',
            body: 'No me deja tomar la foto',
            attachments: [],
            internalNote: false,
            createdAt: '2026-11-25T16:00:00.000Z',
            channel: 'whatsapp',
            externalId: 'wamid.in2',
          },
          {
            authorType: 'agent',
            authorName: 'Sam Soporte',
            body: 'Prueba con más luz',
            attachments: [],
            internalNote: false,
            createdAt: '2026-11-25T16:05:00.000Z',
            channel: 'whatsapp',
            externalId: 'wamid.out',
          },
          {
            authorType: 'agent',
            authorName: 'Sam Soporte',
            body: '¿Pudiste?',
            attachments: [],
            internalNote: false,
            createdAt: '2026-11-26T17:00:00.000Z',
            channel: 'whatsapp',
            deliveryError: 'WHATSAPP_VENTANA_CERRADA',
          },
          {
            authorType: 'agent',
            authorName: 'Sam Soporte',
            body: 'Reintento',
            attachments: [],
            internalNote: false,
            createdAt: '2026-11-26T17:01:00.000Z',
            channel: 'whatsapp',
            deliveryError: 'WHATSAPP_NO_ENVIADO',
          },
        ],
      };
    };

    it('cada mensaje dice si llegó o salió por WhatsApp, y por qué no salió', async () => {
      conPermisos(['platform:operations']);
      const { host } = await montar(conversando(haceHoras(2)));
      tab(host, 'Conversación').click();
      await vi.waitFor(() => expect(host.querySelectorAll('.msg').length).toBe(4));
      const msgs = [...host.querySelectorAll('.msg')].map((m) => m.textContent ?? '');
      expect(msgs[0]).toContain('Llegó por WhatsApp');
      expect(msgs[1]).toContain('Enviado por WhatsApp');
      expect(msgs[2]).toContain('No salió por WhatsApp');
      expect(msgs[2]).toContain('Pasaron más de 24 horas');
      expect(msgs[3]).toContain('No salió por WhatsApp');
      expect(msgs[3]).toContain('WhatsApp no la aceptó');
      expect(host.textContent).not.toMatch(/\b(support|nav|common)\.[a-zA-Z]/);
    });

    it('dentro de las 24 horas el composer avisa que la respuesta también sale por WhatsApp', async () => {
      conPermisos(['platform:operations', 'platform:operations:manage']);
      const { fixture, host } = await montar(conversando(haceHoras(2)), true);
      tab(host, 'Conversación').click();
      fixture.detectChanges();
      const composer = host.querySelector('.th__composer')!;
      expect(composer.textContent).toContain('También sale por WhatsApp a +573001112233');
      expect(composer.querySelector('.th__warn')).toBeNull();
      expect(host.querySelector<HTMLButtonElement>('.th__bar button[dba-button]')).not.toBeNull();
    });

    it('pasadas las 24 horas avisa que no saldrá por WhatsApp, sin bloquear el envío', async () => {
      conPermisos(['platform:operations', 'platform:operations:manage']);
      const { fixture, host } = await montar(conversando(haceHoras(30)), true);
      tab(host, 'Conversación').click();
      fixture.detectChanges();
      const aviso = host.querySelector('.th__composer .th__warn');
      expect(aviso?.textContent).toContain('no saldrá por WhatsApp');
      const area = host.querySelector<HTMLTextAreaElement>('.th__composer textarea')!;
      area.value = 'Hola';
      area.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(host.querySelector<HTMLButtonElement>('.th__bar button[dba-button]')!.disabled).toBe(
        false,
      );
      host.querySelector<HTMLElement>('#ticket-internal')!.click();
      fixture.detectChanges();
      expect(host.querySelector('.th__composer .th__warn')).toBeNull();
      expect(host.querySelector('.th__composer')?.textContent).not.toContain('WhatsApp');
    });
  });
});
