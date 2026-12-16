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
import es from '../../../../public/i18n/es.json';
import { OrgPickerComponent, SEARCH_PAUSE_MS } from './org-picker.component';

class CatalogoEspanol implements TranslateLoader {
  getTranslation(): Observable<TranslationObject> {
    return of(es as unknown as TranslationObject);
  }
}

const pausa = () => new Promise((resolve) => setTimeout(resolve, SEARCH_PAUSE_MS + 30));

describe('OrgPickerComponent', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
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

  afterEach(() => http.verify());

  interface Picker {
    options: () => { id: string; label: string }[];
    warm: () => void;
    search: (e: { filter: string }) => void;
    pick: (id: string) => void;
  }

  it('con alcance comercial consulta la ruta de comercial y emite la organización completa', async () => {
    const fixture = TestBed.createComponent(OrgPickerComponent);
    fixture.componentRef.setInput('scope', 'commercial');
    fixture.componentRef.setInput('anyKey', 'orgPicker.choose');
    fixture.detectChanges();
    const picker = fixture.componentInstance as unknown as Picker;
    const elegidas: unknown[] = [];
    fixture.componentInstance.selection.subscribe((org) => elegidas.push(org));
    expect(picker.options()[0]?.label).toBe('Elige una organización');
    picker.warm();
    http
      .expectOne((r) => r.url === '/platform/commercial/organizations')
      .flush({
        items: [{ id: 'o1', businessName: 'Puerto', tributaryNumber: '900', isReseller: true }],
      });
    await fixture.whenStable();
    picker.pick('o1');
    expect(elegidas[0]).toMatchObject({ id: 'o1', isReseller: true });
  });

  it('sin valor no pide nada hasta abrirse y ofrece «Todas» primero', async () => {
    const fixture = TestBed.createComponent(OrgPickerComponent);
    fixture.detectChanges();
    const picker = fixture.componentInstance as unknown as Picker;
    expect(picker.options()).toMatchObject([{ id: '', label: 'Todas las organizaciones' }]);
    expect(picker.options()).toHaveLength(1);
    picker.warm();
    const req = http.expectOne((r) => r.url === '/platform/organizations');
    expect(req.request.params.get('limit')).toBe('20');
    expect(req.request.params.has('page')).toBe(false);
    req.flush({
      items: [{ id: 'o1', businessName: 'Puerto', tributaryNumber: '900', state: 'active' }],
    });
    await fixture.whenStable();
    expect(picker.options()[1]).toMatchObject({ id: 'o1', label: 'Puerto · 900' });
    picker.warm();
    http.expectNone((r) => r.url === '/platform/organizations');
  });

  it('con un valor de la URL resuelve su nombre y lo deja primero', async () => {
    const fixture = TestBed.createComponent(OrgPickerComponent);
    fixture.componentRef.setInput('value', 'o9');
    fixture.detectChanges();
    http
      .expectOne('/platform/organizations/o9')
      .flush({ id: 'o9', businessName: 'Notaría 14', tributaryNumber: '800' });
    await fixture.whenStable();
    expect((fixture.componentInstance as unknown as Picker).options()[1]).toMatchObject({
      id: 'o9',
      label: 'Notaría 14 · 800',
    });
  });

  it('buscar manda el término y elegir «Todas» emite null', async () => {
    const fixture = TestBed.createComponent(OrgPickerComponent);
    fixture.detectChanges();
    const picker = fixture.componentInstance as unknown as Picker;
    const emitted: (string | null)[] = [];
    fixture.componentInstance.picked.subscribe((id) => emitted.push(id));
    picker.search({ filter: ' notar ' });
    await pausa();
    expect(
      http.expectOne((r) => r.url === '/platform/organizations').request.params.get('search'),
    ).toBe('notar');
    picker.pick('');
    expect(emitted).toEqual([null]);
  });

  describe('abierto en pantalla', () => {
    const RUTA = '/platform/organizations';

    beforeEach(() => {
      vi.stubGlobal('matchMedia', () => ({
        matches: false,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }));
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      document.querySelectorAll('.p-select-overlay, dba-org-picker').forEach((n) => n.remove());
    });

    const empresa = (id: string, businessName: string, tributaryNumber = '900') => ({
      id,
      businessName,
      tributaryNumber,
    });
    const pedido = () => http.expectOne((r) => r.url === RUTA);
    const panel = () => document.querySelector<HTMLElement>('.p-select-overlay')!;
    const textos = () =>
      [...panel().querySelectorAll<HTMLElement>('li.p-select-option')].map((li) =>
        li.textContent!.trim(),
      );
    const boton = (texto: string) =>
      [...panel().querySelectorAll('button')].find((b) => b.textContent?.includes(texto));

    const abrir = async () => {
      const fixture = TestBed.createComponent(OrgPickerComponent);
      document.body.append(fixture.nativeElement as HTMLElement);
      fixture.detectChanges();
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.p-select')!.click();
      const asentar = async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
      };
      const primera = await vi.waitFor(() => {
        fixture.detectChanges();
        return pedido();
      });
      const escribir = (texto: string) => {
        const caja = panel().querySelector<HTMLInputElement>('.p-select-filter')!;
        caja.value = texto;
        caja.dispatchEvent(new Event('input', { bubbles: true }));
        fixture.detectChanges();
      };
      return { fixture, asentar, escribir, primera };
    };

    it('mientras busca lo dice, en vez de «Sin coincidencias»', async () => {
      const { escribir, asentar, primera, fixture } = await abrir();
      primera.flush({ total: 1, items: [empresa('o1', 'Puerto')] });
      await asentar();
      escribir('coni');
      expect(panel().textContent).toContain('Buscando organizaciones');
      expect(panel().textContent).not.toContain('Sin coincidencias');
      await pausa();
      pedido().flush({ total: 0, items: [] });
      await asentar();
      expect(panel().textContent).toContain('Sin coincidencias');
      fixture.destroy();
    });

    it('si la búsqueda falla lo dice y deja reintentar', async () => {
      const { escribir, asentar, primera, fixture } = await abrir();
      primera.flush({ total: 0, items: [] });
      await asentar();
      escribir('coni');
      await pausa();
      pedido().flush('lento', { status: 503, statusText: 'x' });
      await asentar();
      expect(panel().textContent).not.toContain('Sin coincidencias');
      expect(panel().textContent!.split('No se pudo buscar')).toHaveLength(2);
      boton('Reintentar')!.click();
      const otra = pedido();
      expect(otra.request.params.get('search')).toBe('coni');
      otra.flush({ total: 1, items: [empresa('o2', 'Conifera')] });
      await asentar();
      expect(textos()).toEqual(['Conifera · 900']);
      fixture.destroy();
    });

    it('muestra todo lo que responde la plataforma, aunque coincida por el correo', async () => {
      const { escribir, asentar, primera, fixture } = await abrir();
      primera.flush({ total: 0, items: [] });
      await asentar();
      escribir('coni');
      await pausa();
      pedido().flush({
        total: 2,
        items: [empresa('o1', 'CÓNICA'), empresa('o2', 'Empresa con ese correo')],
      });
      await asentar();
      expect(textos()).toEqual(['CÓNICA · 900', 'Empresa con ese correo · 900']);
      fixture.destroy();
    });

    it('escribir seguido hace una sola búsqueda', async () => {
      const { escribir, asentar, primera, fixture } = await abrir();
      primera.flush({ total: 0, items: [] });
      await asentar();
      for (const texto of ['c', 'co', 'con', 'coni']) escribir(texto);
      await pausa();
      const unica = pedido();
      expect(unica.request.params.get('search')).toBe('coni');
      unica.flush({ total: 0, items: [] });
      fixture.destroy();
    });

    it('dice cuántas hay y «Cargar más» trae las siguientes sin repetir', async () => {
      const { asentar, primera, fixture } = await abrir();
      const primeras = Array.from({ length: 20 }, (_, i) => empresa(`o${i}`, `Empresa ${i}`));
      primera.flush({ total: 21, items: primeras });
      await asentar();
      expect(panel().textContent).toContain('20 de 21');
      boton('Cargar más')!.click();
      const segunda = pedido();
      expect(segunda.request.params.get('page')).toBe('2');
      segunda.flush({ total: 21, items: [empresa('o19', 'Empresa 19'), empresa('o20', 'Última')] });
      await asentar();
      expect(textos()).toHaveLength(22);
      expect(textos().at(-1)).toBe('Última · 900');
      expect(boton('Cargar más')).toBeUndefined();
      fixture.destroy();
    });
  });
});
