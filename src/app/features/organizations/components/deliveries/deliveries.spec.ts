import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateLoader, TranslateService, type TranslationObject } from '@ngx-translate/core';
import { MessageService } from 'primeng/api';
import { of, type Observable } from 'rxjs';
import es from '../../../../../../public/i18n/es.json';
import { AuthStore } from '../../../../core/auth/auth.store';
import { DialogService } from '../../../../core/ui/dialog.service';
import { NotificationService } from '../../../../core/ui/notification.service';
import type { DeliveryDraft, OrgDelivery } from '../../data/deliveries.models';
import type { PlatformOrgDetail } from '../../data/organizations.models';
import { DELIVERY_POLL_MS, OrgDeliveriesTabComponent } from './org-deliveries-tab.component';
import { DeliveryComposerComponent } from './delivery-composer.component';

class CatalogoEspanol implements TranslateLoader {
  getTranslation(): Observable<TranslationObject> {
    return of(es as unknown as TranslationObject);
  }
}

const URL = '/platform/organizations/org-1/documents-deliveries';
const org = (over: Partial<PlatformOrgDetail> = {}): PlatformOrgDetail =>
  ({ id: 'org-1', businessName: 'Constructora Andina', email: 'hola@andina.test', ...over }) as PlatformOrgDetail;

const envio = (over: Partial<OrgDelivery> = {}): OrgDelivery => ({
  id: 'd-1',
  state: 'sent',
  recipients: ['ana@e2e.test', 'luis@e2e.test'],
  subject: 'Tus documentos',
  message: 'Hola\nAquí van.',
  error: null,
  createdAt: '2026-12-22T15:00:00.000Z',
  createdByName: 'Marta Vidal',
  sentAt: '2026-12-22T15:02:00.000Z',
  revokedAt: null,
  revokedByName: null,
  package: {
    id: 'p-1',
    state: 'done',
    total: 3,
    processed: 3,
    parts: [{ index: 1, bytes: 1048576, documents: 2 }],
    omitted: [{ id: 'x', code: 'CT-1', name: 'Plano', reason: 'MUY_GRANDE' }],
    incomplete: [{ id: 'y', code: null, name: 'Poder', missing: ['01-documento-firmado.pdf'] }],
    expiresAt: '2027-01-21T15:00:00.000Z',
    expired: false,
    url: 'https://core.test/public/inactive-exports/tok',
  },
  ...over,
});

const texto = (host: HTMLElement): string => host.textContent?.replace(/\s+/g, ' ') ?? '';
const boton = (host: HTMLElement, nombre: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll('button')].find((b) => texto(b).trim() === nombre);

let http: HttpTestingController;

beforeEach(async () => {
  await TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      MessageService,
      provideTranslateService({ loader: { provide: TranslateLoader, useClass: CatalogoEspanol }, fallbackLang: 'es' }),
    ],
  }).compileComponents();
  TestBed.inject(TranslateService).use('es');
  http = TestBed.inject(HttpTestingController);
});

afterEach(() => http.verify());

const perfil = (permisos: string[]) =>
  TestBed.inject(AuthStore).setProfile({
    user: { id: 'x', names: 'Marta', surNames: 'Vidal', email: 'm@d.co', identification: '', imageProfile: null },
    platformStaff: true,
    platformPermissions: permisos,
  });

