import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService, TranslateLoader, TranslateService, type TranslationObject } from '@ngx-translate/core';
import { of, type Observable } from 'rxjs';
import es from '../../../../../public/i18n/es.json';
import { PasskeyCeremony } from '../../../core/auth/passkey-ceremony.service';
import { DialogService } from '../../../core/ui/dialog.service';
import { NotificationService } from '../../../core/ui/notification.service';
import { MyPasskeysComponent } from './my-passkeys.component';

class CatalogoEspanol implements TranslateLoader {
  getTranslation(): Observable<TranslationObject> {
    return of(es as unknown as TranslationObject);
  }
}

const URL = '/platform/auth/passkeys';
const MAC = {
  credentialId: 'cred/1',
  deviceName: 'Chrome · macOS',
  backedUp: true,
  createdAt: '2026-12-20T15:00:00.000Z',
  lastUsedAt: '2026-12-22T15:00:00.000Z',
};
const SIN_NOMBRE = { credentialId: 'cred-2', deviceName: null, backedUp: false, createdAt: '2026-12-21T15:00:00.000Z', lastUsedAt: null };

const fallo = (name: string) => Object.assign(new Error(name), { name });

const asentar = async (fixture: { detectChanges(): void }) => {
  await new Promise((resolve) => setTimeout(resolve));
  fixture.detectChanges();
};

