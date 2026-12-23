import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideTranslateService, TranslateLoader, TranslateService, type TranslationObject } from '@ngx-translate/core';
import { MessageService } from 'primeng/api';
import { of, type Observable } from 'rxjs';
import es from '../../../../../public/i18n/es.json';
import { PasskeyCeremony } from '../../../core/auth/passkey-ceremony.service';
import { API_BASE_URL } from '../../../core/config/api.tokens';
import { AccessComponent } from './access.component';

class CatalogoEspanol implements TranslateLoader {
  getTranslation(): Observable<TranslationObject> {
    return of(es as unknown as TranslationObject);
  }
}

describe('AccessComponent', () => {
  let http: HttpTestingController;
  const ceremony = { supported: vi.fn(), authenticate: vi.fn(), register: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    ceremony.supported.mockReturnValue(false);
    localStorage.clear();
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        MessageService,
        provideTranslateService({ loader: { provide: TranslateLoader, useClass: CatalogoEspanol }, fallbackLang: 'es' }),
        { provide: API_BASE_URL, useValue: 'http://api.test/api/core' },
        { provide: PasskeyCeremony, useValue: ceremony },
      ],
    }).compileComponents();
    TestBed.inject(TranslateService).use('es');
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const montar = () => {
    const fixture = TestBed.createComponent(AccessComponent);
    fixture.detectChanges();
    return { fixture, host: fixture.nativeElement as HTMLElement };
  };

  const escribir = (host: HTMLElement, sel: string, value: string) => {
    const input = host.querySelector<HTMLInputElement>(sel)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };

  it('arranca en el correo, con el panel firmado, y el botón se habilita con un correo válido', () => {
    const { fixture, host } = montar();
    expect(host.querySelector('.dba-eyebrow')?.textContent).toContain('Paso 1 de 2');
    expect(host.querySelector('.ac__claim')?.textContent).toContain('firmada');
    const cta = host.querySelector<HTMLButtonElement>('.ac__cta')!;
    expect(cta.disabled).toBe(true);
    escribir(host, '#ac-email', 'ada@docublock.co');
    fixture.detectChanges();
    expect(cta.disabled).toBe(false);
    expect(host.textContent).not.toMatch(/\b(access|shell|env)\.[a-zA-Z]/);
  });

  it('enviar el código pasa al paso 2 y muestra a dónde fue', async () => {
    const { fixture, host } = montar();
    escribir(host, '#ac-email', 'ada@docublock.co');
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('.ac__cta')!.click();
    http.expectOne('/platform/auth/request-otp').flush({
      sent: true,
      channel: 'ad*@docublock.co',
      resendAfterSeconds: 45,
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.querySelector('.dba-eyebrow')?.textContent).toContain('Paso 2 de 2');
    expect(host.querySelector('.ac__sent')?.textContent).toContain('ad*@docublock.co');
    expect(host.querySelector('#ac-code')).not.toBeNull();
  });

  it('un correo que no es de plataforma muestra el error en la misma pantalla y no avanza', async () => {
    const { fixture, host } = montar();
    escribir(host, '#ac-email', 'ajeno@fuera.com');
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('.ac__cta')!.click();
    http.expectOne('/platform/auth/request-otp').flush(
      { message: 'no', code: 'CUENTA_NO_EXISTE' },
      { status: 404, statusText: 'Not Found' },
    );
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.querySelector('.ac__error')?.textContent).toContain('No encontramos personal');
    expect(host.querySelector('.dba-eyebrow')?.textContent).toContain('Paso 1 de 2');
  });

  it('con el código correcto entra y navega al destino pedido', async () => {
    const ir = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    window.history.replaceState({}, '', '/acceso?redirect=%2Forganizaciones');
    const { fixture, host } = montar();
    escribir(host, '#ac-email', 'ada@docublock.co');
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('.ac__cta')!.click();
    http.expectOne('/platform/auth/request-otp').flush({ sent: true, channel: 'c', resendAfterSeconds: 0 });
    await fixture.whenStable();
    fixture.detectChanges();
    escribir(host, '#ac-code', '123456');
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('.ac__cta')!.click();
    http.expectOne('/platform/auth/login').flush({ accessToken: 'a', refreshToken: 'r', sid: 's', expiresIn: 900 });
    await Promise.resolve();
    http.expectOne('/platform/auth/me').flush({
      user: { id: 'a1', names: 'Ada', surNames: 'Lovelace', email: 'ada@docublock.co', identification: '' },
      permissions: [],
      memberships: [],
      platformStaff: true,
      platformPermissions: ['platform:platform'],
    });
    await fixture.whenStable();
    expect(ir).toHaveBeenCalledWith('/organizaciones');
    window.history.replaceState({}, '', '/');
  });

  it('un código equivocado deja el error y no navega', async () => {
    const ir = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const { fixture, host } = montar();
    escribir(host, '#ac-email', 'ada@docublock.co');
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('.ac__cta')!.click();
    http.expectOne('/platform/auth/request-otp').flush({ sent: true, channel: 'c', resendAfterSeconds: 0 });
    await fixture.whenStable();
    fixture.detectChanges();
    escribir(host, '#ac-code', '000000');
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('.ac__cta')!.click();
    http.expectOne('/platform/auth/login').flush(
      { message: 'no', code: 'OTP_INVALIDO' },
      { status: 401, statusText: 'Unauthorized' },
    );
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.querySelector('.ac__error')?.textContent).toContain('no es válido');
    expect(ir).not.toHaveBeenCalled();
  });

  describe('con passkey', () => {
    const cancelada = Object.assign(new Error('no'), { name: 'NotAllowedError' });
    const boton = (host: HTMLElement) => host.querySelector<HTMLButtonElement>('.ac__passkey');
    const textoDe = (host: HTMLElement) => host.querySelector('.ac__passkeyError')?.textContent ?? '';

    const asentar = async (fixture: { detectChanges(): void }) => {
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    };

    const montarActivo = async (enabled = true) => {
      ceremony.supported.mockReturnValue(true);
      const { fixture, host } = montar();
      http.expectOne('/platform/auth/passkey/status').flush({ enabled });
      await asentar(fixture);
      return { fixture, host };
    };

    const intentar = async (host: HTMLElement) => {
      boton(host)!.click();
      http.expectOne('/platform/auth/passkey/challenge').flush({ challenge: 'reto-1' });
    };

    const pedido = async (url: string) => {
      let req!: ReturnType<HttpTestingController['expectOne']>;
      await vi.waitFor(() => {
        req = http.expectOne(url);
      });
      return req;
    };

    it('el botón aparece solo si el servidor lo tiene activo', async () => {
      const { host } = await montarActivo();
      expect(boton(host)?.textContent).toContain('Entrar con passkey');
      expect(boton(host)?.disabled).toBe(false);
    });

    it('apagado en el servidor, la pantalla queda como siempre', async () => {
      const { host } = await montarActivo(false);
      expect(boton(host)).toBeNull();
      expect(host.querySelector('#ac-email')).not.toBeNull();
    });

    it('en un navegador sin passkeys no hay botón ni pregunta al servidor', () => {
      const { host } = montar();
      expect(boton(host)).toBeNull();
    });

    it('entra sin escribir el correo y navega al destino pedido', async () => {
      const ir = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      window.history.replaceState({}, '', '/acceso?redirect=%2Forganizaciones');
      ceremony.authenticate.mockResolvedValue({ id: 'cred-1' });
      const { fixture, host } = await montarActivo();
      await intentar(host);
      (await pedido('/platform/auth/passkey/login')).flush({ accessToken: 'a', refreshToken: 'r', sid: 's', expiresIn: 900 });
      (await pedido('/platform/auth/me')).flush({
        user: { id: 'a1', names: 'Ada', surNames: 'Lovelace', email: 'ada@docublock.co', identification: '' },
        permissions: [],
        memberships: [],
        platformStaff: true,
        platformPermissions: [],
      });
      await asentar(fixture);
      expect(ir).toHaveBeenCalledWith('/organizaciones');
      window.history.replaceState({}, '', '/');
    });

    it('mientras el equipo pregunta, no se puede pedir el código ni repetir el intento', async () => {
      ceremony.authenticate.mockReturnValue(new Promise(() => undefined));
      const { fixture, host } = await montarActivo();
      escribir(host, '#ac-email', 'ada@docublock.co');
      fixture.detectChanges();
      await intentar(host);
      await vi.waitFor(() => expect(ceremony.authenticate).toHaveBeenCalled());
      fixture.detectChanges();
      expect(boton(host)!.disabled).toBe(true);
      expect(host.querySelector<HTMLButtonElement>('.ac__cta')!.disabled).toBe(true);
    });

    it('si cancela, lo dice junto al botón, no marca el correo en rojo y deja reintentar', async () => {
      ceremony.authenticate.mockRejectedValue(cancelada);
      const { fixture, host } = await montarActivo();
      await intentar(host);
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(textoDe(host)).toContain('No se completó');
      });
      expect(host.querySelector('.ac__field--bad')).toBeNull();
      expect(boton(host)!.disabled).toBe(false);
    });

    it('una passkey que ya no abre manda al correo y al código', async () => {
      const ir = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      ceremony.authenticate.mockResolvedValue({ id: 'cred-1' });
      const { fixture, host } = await montarActivo();
      await intentar(host);
      (await pedido('/platform/auth/passkey/login')).flush(
        { message: 'no', code: 'PASSKEY_NO_VALIDA' },
        { status: 401, statusText: 'Unauthorized' },
      );
      await asentar(fixture);
      expect(textoDe(host)).toContain('no abre la consola');
      expect(ir).not.toHaveBeenCalled();
    });

    it('demasiados intentos y servidor caído se explican con su propio texto', async () => {
      const { fixture, host } = await montarActivo();
      boton(host)!.click();
      http.expectOne('/platform/auth/passkey/challenge').flush({}, { status: 429, statusText: 'Too Many' });
      await asentar(fixture);
      expect(textoDe(host)).toContain('Demasiados intentos');
      boton(host)!.click();
      http.expectOne('/platform/auth/passkey/challenge').error(new ProgressEvent('error'));
      await asentar(fixture);
      expect(textoDe(host)).toContain('No se pudo conectar');
    });

    it('en el paso del código ya no se ofrece, y el aviso se va al escribir el correo', async () => {
      ceremony.authenticate.mockRejectedValue(cancelada);
      const { fixture, host } = await montarActivo();
      await intentar(host);
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(textoDe(host)).not.toBe('');
      });
      escribir(host, '#ac-email', 'ada@docublock.co');
      fixture.detectChanges();
      expect(textoDe(host)).toBe('');
      host.querySelector<HTMLButtonElement>('.ac__cta')!.click();
      http.expectOne('/platform/auth/request-otp').flush({ sent: true, channel: 'c', resendAfterSeconds: 0 });
      await asentar(fixture);
      expect(boton(host)).toBeNull();
    });
  });
});