describe('Enviar documentos: armar el correo', () => {
  const montar = async (o = org(), draft: DeliveryDraft | null = null) => {
    const fixture = TestBed.createComponent(DeliveryComposerComponent);
    fixture.componentRef.setInput('org', o);
    fixture.componentRef.setInput('draft', draft);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, host: fixture.nativeElement as HTMLElement };
  };
  const escribir = (host: HTMLElement, etiqueta: string, valor: string) => {
    const label = [...host.querySelectorAll('label')].find((l) => texto(l).trim() === etiqueta)!;
    const control = host.querySelector<HTMLInputElement>(`#${label.getAttribute('for')}`)!;
    control.value = valor;
    control.dispatchEvent(new Event('input'));
  };

  it('viene con el correo de la organización y un texto listo para enviar, y se ve cómo queda', async () => {
    const { host } = await montar();
    expect(host.querySelector<HTMLInputElement>('input')?.value).toBe('hola@andina.test');
    expect(texto(host.querySelector('.mail')!)).toContain('Hola, Constructora Andina');
    expect(texto(host.querySelector('.mail')!)).toContain('Descargar documentos');
    expect(boton(host, 'Enviar correo')?.disabled).toBe(false);
  });

  it('manda destinatarios, asunto y mensaje, y avisa que ya se está preparando', async () => {
    const { fixture, host } = await montar();
    const enviados: OrgDelivery[] = [];
    fixture.componentInstance.sent.subscribe((d) => enviados.push(d));
    escribir(host, 'Para', 'ana@e2e.test, luis@e2e.test');
    escribir(host, 'Asunto', ' Entrega ');
    escribir(host, 'Mensaje', 'Hola\n\nAquí van.');
    fixture.detectChanges();
    expect(texto(host.querySelector('.mail')!)).toContain('Entrega');
    boton(host, 'Enviar correo')!.click();
    const req = http.expectOne({ method: 'POST', url: URL });
    expect(req.request.body).toEqual({
      recipients: ['ana@e2e.test', 'luis@e2e.test'],
      subject: 'Entrega',
      message: 'Hola\n\nAquí van.',
    });
    req.flush(envio({ state: 'preparing' }));
    await fixture.whenStable();
    expect(enviados).toHaveLength(1);
  });

  it('un correo mal escrito se nombra y no deja enviar', async () => {
    const { fixture, host } = await montar();
    escribir(host, 'Para', 'ana@e2e.test, luis@');
    fixture.detectChanges();
    expect(texto(host)).toContain('Revisa este correo: luis@');
    expect(boton(host, 'Enviar correo')?.disabled).toBe(true);
  });

  it('sin correo en la organización pide escribir uno', async () => {
    const { host } = await montar(org({ email: undefined }));
    expect(host.querySelector<HTMLInputElement>('input')?.value).toBe('');
    expect(boton(host, 'Enviar correo')?.disabled).toBe(true);
  });

  it('cerrar sin enviar conserva lo escrito', async () => {
    const { fixture, host } = await montar();
    const cerrados: DeliveryDraft[] = [];
    fixture.componentInstance.dismissed.subscribe((d) => cerrados.push(d));
    escribir(host, 'Asunto', 'A medias');
    fixture.detectChanges();
    boton(host, 'Cancelar')!.click();
    expect(cerrados[0].subject).toBe('A medias');
    const otra = await montar(org(), cerrados[0]);
    expect(texto(otra.host.querySelector('.mail')!)).toContain('A medias');
  });

  it('si la organización no tiene documentos lo explica', async () => {
    const { fixture, host } = await montar();
    const avisos = vi.spyOn(TestBed.inject(MessageService), 'add');
    boton(host, 'Enviar correo')!.click();
    http.expectOne(URL).flush({ code: 'ORGANIZACION_SIN_DOCUMENTOS' }, { status: 422, statusText: 'x' });
    await fixture.whenStable();
    expect(JSON.stringify(avisos.mock.calls)).toContain('no tiene documentos');
  });
});

