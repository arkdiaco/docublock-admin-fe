import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  provideTranslateService,
  TranslateLoader,
  TranslateService,
  type TranslationObject,
} from '@ngx-translate/core';
import { of, type Observable } from 'rxjs';
import es from '../../../../../public/i18n/es.json';
import type { PlatformDocumentDetail, SignerCandidate } from '../data/documents.models';
import { platformSigner } from '../documents-test-kit';
import { SignerCandidatePickerComponent } from './signer-candidate-picker.component';

class CatalogoEspanol implements TranslateLoader {
  getTranslation(): Observable<TranslationObject> {
    return of(es as unknown as TranslationObject);
  }
}

const persona = (over: Partial<SignerCandidate> = {}): SignerCandidate => ({
  id: 's9',
  name: 'Pedro Gil',
  identification: '2000',
  email: 'pedro@x.co',
  minor: false,
  autoSign: false,
  ...over,
});

describe('Buscador de a quién agregar', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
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
    vi.unstubAllGlobals();
    http.verify();
  });

  const abrir = async () => {
    const fixture = TestBed.createComponent(SignerCandidatePickerComponent);
    fixture.componentRef.setInput('document', {
      organization: { id: 'o1' },
      signers: [platformSigner({ signerId: 's2' })],
    } as unknown as PlatformDocumentDetail);
    const elegidos: (SignerCandidate | null)[] = [];
    fixture.componentInstance.picked.subscribe((value) => elegidos.push(value));
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.p-select')!.click();
    const filtro = () => document.querySelector<HTMLInputElement>('.p-select-filter')!;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(filtro()).not.toBeNull();
    });
    const escribir = (value: string) => {
      filtro().value = value;
      filtro().dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
    };
    const responder = async (found: SignerCandidate[] | null) => {
      await vi.waitFor(() => {
        const req = http.expectOne((r) => r.url === '/platform/documents/signer-candidates');
        if (found) req.flush(found);
        else req.flush({}, { status: 500, statusText: 'Error' });
      });
    };
    const lista = () => document.querySelector('.p-select-overlay')?.textContent ?? '';
    const ver = (text: string) =>
      vi.waitFor(() => {
        fixture.detectChanges();
        expect(lista()).toContain(text);
      });
    return { fixture, elegidos, escribir, responder, ver };
  };

  it('muestra a quien encontró el core aunque el texto no esté en el nombre, marca a quien ya está y entrega al elegido', async () => {
    const { fixture, elegidos, escribir, responder, ver } = await abrir();
    await ver('Escribe al menos 2 letras para buscar.');
    escribir('p');
    await ver('Escribe al menos 2 letras para buscar.');
    escribir('300123');
    await ver('Buscando…');
    await responder([persona(), persona({ id: 's2', name: 'Luis Mora' })]);
    await ver('Pedro Gil · 2000 · pedro@x.co');
    await ver('Ya está en el documento');
    const opciones = [...document.querySelectorAll<HTMLElement>('.p-select-option')];
    expect(opciones.map((o) => o.classList.contains('p-disabled'))).toEqual([false, true]);
    opciones[0].click();
    fixture.detectChanges();
    expect(elegidos).toEqual([persona()]);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('.p-select-label')?.textContent,
      ).toContain('Pedro Gil');
    });
    fixture.destroy();
  });

  it('distingue no encontrar a nadie de no poder buscar', async () => {
    const { fixture, escribir, responder, ver } = await abrir();
    escribir('zz');
    await responder([]);
    await ver('No hay firmantes registrados con esa búsqueda.');
    escribir('zzz');
    await responder(null);
    await ver('No se pudo buscar. Inténtalo de nuevo.');
    fixture.destroy();
  });
});
