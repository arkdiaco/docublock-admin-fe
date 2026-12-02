import { TestBed, type ComponentFixture } from '@angular/core/testing';
import {
  provideTranslateService,
  TranslateLoader,
  TranslateService,
  type TranslationObject,
} from '@ngx-translate/core';
import { of, type Observable } from 'rxjs';
import es from '../../../../../public/i18n/es.json';
import type { DocumentVersion } from '../data/documents.models';
import { VersionFileFormComponent, type VersionFileRequest } from './version-file-form.component';

class CatalogoEspanol implements TranslateLoader {
  getTranslation(): Observable<TranslationObject> {
    return of(es as unknown as TranslationObject);
  }
}

const VERSION = { id: 'v2', index: 2, signatureProgress: '2' } as DocumentVersion;
const LLAVE_CRUDA = /\bdocs\.[a-zA-Z.]+/;

const montar = async (current: boolean): Promise<ComponentFixture<VersionFileFormComponent>> => {
  TestBed.configureTestingModule({
    imports: [VersionFileFormComponent],
    providers: [
      provideTranslateService({ loader: { provide: TranslateLoader, useClass: CatalogoEspanol } }),
    ],
  });
  TestBed.inject(TranslateService).use('es');
  const fixture = TestBed.createComponent(VersionFileFormComponent);
  fixture.componentRef.setInput('version', VERSION);
  fixture.componentRef.setInput('documentName', '1-904 PROMESA DE COMPRAVENTA');
  fixture.componentRef.setInput('current', current);
  fixture.componentRef.setInput('currentIndex', 2);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
};

const elegir = (fixture: ComponentFixture<VersionFileFormComponent>, file: File): void => {
  const input = fixture.nativeElement.querySelector('input[type="file"]') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new Event('change'));
  fixture.detectChanges();
};

const escribirMotivo = (
  fixture: ComponentFixture<VersionFileFormComponent>,
  texto: string,
): void => {
  const field = fixture.nativeElement.querySelector(
    'dba-field input, dba-field textarea',
  ) as HTMLInputElement;
  field.value = texto;
  field.dispatchEvent(new Event('input'));
  fixture.detectChanges();
};

const confirmar = (fixture: ComponentFixture<VersionFileFormComponent>): HTMLButtonElement =>
  [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) =>
    b.textContent?.includes('Reemplazar archivo'),
  ) as HTMLButtonElement;

describe('Reemplazar el archivo de una versión', () => {
  it('explica que las firmas se conservan y que el archivo anterior no se borra, sin llaves crudas', async () => {
    const fixture = await montar(true);
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Reemplazar el archivo de la versión 2');
    expect(text).toContain('nadie tiene que volver a firmar');
    expect(text).toContain('El archivo actual no se borra');
    expect(text).toContain('«Finalizar» usará el archivo nuevo');
    expect(text).not.toMatch(LLAVE_CRUDA);
  });

  it('una versión anterior avisa cuál sigue vigente', async () => {
    const fixture = await montar(false);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'el documento sigue usando el archivo de la versión 2',
    );
  });

  it('solo deja confirmar con un PDF y un motivo, y entrega ambos', async () => {
    const fixture = await montar(true);
    const sent: VersionFileRequest[] = [];
    fixture.componentInstance.submitted.subscribe((request) => sent.push(request));
    expect(confirmar(fixture).disabled).toBe(true);
    const pdf = new File(['%PDF-1.7'], 'original.pdf', { type: 'application/pdf' });
    elegir(fixture, pdf);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('original.pdf');
    expect(confirmar(fixture).disabled).toBe(true);
    escribirMotivo(fixture, '  El cliente mandó el original  ');
    expect(confirmar(fixture).disabled).toBe(false);
    confirmar(fixture).click();
    expect(sent).toEqual([{ file: pdf, reason: 'El cliente mandó el original' }]);
  });

  it('un archivo que no es PDF se avisa y no queda elegido', async () => {
    const fixture = await montar(true);
    elegir(fixture, new File(['png'], 'foto.png', { type: 'image/png' }));
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('El archivo foto.png no es un PDF.');
    expect(text).toContain('Ningún archivo elegido');
  });
});
