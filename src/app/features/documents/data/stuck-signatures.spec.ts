import {
  applicableRefsOf,
  applyManyMessageOf,
  applyMessageOf,
  type StuckSignatureRow,
} from './stuck-signatures';

const fila = (over: Partial<StuckSignatureRow> = {}): StuckSignatureRow => ({
  documentId: 'd1',
  documentName: 'Contrato',
  organizationId: 'o1',
  organizationName: 'Org',
  identityId: 'i1',
  signerName: 'Hugo',
  identification: '1',
  order: 1,
  canApply: true,
  ...over,
});

describe('Firmas sin aplicar', () => {
  it('solo manda a aplicar las que siguen en firma', () => {
    expect(applicableRefsOf([fila(), fila({ identityId: 'i2', canApply: false })])).toEqual([
      { documentId: 'd1', identityId: 'i1' },
    ]);
  });

  it('el aviso dice si se aplicó, si cerró el documento o por qué sigue sin aplicarse', () => {
    const base = { documentId: 'd1', identityId: 'i1' };
    expect(
      applyMessageOf({ ...base, applied: true, allSigned: false, currentOrder: 2 }, 'Hugo'),
    ).toEqual({
      tone: 'success',
      key: 'docs.stuck.applied',
      params: { name: 'Hugo' },
    });
    expect(
      applyMessageOf({ ...base, applied: true, allSigned: true, currentOrder: 2 }, 'Hugo').key,
    ).toBe('docs.stuck.appliedClosed');
    expect(
      applyMessageOf(
        {
          ...base,
          applied: false,
          stuck: { code: 'X', reason: 'Almacenamiento caído', attempts: 2, at: '2026-12-02' },
        },
        'Hugo',
      ),
    ).toEqual({
      tone: 'error',
      key: 'docs.stuck.stillStuck',
      params: { name: 'Hugo', reason: 'Almacenamiento caído' },
    });
  });

  it('el aviso del lote cuenta las aplicadas y las que fallaron', () => {
    expect(applyManyMessageOf({ applied: 3, failed: 0, results: [] }).tone).toBe('success');
    expect(applyManyMessageOf({ applied: 2, failed: 1, results: [] })).toEqual({
      tone: 'error',
      key: 'docs.stuck.someFailed',
      params: { applied: 2, failed: 1 },
    });
  });
});
