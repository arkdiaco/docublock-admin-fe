import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import {
  provideTranslateService,
  TranslateLoader,
  TranslateService,
  type TranslationObject,
} from '@ngx-translate/core';
import { MessageService } from 'primeng/api';
import { of, type Observable } from 'rxjs';
import es from '../../../../public/i18n/es.json';
import { AuthStore } from '../../core/auth/auth.store';
import { DialogService } from '../../core/ui/dialog.service';
import { NotificationService } from '../../core/ui/notification.service';
import {
  LEGACY_POLL_MS,
  OrgLegacyFilesTabComponent,
} from './components/legacy-files/org-legacy-files-tab.component';
import type {
  FileMigrationView,
  LegacyFileOrganizations,
  OrganizationLegacyFiles,
} from './data/legacy-files.models';
import { fileNameOfUrl, kindLabelKey } from './data/legacy-files-view';
import type { PlatformOrgDetail } from './data/organizations.models';
import { LegacyFileOrganizationsComponent } from './pages/legacy-file-organizations.component';

class CatalogoEspanol implements TranslateLoader {
  getTranslation(): Observable<TranslationObject> {
    return of(es as unknown as TranslationObject);
  }
}

const LLAVE_CRUDA = /\b(olf|lfo|nav|common|orgd)\.[a-zA-Z.]+/;
const ORG = { id: 'org-1', businessName: 'Colegio Andino' } as PlatformOrgDetail;
const INVENTARIO = '/platform/organizations/org-1/legacy-files';
const TRASLADO = '/platform/organizations/org-1/legacy-files/migration';
const S3 = 'https://arkdia.s3.amazonaws.com';

const inventario = (over: Partial<OrganizationLegacyFiles> = {}): OrganizationLegacyFiles => ({
  organizationId: 'org-1',
  businessName: 'Colegio Andino',
  files: 12,
  references: 19,
  byKind: [
    { kind: 'documents', files: 9, references: 15 },
    { kind: 'stamps', files: 3, references: 1 },
  ],
  byBucket: [{ name: 'arkdia', count: 12 }],
  byCollection: [{ name: 'documents', count: 15 }],
  ...over,
});

const traslado = (over: Partial<FileMigrationView> = {}): FileMigrationView => ({
  id: 'm1',
  organizationId: 'org-1',
  mode: 'copy',
  state: 'running',
  startedBy: 'admin',
  startedAt: '2026-12-01T15:00:00.000Z',
  files: 12,
  references: 19,
  progress: { pending: 8, copied: 3, reverted: 0, failed: 1, repointed: 5, unchanged: 1 },
  failures: [
    { url: `${S3}/carpeta/contrato%20viejo.pdf`, kind: 'documents', code: 'NO_EXISTE_EN_S3', detail: 's3_404', references: 2 },
  ],
  revertible: true,
  ...over,
});

const texto = (el: Element | null): string => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

const asentar = async (fixture: ComponentFixture<unknown>) => {
  fixture.detectChanges();
  for (let vuelta = 0; vuelta < 20; vuelta += 1) await Promise.resolve();
  fixture.detectChanges();
};

const boton = (host: HTMLElement, label: string) =>
  [...host.querySelectorAll<HTMLButtonElement>('button')].find((b) => texto(b) === label);

