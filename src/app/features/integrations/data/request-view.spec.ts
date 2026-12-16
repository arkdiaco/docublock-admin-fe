import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import { fileProblemOf, kindLabelOf, outcomePills, outcomeStateOf, prettyText, sizeOf } from './request-view';
import type { RequestFile } from './requests.models';

const ARCHIVO: RequestFile = {
  path: 'baseFile',
  detected: 'pdf',
  bytes: 1000,
  sha256: 'a'.repeat(64),
  validBase64: true,
  dataPrefix: false,
  complete: true,
};

registerLocaleData(localeEs);

describe('Vista de las peticiones', () => {
  it('cada resultado tiene su estado', () => {
    expect((['created', 'partial', 'rejected', 'failed', 'aborted'] as const).map(outcomeStateOf)).toEqual([
      'active',
      'warning',
      'warning',
      'suspended',
      'closed',
    ]);
  });

  it('las píldoras empiezan por todas', () => {
    expect(outcomePills().map((pill) => pill.key)).toEqual(['', 'created', 'partial', 'rejected', 'failed', 'aborted']);
  });

  it('un Word viejo y uno nuevo se llaman igual', () => {
    expect(kindLabelOf('docx')).toBe('ireq.kind.word');
    expect(kindLabelOf('doc')).toBe('ireq.kind.word');
    expect(kindLabelOf('pdf')).toBe('ireq.kind.pdf');
  });

  it('dice qué le pasa al archivo, y nada si está bien', () => {
    expect(fileProblemOf(ARCHIVO)).toBeNull();
    expect(fileProblemOf({ ...ARCHIVO, detected: 'empty', validBase64: false })).toBe('ireq.problem.empty');
    expect(fileProblemOf({ ...ARCHIVO, detected: 'unknown', validBase64: false })).toBe('ireq.problem.encoding');
    expect(fileProblemOf({ ...ARCHIVO, complete: false })).toBe('ireq.problem.incomplete');
    expect(fileProblemOf({ ...ARCHIVO, detected: 'unknown' })).toBe('ireq.problem.unknown');
    expect(fileProblemOf({ ...ARCHIVO, detected: 'docx', complete: undefined })).toBeNull();
  });

  it('ordena el JSON y deja igual lo que no lo es', () => {
    expect(prettyText('{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(prettyText('{"a": }')).toBe('{"a": }');
    expect(prettyText('')).toBe('');
  });

  it('el tamaño se lee en la unidad que le queda', () => {
    expect(sizeOf(900, 'es')).toBe('900 B');
    expect(sizeOf(1_500, 'es')).toBe('1,5 KB');
    expect(sizeOf(80_000_000, 'es')).toBe('80 MB');
  });
});
