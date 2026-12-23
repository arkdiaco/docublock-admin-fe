import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { AuthStore } from './auth.store';
import { PasskeyCeremony } from './passkey-ceremony.service';
import { PasskeyLogin } from './passkey-login.service';
import { NotPlatformStaffError } from './session.service';

const RETO = { challenge: 'reto-1', rpId: 'localhost', userVerification: 'required' };
const FIRMA = { id: 'cred-1', type: 'public-key' };
const SESION = { accessToken: 'acceso', refreshToken: 'refresco', sid: 's1', expiresIn: 900 };
const yo = (platformStaff: boolean) => ({
  user: { id: 'a1', names: 'Ada', surNames: 'Lovelace', email: 'ada@docublock.co', identification: '' },
  permissions: [],
  memberships: [],
  platformStaff,
  platformPermissions: [],
});

describe('PasskeyLogin', () => {
  let http: HttpTestingController;
  let service: PasskeyLogin;
  const ceremony = { supported: vi.fn(), authenticate: vi.fn(), register: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    ceremony.supported.mockReturnValue(true);
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        MessageService,
        { provide: PasskeyCeremony, useValue: ceremony },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(PasskeyLogin);
  });

  afterEach(() => http.verify());

  const pedido = async (url: string) => {
    let req!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      req = http.expectOne(url);
    });
    return req;
  };

  it('se ofrece cuando el servidor lo tiene activo', async () => {
    const disponible = service.available();
    const req = http.expectOne('/platform/auth/passkey/status');
    expect(req.request.method).toBe('GET');
    req.flush({ enabled: true });
    expect(await disponible).toBe(true);
  });

  it('no se ofrece si el servidor lo tiene apagado o no responde', async () => {
    const apagado = service.available();
    http.expectOne('/platform/auth/passkey/status').flush({ enabled: false });
    expect(await apagado).toBe(false);
    const caido = service.available();
    http.expectOne('/platform/auth/passkey/status').error(new ProgressEvent('error'));
    expect(await caido).toBe(false);
  });

  it('en un navegador sin passkeys ni siquiera pregunta', async () => {
    ceremony.supported.mockReturnValue(false);
    expect(await service.available()).toBe(false);
  });

  it('entra: pide el reto, el equipo lo firma y abre la sesión sin mandar el correo', async () => {
    ceremony.authenticate.mockResolvedValue(FIRMA);
    const entrada = service.enter();
    http.expectOne('/platform/auth/passkey/challenge').flush(RETO);
    const login = await pedido('/platform/auth/passkey/login');
    expect(ceremony.authenticate).toHaveBeenCalledWith(RETO);
    expect(login.request.body).toEqual({ challenge: 'reto-1', response: FIRMA });
    expect(login.request.headers.has('Authorization')).toBe(false);
    login.flush(SESION);
    (await pedido('/platform/auth/me')).flush(yo(true));
    await entrada;
    expect(TestBed.inject(AuthStore).accessToken()).toBe('acceso');
  });

  it('si la persona cancela en el equipo no llega nada al ingreso', async () => {
    ceremony.authenticate.mockRejectedValue(Object.assign(new Error('no'), { name: 'NotAllowedError' }));
    const entrada = service.enter();
    http.expectOne('/platform/auth/passkey/challenge').flush(RETO);
    await expect(entrada).rejects.toMatchObject({ name: 'NotAllowedError' });
    http.expectNone('/platform/auth/passkey/login');
    expect(TestBed.inject(AuthStore).isAuthenticated()).toBe(false);
  });

  it('si el perfil no es de plataforma la sesión se cierra, igual que con el código', async () => {
    ceremony.authenticate.mockResolvedValue(FIRMA);
    const entrada = service.enter();
    entrada.catch(() => undefined);
    http.expectOne('/platform/auth/passkey/challenge').flush(RETO);
    (await pedido('/platform/auth/passkey/login')).flush(SESION);
    (await pedido('/platform/auth/me')).flush(yo(false));
    (await pedido('/platform/auth/logout')).flush({ loggedOut: true });
    await expect(entrada).rejects.toBeInstanceOf(NotPlatformStaffError);
    expect(TestBed.inject(AuthStore).isAuthenticated()).toBe(false);
  });
});