describe('MyPasskeysComponent', () => {
  let http: HttpTestingController;
  const ceremony = { supported: vi.fn(), authenticate: vi.fn(), register: vi.fn() };
  const dialogs = { confirm: vi.fn() };
  const notify = { success: vi.fn(), error: vi.fn(), info: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    ceremony.supported.mockReturnValue(true);
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTranslateService({ loader: { provide: TranslateLoader, useClass: CatalogoEspanol }, fallbackLang: 'es' }),
        { provide: PasskeyCeremony, useValue: ceremony },
        { provide: DialogService, useValue: dialogs },
        { provide: NotificationService, useValue: notify },
      ],
    }).compileComponents();
    TestBed.inject(TranslateService).use('es');
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const pedido = async (method: string, url: string) => {
    let req!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      req = http.expectOne((r) => r.method === method && r.url === url);
    });
    return req;
  };

  const montar = async (body: object = { enabled: true, items: [MAC, SIN_NOMBRE] }) => {
    const fixture = TestBed.createComponent(MyPasskeysComponent);
    fixture.detectChanges();
    http.expectOne(URL).flush(body);
    await asentar(fixture);
    const host = fixture.nativeElement as HTMLElement;
    const agregar = () => host.querySelector<HTMLButtonElement>('.keys__add');
    const filas = () => Array.from(host.querySelectorAll('.dba-tr'));
    return { fixture, host, agregar, filas };
  };

  it('lista mis passkeys con su equipo, cuándo la creé y cuándo la usé', async () => {
    const { host, filas, agregar } = await montar();
    expect(filas().length).toBe(2);
    expect(filas()[0].textContent).toContain('Chrome · macOS');
    expect(filas()[0].textContent).toContain('20/12/2026');
    expect(filas()[0].textContent).toContain('22/12/2026');
    expect(filas()[1].textContent).toContain('Equipo sin identificar');
    expect(filas()[1].textContent).toContain('Sin usar');
    expect(agregar()?.textContent).toContain('Agregar passkey');
    expect(host.textContent).not.toMatch(/\b(mine|common)\.[a-zA-Z]/);
  });

  it('sin ninguna, invita a agregar la de este equipo', async () => {
    const { host, agregar } = await montar({ enabled: true, items: [] });
    expect(host.textContent).toContain('Aún no tienes passkeys');
    expect(agregar()).not.toBeNull();
  });

  it('apagado en el servidor, el bloque no se pinta', async () => {
    const { host } = await montar({ enabled: false, items: [] });
    expect(host.textContent?.trim()).toBe('');
  });

  it('en un navegador sin passkeys deja quitar las que hay y explica por qué no se puede agregar', async () => {
    ceremony.supported.mockReturnValue(false);
    const { host, filas, agregar } = await montar();
    expect(agregar()).toBeNull();
    expect(host.textContent).toContain('Este navegador no permite crear passkeys');
    expect(filas()[0].querySelector('button')).not.toBeNull();
  });

  it('si no cargan, lo dice y deja reintentar', async () => {
    const fixture = TestBed.createComponent(MyPasskeysComponent);
    fixture.detectChanges();
    http.expectOne(URL).flush({}, { status: 500, statusText: 'Error' });
    await asentar(fixture);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('No pudimos cargar tus passkeys');
    host.querySelector<HTMLButtonElement>('button')!.click();
    http.expectOne(URL).flush({ enabled: true, items: [MAC] });
    await asentar(fixture);
    expect(host.querySelectorAll('.dba-tr').length).toBe(1);
  });

  it('agregar: el equipo la crea, se guarda con su nombre y la lista se recarga', async () => {
    ceremony.register.mockResolvedValue({ id: 'nueva' });
    const { fixture, agregar, filas } = await montar({ enabled: true, items: [] });
    agregar()!.click();
    const opciones = { challenge: 'reto-9', rp: { id: 'localhost' } };
    (await pedido('POST', `${URL}/challenge`)).flush(opciones);
    const guardar = await pedido('POST', URL);
    expect(ceremony.register).toHaveBeenCalledWith(opciones);
    expect(guardar.request.body).toMatchObject({ challenge: 'reto-9', response: { id: 'nueva' } });
    expect((guardar.request.body as { deviceName: string }).deviceName.length).toBeGreaterThan(0);
    expect((guardar.request.body as { deviceName: string }).deviceName.length).toBeLessThanOrEqual(120);
    guardar.flush(MAC);
    (await pedido('GET', URL)).flush({ enabled: true, items: [MAC] });
    await asentar(fixture);
    expect(notify.success).toHaveBeenCalledWith(expect.stringContaining('Passkey agregada'));
    expect(filas().length).toBe(1);
    expect(agregar()!.disabled).toBe(false);
  });

  const agregarFallando = async (error: Error) => {
    ceremony.register.mockRejectedValue(error);
    const montado = await montar();
    montado.agregar()!.click();
    (await pedido('POST', `${URL}/challenge`)).flush({ challenge: 'reto-9' });
    await asentar(montado.fixture);
    return montado;
  };

  it('cancelar en el equipo no es un error: avisa y no guarda nada', async () => {
    const { agregar } = await agregarFallando(fallo('NotAllowedError'));
    await vi.waitFor(() => expect(notify.info).toHaveBeenCalledWith(expect.stringContaining('No se agregó')));
    expect(notify.error).not.toHaveBeenCalled();
    expect(agregar()!.disabled).toBe(false);
  });

  it('si el equipo ya tenía una, lo explica', async () => {
    await agregarFallando(fallo('InvalidStateError'));
    await vi.waitFor(() => expect(notify.info).toHaveBeenCalledWith(expect.stringContaining('ya tiene')));
  });

  it('si el equipo no puede guardar passkeys, lo explica', async () => {
    await agregarFallando(fallo('ConstraintError'));
    await vi.waitFor(() => expect(notify.error).toHaveBeenCalledWith(expect.stringContaining('huella, rostro o PIN')));
  });

  it('traduce los rechazos del servidor al guardar', async () => {
    const casos: readonly [number, string | undefined, string][] = [
      [409, undefined, 'ya tiene'],
      [400, 'PASSKEY_NO_REGISTRADA', 'no confirmó'],
      [404, 'PASSKEY_NO_DISPONIBLE', 'no está activo'],
      [429, undefined, 'Demasiados intentos'],
      [500, undefined, 'No se pudo agregar'],
    ];
    ceremony.register.mockResolvedValue({ id: 'nueva' });
    const { fixture, agregar } = await montar();
    for (const [status, code, texto] of casos) {
      notify.error.mockClear();
      notify.info.mockClear();
      agregar()!.click();
      (await pedido('POST', `${URL}/challenge`)).flush({ challenge: 'reto-9' });
      (await pedido('POST', URL)).flush({ code }, { status, statusText: 'x' });
      await vi.waitFor(() =>
        expect([...notify.error.mock.calls, ...notify.info.mock.calls].flat().join()).toContain(texto),
      );
      await asentar(fixture);
    }
  });

  it('quitar pide confirmación con el nombre del equipo y recarga', async () => {
    dialogs.confirm.mockResolvedValue(true);
    const { fixture, filas } = await montar();
    filas()[0].querySelector<HTMLButtonElement>('button')!.click();
    expect(dialogs.confirm).toHaveBeenCalledWith(expect.objectContaining({ params: { device: 'Chrome · macOS' } }));
    (await pedido('DELETE', `${URL}/cred%2F1`)).flush({ revoked: true });
    (await pedido('GET', URL)).flush({ enabled: true, items: [SIN_NOMBRE] });
    await asentar(fixture);
    expect(notify.success).toHaveBeenCalled();
    expect(filas().length).toBe(1);
  });

  it('si no confirma, no quita nada', async () => {
    dialogs.confirm.mockResolvedValue(false);
    const { fixture, filas } = await montar();
    filas()[0].querySelector<HTMLButtonElement>('button')!.click();
    await fixture.whenStable();
    http.expectNone((r) => r.method === 'DELETE');
    expect(filas().length).toBe(2);
  });

  it('si ya la había quitado desde otro lado, lo dice y recarga', async () => {
    dialogs.confirm.mockResolvedValue(true);
    const { fixture, filas } = await montar();
    filas()[1].querySelector<HTMLButtonElement>('button')!.click();
    (await pedido('DELETE', `${URL}/cred-2`)).flush({ code: 'PASSKEY_NO_EXISTE' }, { status: 404, statusText: 'x' });
    (await pedido('GET', URL)).flush({ enabled: true, items: [MAC] });
    await asentar(fixture);
    expect(notify.info).toHaveBeenCalledWith(expect.stringContaining('ya no estaba'));
    expect(filas().length).toBe(1);
  });
});