describe('Archivos en AWS', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OrgLegacyFilesTabComponent, LegacyFileOrganizationsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        MessageService,
        provideTranslateService({
          loader: { provide: TranslateLoader, useClass: CatalogoEspanol },
          fallbackLang: 'es',
        }),
      ],
    }).compileComponents();
    TestBed.inject(TranslateService).use('es');
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  const conPermisos = (permisos: string[]) =>
    TestBed.inject(AuthStore).setProfile({
      user: { id: 'x', names: 'Marta', surNames: 'Vidal', email: 'm@d.co', identification: '', imageProfile: null },
      platformStaff: true,
      platformPermissions: permisos,
    });

  describe('pestaña de la organización', () => {
    const montar = async (
      permisos: string[],
      job: FileMigrationView | null,
      files: OrganizationLegacyFiles = inventario(),
    ) => {
      conPermisos(permisos);
      const fixture = TestBed.createComponent(OrgLegacyFilesTabComponent);
      fixture.componentRef.setInput('org', ORG);
      fixture.detectChanges();
      http.expectOne(INVENTARIO).flush(files);
      http.expectOne(TRASLADO).flush(job);
      await asentar(fixture);
      return { fixture, host: fixture.nativeElement as HTMLElement };
    };

    it('cuenta lo que sigue en AWS por tipo y, sin traslado, ofrece pasarlo a GCP', async () => {
      const { host } = await montar(['platform:platform:manage'], null);
      const cuerpo = texto(host);
      expect(cuerpo).toContain('Lo que sigue en AWS');
      expect(cuerpo).toContain('Documentos');
      expect(cuerpo).toContain('15 registros lo usan');
      expect(cuerpo).toContain('1 registro lo usa');
      expect(boton(host, 'Pasar a GCP')).toBeDefined();
      expect(cuerpo).not.toContain('Traslado a GCP');
      expect(cuerpo).not.toMatch(LLAVE_CRUDA);
    });

    it('confirma con el aviso del sistema anterior antes de iniciar', async () => {
      const { fixture, host } = await montar(['platform:platform:manage'], null);
      const dialogo = vi.spyOn(TestBed.inject(DialogService), 'confirm').mockResolvedValue(true);
      boton(host, 'Pasar a GCP')!.click();
      await asentar(fixture);
      expect(dialogo.mock.calls[0][0].warnings?.[0]).toContain('sistema anterior');
      const post = http.expectOne(TRASLADO);
      expect(post.request.method).toBe('POST');
      post.flush(traslado({ state: 'planning', files: 0, references: 0 }));
      await asentar(fixture);
      expect(texto(host)).toContain('Armando el plan');
      expect(boton(host, 'Pasar a GCP')).toBeUndefined();
      expect(boton(host, 'Cancelar')).toBeDefined();
    });

    it('si se arrepiente en el diálogo no llama al core', async () => {
      const { fixture, host } = await montar(['platform:platform:manage'], null);
      vi.spyOn(TestBed.inject(DialogService), 'confirm').mockResolvedValue(false);
      boton(host, 'Pasar a GCP')!.click();
      await asentar(fixture);
      http.expectNone(TRASLADO);
    });

    it('en curso muestra la barra, las cifras y los fallidos, y se actualiza sola hasta terminar', async () => {
      vi.useFakeTimers();
      const { fixture, host } = await montar(['platform:platform'], traslado());
      const barra = host.querySelector('[role="progressbar"]')!;
      expect(barra.getAttribute('aria-valuenow')).toBe('4');
      expect(barra.getAttribute('aria-valuemax')).toBe('12');
      const cuerpo = texto(host);
      expect(cuerpo).toContain('En curso');
      expect(cuerpo).toContain('Pasados a GCP');
      expect(cuerpo).toContain('contrato viejo.pdf');
      expect(cuerpo).toContain('Ya no existe en AWS');
      expect(cuerpo).toContain('cada 5 segundos');
      expect(boton(host, 'Cancelar')).toBeUndefined();
      expect(cuerpo).not.toMatch(LLAVE_CRUDA);

      vi.advanceTimersByTime(LEGACY_POLL_MS);
      http
        .expectOne(TRASLADO)
        .flush(
          traslado({
            state: 'finished',
            finishedAt: '2026-12-01T16:00:00.000Z',
            progress: { pending: 0, copied: 11, reverted: 0, failed: 1, repointed: 17, unchanged: 1 },
          }),
        );
      await asentar(fixture);
      http.expectOne(INVENTARIO).flush(inventario({ files: 1, references: 2, byKind: [{ kind: 'documents', files: 1, references: 2 }] }));
      await asentar(fixture);
      expect(texto(host)).toContain('Terminado');
      expect(texto(host)).not.toContain('cada 5 segundos');
      vi.advanceTimersByTime(LEGACY_POLL_MS * 3);
    });

    it('terminado con fallos deja reintentar los que fallaron', async () => {
      const terminado = traslado({ state: 'finished', progress: { ...traslado().progress, pending: 0 } });
      const { fixture, host } = await montar(['platform:platform:manage'], terminado);
      expect(boton(host, 'Pasar a GCP')).toBeDefined();
      boton(host, 'Reintentar los que fallaron')!.click();
      const post = http.expectOne(`${TRASLADO}/retry`);
      expect(post.request.method).toBe('POST');
      post.flush(traslado());
      await asentar(fixture);
      expect(texto(host)).toContain('En curso');
      expect(boton(host, 'Reintentar los que fallaron')).toBeUndefined();
    });

    it('deshacer pide confirmación y deja ver el trabajo en modo deshacer', async () => {
      const listo = traslado({
        state: 'finished',
        failures: [],
        progress: { ...traslado().progress, pending: 0, failed: 0 },
      });
      const { fixture, host } = await montar(['platform:platform:manage'], listo);
      const dialogo = vi.spyOn(TestBed.inject(DialogService), 'confirm').mockResolvedValue(true);
      boton(host, 'Deshacer')!.click();
      await asentar(fixture);
      expect(dialogo.mock.calls[0][0].title).toBe('olf.confirm.revertTitle');
      http
        .expectOne(`${TRASLADO}/revert`)
        .flush(traslado({ mode: 'revert', state: 'planning', files: 0, references: 0, failures: [] }));
      await asentar(fixture);
      expect(texto(host)).toContain('Deshacer el traslado');
      expect(boton(host, 'Deshacer')).toBeUndefined();
    });

    it('un cancelado con pendientes se reanuda y un error conocido se explica', async () => {
      const cancelado = traslado({ state: 'cancelled', cancelledAt: '2026-12-01T15:30:00.000Z' });
      const { fixture, host } = await montar(['platform:platform:manage'], cancelado);
      expect(texto(host)).toContain('cancelado el');
      const error = vi.spyOn(TestBed.inject(NotificationService), 'error');
      boton(host, 'Reanudar')!.click();
      http
        .expectOne(`${TRASLADO}/retry`)
        .flush({ code: 'TRASLADO_EN_CURSO' }, { status: 409, statusText: 'Conflict' });
      await asentar(fixture);
      http.expectOne(TRASLADO).flush(traslado());
      await asentar(fixture);
      expect(error).toHaveBeenCalledWith('Esta organización ya tiene un traslado en curso.');
      expect(texto(host)).toContain('En curso');
    });

    it('si nada llegó a GCP no ofrece deshacer', async () => {
      const fallido = traslado({
        state: 'finished',
        revertible: false,
        progress: { pending: 0, copied: 0, reverted: 0, failed: 12, repointed: 0, unchanged: 0 },
      });
      const { host } = await montar(['platform:platform:manage'], fallido);
      expect(boton(host, 'Deshacer')).toBeUndefined();
      expect(boton(host, 'Reintentar los que fallaron')).toBeDefined();
    });

    it('solo lectura no ve ningún botón de acción', async () => {
      const terminado = traslado({ state: 'finished', progress: { ...traslado().progress, pending: 0 } });
      const { host } = await montar(['platform:platform'], terminado);
      for (const label of ['Pasar a GCP', 'Reintentar los que fallaron', 'Deshacer', 'Cancelar', 'Reanudar']) {
        expect(boton(host, label)).toBeUndefined();
      }
    });

    it('sin archivos en AWS lo dice y no ofrece pasar nada', async () => {
      const { host } = await montar(
        ['platform:platform:manage'],
        null,
        inventario({ files: 0, references: 0, byKind: [] }),
      );
      expect(texto(host)).toContain('No quedan archivos en AWS');
      expect(boton(host, 'Pasar a GCP')).toBeUndefined();
    });
  });

  describe('lista de organizaciones pendientes', () => {
    const LISTA: LegacyFileOrganizations = {
      organizations: [
        { organizationId: 'a1', businessName: 'Colegio Andino', records: 40 },
        { organizationId: 'b2', businessName: 'Inmobiliaria Pérez', records: 12 },
        { organizationId: 'c3', businessName: null, records: 3 },
      ],
      records: 55,
    };

    const montar = async () => {
      conPermisos(['platform:platform']);
      const fixture = TestBed.createComponent(LegacyFileOrganizationsComponent);
      fixture.detectChanges();
      http.expectOne('/platform/legacy-files/organizations').flush(LISTA);
      await asentar(fixture);
      return { fixture, host: fixture.nativeElement as HTMLElement };
    };

    it('lista de más a menos, con totales, nombre faltante y búsqueda sin tildes', async () => {
      const { fixture, host } = await montar();
      const cuerpo = texto(host);
      expect(cuerpo).toContain('Archivos en AWS');
      expect(cuerpo).toContain('55');
      expect(cuerpo).toContain('Organización sin nombre');
      expect(cuerpo).not.toMatch(LLAVE_CRUDA);
      const buscar = host.querySelector<HTMLInputElement>('input[type="search"]')!;
      buscar.value = 'perez';
      buscar.dispatchEvent(new Event('input'));
      await asentar(fixture);
      const filas = [...host.querySelectorAll('.lfo__row')];
      expect(filas).toHaveLength(1);
      expect([...filas[0].querySelectorAll('.dba-td')].map((celda) => texto(celda.firstElementChild ?? celda))).toEqual([
        'Inmobiliaria Pérez',
        '12',
      ]);
    });

    it('al abrir una fila lleva a la pestaña Archivos en AWS de la organización', async () => {
      const { host } = await montar();
      const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      host.querySelector<HTMLElement>('.lfo__row')!.click();
      expect(navegar).toHaveBeenCalledWith(['/clientes/organizaciones', 'a1'], {
        queryParams: { tab: 'legacyFiles' },
      });
    });
  });

  it('nombres de archivo legibles y tipos con rótulo propio', () => {
    expect(fileNameOfUrl(`${S3}/a/b/sello%20rojo.png?x=1`)).toBe('sello rojo.png');
    expect(fileNameOfUrl(`${S3}/a/%E0%A4%A.pdf`)).toBe('%E0%A4%A.pdf');
    expect(kindLabelKey('template-logos')).toBe('olf.kind.templateLogos');
    expect(kindLabelKey('raro')).toBe('olf.kind.other');
  });
});