describe('Enviar documentos: historial', () => {
  const montar = async (envios: OrgDelivery[] | 'falla', permisos = ['platform:clients:manage']) => {
    perfil(permisos);
    const fixture = TestBed.createComponent(OrgDeliveriesTabComponent);
    fixture.componentRef.setInput('org', org());
    fixture.detectChanges();
    const req = http.expectOne(URL);
    if (envios === 'falla') req.flush({}, { status: 500, statusText: 'x' });
    else req.flush(envios);
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, host: fixture.nativeElement as HTMLElement };
  };

  it('muestra a quién, quién lo envió, el estado y hasta cuándo sirve', async () => {
    const { host } = await montar([envio()]);
    const fila = texto(host.querySelector('.dba-tr')!);
    expect(fila).toContain('Tus documentos');
    expect(fila).toContain('ana@e2e.test, luis@e2e.test');
    expect(fila).toContain('Marta Vidal');
    expect(fila).toContain('Enviado');
    expect(fila).toContain('21/01/2027');
  });

  it('sin envíos lo dice, y si falla deja reintentar', async () => {
    expect(texto((await montar([])).host)).toContain('Todavía no se han enviado documentos');
    const { fixture, host } = await montar('falla');
    boton(host, 'Reintentar')!.click();
    http.expectOne(URL).flush([envio()]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(texto(host)).toContain('Enviado');
  });

  it('con solo lectura se ve el detalle, sin acciones de envío', async () => {
    const { host } = await montar([envio()], ['platform:clients']);
    expect(boton(host, 'Ver')).toBeDefined();
    expect(boton(host, 'Anular')).toBeUndefined();
    expect(boton(host, 'Nuevo envío')).toBeUndefined();
  });

  it('el detalle muestra el mensaje y los documentos que no entraron o van incompletos', async () => {
    const { fixture, host } = await montar([envio()]);
    boton(host, 'Ver')!.click();
    fixture.detectChanges();
    const modal = texto(host.querySelector('[role="dialog"]')!);
    expect(modal).toContain('Aquí van.');
    expect(modal).toContain('https://core.test/public/inactive-exports/tok');
    expect(modal).toContain('Plano');
    expect(modal).toContain('su expediente pesa más de 100 MB');
    expect(modal).toContain('falta 01-documento-firmado.pdf');
  });

  it('anular pide confirmación y deja la fila anulada', async () => {
    const { fixture, host } = await montar([envio()]);
    const dialogo = vi.spyOn(TestBed.inject(DialogService), 'confirm').mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    boton(host, 'Anular')!.click();
    await fixture.whenStable();
    http.expectNone(`${URL}/d-1/revoke`);
    boton(host, 'Anular')!.click();
    await fixture.whenStable();
    expect(dialogo).toHaveBeenCalledTimes(2);
    http.expectOne({ method: 'POST', url: `${URL}/d-1/revoke` }).flush(envio({ state: 'revoked', revokedAt: '2026-12-22T16:00:00.000Z', revokedByName: 'Marta Vidal' }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(texto(host)).toContain('Anulado');
    expect(boton(host, 'Anular')).toBeUndefined();
  });

  it('un envío fallido dice por qué y se reintenta', async () => {
    const { fixture, host } = await montar([envio({ state: 'failed', error: 'CORREO_NO_ENVIADO', sentAt: null })]);
    expect(texto(host)).toContain('No se pudo entregar el correo');
    boton(host, 'Reintentar')!.click();
    http.expectOne({ method: 'POST', url: `${URL}/d-1/retry` }).flush(envio());
    await fixture.whenStable();
    fixture.detectChanges();
    expect(texto(host)).toContain('Enviado');
  });

  it('si el correo falló pero el enlace sigue vivo, dice hasta cuándo sirve y también deja anularlo', async () => {
    const { host } = await montar([envio({ state: 'failed', error: 'CORREO_NO_ENVIADO', sentAt: null })]);
    expect(boton(host, 'Reintentar')).toBeDefined();
    expect(boton(host, 'Anular')).toBeDefined();
    expect(texto(host.querySelector('.dba-tr')!)).toContain('21/01/2027');
  });

  it('si falló la preparación no hay enlace que anular', async () => {
    const { host } = await montar([envio({ state: 'failed', error: 'PREPARACION_FALLIDA', sentAt: null, package: null })]);
    expect(boton(host, 'Reintentar')).toBeDefined();
    expect(boton(host, 'Anular')).toBeUndefined();
  });

  it('al cancelar un envío, las dos respuestas se distinguen', async () => {
    const { host } = await montar([envio({ state: 'preparing', sentAt: null, package: null })]);
    const confirmar = vi.spyOn(TestBed.inject(DialogService), 'confirm').mockResolvedValue(false);
    boton(host, 'Cancelar envío')!.click();
    expect(confirmar).toHaveBeenCalledWith(
      expect.objectContaining({ confirmLabel: 'deliv.cancel.confirm', cancelLabel: 'deliv.cancel.keep' }),
    );
  });

  it('si el correo salió mientras se confirmaba la cancelación, lo dice', async () => {
    const { fixture, host } = await montar([envio({ state: 'preparing', sentAt: null, package: null })]);
    vi.spyOn(TestBed.inject(DialogService), 'confirm').mockResolvedValue(true);
    const aviso = vi.spyOn(TestBed.inject(NotificationService), 'success');
    boton(host, 'Cancelar envío')!.click();
    await fixture.whenStable();
    http.expectOne({ method: 'POST', url: `${URL}/d-1/revoke` }).flush(envio({ state: 'revoked', revokedAt: '2026-12-22T19:00:00.000Z' }));
    await fixture.whenStable();
    expect(aviso).toHaveBeenCalledWith(expect.stringContaining('El correo ya había salido'));
  });

  it('mientras se prepara muestra el avance y se actualiza solo', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      perfil(['platform:clients:manage']);
      const fixture = TestBed.createComponent(OrgDeliveriesTabComponent);
      fixture.componentRef.setInput('org', org());
      fixture.detectChanges();
      const base = envio();
      http.expectOne(URL).flush([envio({ state: 'preparing', sentAt: null, package: { ...base.package!, state: 'running', processed: 1, url: null } })]);
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      expect(texto(host)).toContain('Van 1 de 3 documentos');
      await vi.advanceTimersByTimeAsync(DELIVERY_POLL_MS);
      http.expectOne(URL).flush([base]);
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
      expect(texto(host)).toContain('Enviado');
      await vi.advanceTimersByTimeAsync(DELIVERY_POLL_MS * 2);
      http.expectNone(URL);
    } finally {
      vi.useRealTimers();
    }
  });
});
