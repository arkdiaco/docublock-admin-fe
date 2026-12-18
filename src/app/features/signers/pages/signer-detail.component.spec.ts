import type { HttpTestingController } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { DialogService } from '../../../core/ui/dialog.service';
import { NotificationService } from '../../../core/ui/notification.service';
import type { PlatformSignerDetail } from '../data/signers.models';
import { SignerDetailComponent } from './signer-detail.component';
import { conPermisos, configurar, ficha } from './signers-test-kit';

describe('Firmantes › Ficha', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<SignerDetailComponent>;

  beforeEach(async () => {
    http = await configurar();
  });

  afterEach(() => http.verify());

  const abrir = async (permisos: string[], over: Partial<PlatformSignerDetail> = {}) => {
    conPermisos(permisos);
    fixture = TestBed.createComponent(SignerDetailComponent);
    fixture.componentRef.setInput('id', 's1');
    fixture.detectChanges();
    await fixture.whenStable();
    http.expectOne('/platform/signers/s1').flush(ficha(over));
    const host = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.textContent).toContain('Notaría Central');
    });
    return host;
  };

  const pulsar = (host: HTMLElement, texto: string): void => {
    [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(texto))?.click();
  };

  it('con solo lectura se ve todo y no hay acciones', async () => {
    const host = await abrir(['platform:clients:read'], {
      autoSign: true,
      autoSignAuth: { ip: '10.0.0.1' },
    });
    expect(host.textContent).toContain('10.0.0.1');
    expect(host.textContent).not.toContain('Editar datos');
    expect(host.textContent).not.toContain('Desactivar');
    expect(host.textContent).not.toContain('Desvincular');
    expect(host.textContent).not.toContain('Vincular a una organización');
    expect(host.textContent).not.toContain('Ver su wallet');
  });

  it('el menor muestra quién lo representa y el adulto a quién representa, con enlace', async () => {
    const host = await abrir(['platform:clients:read'], {
      representative: {
        id: 'papa',
        fullName: 'Luis Mora',
        identification: '79856234',
        relation: 'padre',
      },
      represents: [
        { id: 'hija', fullName: 'Sara Ruiz', identification: '1023456789', relation: 'madre' },
      ],
    });
    const texto = (host.textContent ?? '').replace(/\s+/g, ' ');
    expect(texto).toMatch(/Representado por\s*Luis Mora · 79856234 · Padre/);
    expect(texto).toMatch(/Representa a\s*Sara Ruiz · 1023456789 · Madre/);
    expect(host.querySelector('a[href$="/papa"]')?.textContent).toContain('Luis Mora');
    expect(host.querySelector('a[href$="/hija"]')?.textContent).toContain('Sara Ruiz');
  });

  it('sin representación no aparecen esas filas', async () => {
    const host = await abrir(['platform:clients:read']);
    expect(host.textContent).not.toContain('Representado por');
    expect(host.textContent).not.toContain('Representa a');
  });

  it('una persona jurídica se titula con la razón social y muestra a su representante con su documento', async () => {
    const host = await abrir(['platform:clients:read'], {
      businessName: 'Constructora SAS',
      identification: '900123456',
      kindPersonName: 'Jurídica',
      identificationTypeName: 'NIT',
      identificationRepLegal: '52111222',
    });
    expect(host.querySelector('.rec__name')?.textContent?.trim()).toBe('Constructora SAS');
    const texto = (host.textContent ?? '').replace(/\s+/g, ' ');
    expect(texto).toMatch(/Representante de la empresa\s*Ana Ruiz · 52111222/);
    expect(host.textContent).not.toMatch(/\bsig\.[a-z]/);
  });

  it('una persona natural no muestra la fila del representante de la empresa', async () => {
    const host = await abrir(['platform:clients:read']);
    expect(host.querySelector('.rec__name')?.textContent?.trim()).toBe('Ana Ruiz');
    expect(host.textContent).not.toContain('Representante de la empresa');
  });

  it('las pestañas dependen del permiso, sin pedidos que den 403', async () => {
    const host = await abrir(['platform:clients:read']);
    const pestanas = host.querySelector('db-underline-tabs')?.textContent ?? '';
    expect(pestanas).toContain('One Touch');
    expect(pestanas).not.toContain('Documentos');
    expect(pestanas).not.toContain('Historial');
  });

  it('con operaciones y plataforma aparecen Documentos e Historial', async () => {
    const host = await abrir(['platform:clients', 'platform:operations', 'platform:platform']);
    const pestanas = host.querySelector('db-underline-tabs')?.textContent ?? '';
    expect(pestanas).toContain('Documentos');
    expect(pestanas).toContain('Historial');
  });

  it('sin firma automática explica que no se activa desde la consola', async () => {
    const host = await abrir(['platform:clients:manage']);
    expect(host.textContent).toContain('no se enciende desde la consola');
    expect(host.textContent).not.toContain('Desactivar');
  });

  it('desactivar la firma automática manda el motivo y aplica la ficha', async () => {
    vi.spyOn(TestBed.inject(DialogService), 'open').mockResolvedValue({
      answer: 'confirm',
      reason: 'Lo pidió el firmante',
    });
    const host = await abrir(['platform:clients:manage'], {
      autoSign: true,
      autoSignAuth: { ip: '10.0.0.1' },
    });
    pulsar(host, 'Desactivar');
    const pedido = await vi.waitFor(() => http.expectOne('/platform/signers/s1/auto-sign/disable'));
    expect(pedido.request.body).toEqual({ reason: 'Lo pidió el firmante' });
    pedido.flush(ficha());
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.textContent).not.toContain('10.0.0.1');
    });
  });

  it('cancelar el diálogo no desactiva', async () => {
    vi.spyOn(TestBed.inject(DialogService), 'open').mockResolvedValue({ answer: 'cancel' });
    const host = await abrir(['platform:clients:manage'], { autoSign: true });
    pulsar(host, 'Desactivar');
    await fixture.whenStable();
    http.expectNone('/platform/signers/s1/auto-sign/disable');
  });

  it('si el número ya es de otro firmante, el formulario sigue abierto con el enlace a ese firmante', async () => {
    const host = await abrir(['platform:clients:manage']);
    pulsar(host, 'Editar datos');
    fixture.detectChanges();
    const formulario = fixture.debugElement.query((el) => el.name === 'dba-signer-edit-form');
    (formulario.componentInstance as { submitted: { emit: (v: unknown) => void } }).submitted.emit({
      changes: { identification: '1032456780' },
      reason: 'Número mal digitado',
    });
    const pedido = await vi.waitFor(() => http.expectOne('/platform/signers/s1'));
    expect(pedido.request.method).toBe('PATCH');
    pedido.flush(
      { code: 'FIRMANTE_EXISTE', signerId: 's7', message: 'x' },
      { status: 409, statusText: 'Conflict' },
    );
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.textContent).toContain('Ese número ya es de otro firmante');
    });
    expect(host.querySelector('dba-signer-edit-form a[href*="s7"]')).not.toBeNull();
    http.match(() => true).forEach((r) => r.flush([]));
    fixture.componentRef.setInput('id', 's7');
    fixture.detectChanges();
    await fixture.whenStable();
    http.expectOne('/platform/signers/s7').flush(ficha({ id: 's7', fullName: 'Otra Persona' }));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.textContent).toContain('Otra Persona');
    });
    expect(host.querySelector('dba-signer-edit-form')).toBeNull();
    expect(host.textContent).not.toContain('Ese número ya es de otro firmante');
  });

  describe('ver su wallet', () => {
    const pestanaFalsa = () => {
      const pestana = { opener: {} as unknown, location: { href: '' }, close: vi.fn() };
      const abrirVentana = vi.spyOn(window, 'open').mockReturnValue(pestana as unknown as Window);
      return { pestana, abrirVentana };
    };

    it('abre una pestaña en el clic y la lleva a la wallet que da el core, sin diálogo', async () => {
      const dialogo = vi.spyOn(TestBed.inject(DialogService), 'open');
      const { pestana, abrirVentana } = pestanaFalsa();
      const host = await abrir(['platform:clients:manage']);

      pulsar(host, 'Ver su wallet');
      expect(abrirVentana).toHaveBeenCalledWith('', '_blank');
      const pedido = await vi.waitFor(() => http.expectOne('/platform/signers/s1/wallet-session'));
      expect(pedido.request.method).toBe('POST');
      expect(pedido.request.body).toEqual({});
      pedido.flush({
        url: 'https://wallet.test/sesion-soporte#codigo',
        expiresAt: '2026-11-27T18:00:00Z',
      });

      await vi.waitFor(() =>
        expect(pestana.location.href).toBe('https://wallet.test/sesion-soporte#codigo'),
      );
      expect(pestana.opener).toBeNull();
      expect(pestana.close).not.toHaveBeenCalled();
      expect(dialogo).not.toHaveBeenCalled();
    });

    it('si el navegador bloquea la pestaña abre la wallet aparte', async () => {
      const abrirVentana = vi.spyOn(window, 'open').mockReturnValue(null);
      const host = await abrir(['platform:clients:manage']);

      pulsar(host, 'Ver su wallet');
      const pedido = await vi.waitFor(() => http.expectOne('/platform/signers/s1/wallet-session'));
      pedido.flush({ url: 'https://wallet.test/sesion-soporte#codigo', expiresAt: '' });

      await vi.waitFor(() =>
        expect(abrirVentana).toHaveBeenLastCalledWith(
          'https://wallet.test/sesion-soporte#codigo',
          '_blank',
          'noopener',
        ),
      );
    });

    it.each([
      [
        'SIN_WALLET',
        'Este firmante no tiene wallet: su ficha no tiene una identificación con la que entrar.',
      ],
      [
        'WALLET_SIN_URL',
        'La dirección de la wallet no está configurada en el servidor. Pídele a quien despliega que la configure.',
      ],
      ['OTRO', 'No pudimos completar la acción. Inténtalo de nuevo.'],
    ])(
      'si el core responde %s cierra la pestaña vacía y explica el motivo',
      async (code, texto) => {
        const { pestana } = pestanaFalsa();
        const fallo = vi.spyOn(TestBed.inject(NotificationService), 'error');
        const host = await abrir(['platform:clients:manage']);

        pulsar(host, 'Ver su wallet');
        const pedido = await vi.waitFor(() =>
          http.expectOne('/platform/signers/s1/wallet-session'),
        );
        pedido.flush({ message: 'x', code }, { status: 409, statusText: 'Conflict' });

        await vi.waitFor(() => expect(pestana.close).toHaveBeenCalled());
        expect(fallo).toHaveBeenCalledWith(texto);
        expect(pestana.location.href).toBe('');
      },
    );
  });

  it('un firmante que no existe ofrece volver', async () => {
    conPermisos(['platform:clients:read']);
    fixture = TestBed.createComponent(SignerDetailComponent);
    fixture.componentRef.setInput('id', 's9');
    fixture.detectChanges();
    await fixture.whenStable();
    http
      .expectOne('/platform/signers/s9')
      .flush({ code: 'FIRMANTE_NO_ENCONTRADO' }, { status: 404, statusText: 'No' });
    const host = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.textContent).toContain('Este firmante no existe.');
    });
  });
});
