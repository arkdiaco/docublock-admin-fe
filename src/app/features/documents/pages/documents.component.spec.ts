import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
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
import type { PlatformDocumentSummary } from '../data/documents.models';
import { DocumentsComponent } from './documents.component';

class CatalogoEspanol implements TranslateLoader {
  getTranslation(): Observable<TranslationObject> {
    return of(es as unknown as TranslationObject);
  }
}

const doc = (id: string, over: Partial<PlatformDocumentSummary> = {}): PlatformDocumentSummary => ({
  id,
  name: `Contrato ${id}`,
  code: `CT-${id}`,
  kind: 'WEB',
  organization: { id: 'o1', businessName: 'Notaría 14' },
  status: { progress: 3, state: 0, label: '' },
  signedCount: 1,
  signerCount: 1,
  anchored: false,
  ...over,
});

const emptyBucket = { total: 0, documents: [] };

describe('Operación › Documentos › lista', () => {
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
      platformPermissions: ['platform:operations'],
    });
  });

  afterEach(() => http.verify());

  it('la fila dice el radicado, o que se asigna al cerrar, y el buscador lo anuncia', async () => {
    const fixture = TestBed.createComponent(DocumentsComponent);
    fixture.detectChanges();
    http
      .expectOne('/platform/documents/issues')
      .flush({ unregisteredBlockchain: emptyBucket, stuckCompleted: emptyBucket });
    http
      .expectOne((r) => r.url === '/platform/documents')
      .flush({
        total: 3,
        items: [
          doc('a', { filing: { requested: true, number: 'NT-2026-000123' } }),
          doc('b', { filing: { requested: true } }),
          doc('c'),
        ],
      });
    http
      .expectOne((r) => r.url === '/platform/documents/stuck-signatures')
      .flush({ total: 0, page: 1, limit: 1, items: [] });
    const host = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelectorAll('.doc-row')).toHaveLength(3);
    });
    const rows = [...host.querySelectorAll<HTMLElement>('.doc-row')].map(
      (row) => row.querySelector('.dba-td')?.textContent ?? '',
    );
    expect(rows[0]).toContain('Radicado NT-2026-000123');
    expect(rows[1]).toContain('Radicado: se asigna al cerrar');
    expect(rows[2]).not.toContain('Radicado');
    expect(host.querySelector('input[type="search"]')?.getAttribute('placeholder')).toBe(
      'Busca por nombre, código o radicado',
    );
    expect(host.textContent).not.toMatch(/\b(docs|nav|common)\.[a-zA-Z]/);
  });

  it('la pestaña de firmas sin aplicar lista cada firmante y ofrece aplicar solo las que siguen en firma', async () => {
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
      platformPermissions: ['platform:operations', 'platform:operations:manage'],
    });
    const fixture = TestBed.createComponent(DocumentsComponent);
    fixture.detectChanges();
    http
      .expectOne('/platform/documents/issues')
      .flush({ unregisteredBlockchain: emptyBucket, stuckCompleted: emptyBucket });
    http.expectOne((r) => r.url === '/platform/documents').flush({ total: 0, items: [] });
    http
      .expectOne((r) => r.url === '/platform/documents/stuck-signatures')
      .flush({ total: 2, page: 1, limit: 1, items: [] });
    const host = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.textContent).toContain('Firmas sin aplicar');
    });
    const tab = [...host.querySelectorAll<HTMLElement>('button, a, [role="tab"]')].find((el) =>
      el.textContent?.includes('Firmas sin aplicar'),
    );
    tab?.click();
    fixture.detectChanges();
    http.expectOne('/platform/documents/issues').flush({
      unregisteredBlockchain: emptyBucket,
      stuckCompleted: emptyBucket,
    });
    http
      .expectOne(
        (r) => r.url === '/platform/documents/stuck-signatures' && r.params.get('limit') === '1',
      )
      .flush({ total: 2, page: 1, limit: 1, items: [] });
    http
      .expectOne(
        (r) => r.url === '/platform/documents/stuck-signatures' && r.params.get('limit') === '20',
      )
      .flush({
        total: 2,
        page: 1,
        limit: 20,
        items: [
          {
            documentId: 'd1',
            documentName: 'Contrato de arrendamiento',
            documentCode: 'CA-1',
            organizationId: 'o1',
            organizationName: 'Inmobiliaria Sur',
            identityId: 'i1',
            signerName: 'Hugo Blandón',
            identification: '71317054',
            order: 2,
            approvedAt: '2026-11-27T14:15:44.967Z',
            canApply: true,
          },
          {
            documentId: 'd2',
            documentName: 'Promesa',
            organizationId: 'o1',
            organizationName: 'Inmobiliaria Sur',
            identityId: 'i2',
            signerName: 'Ana Ruiz',
            identification: '1',
            order: 1,
            stuck: {
              code: 'ALMACENAMIENTO_NO_DISPONIBLE',
              reason: 'No se pudo leer el archivo almacenado',
              firstAt: '2026-12-01T10:00:00Z',
              at: '2026-12-01T10:00:00Z',
              attempts: 2,
            },
            canApply: false,
          },
        ],
      });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.textContent).toContain('Hugo Blandón');
    });
    const text = host.textContent ?? '';
    expect(text).toContain('Sin motivo registrado (anterior al aviso automático)');
    expect(text).toContain('No se pudo leer el archivo almacenado');
    expect(text).toContain('2 intento(s) · ALMACENAMIENTO_NO_DISPONIBLE');
    expect(text).toContain('Lista para aplicar');
    expect(text).toContain('Documento fuera de firma');
    expect(text).toContain('Aplicar las de esta página (1)');
    const applyButtons = [...host.querySelectorAll<HTMLButtonElement>('button')].filter(
      (b) => b.textContent?.trim() === 'Aplicar firma',
    );
    expect(applyButtons).toHaveLength(1);
    expect(text).not.toMatch(/\b(docs|nav|common)\.[a-zA-Z]/);
  });
});
