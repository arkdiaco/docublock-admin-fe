import en from '../../../../../public/i18n/en.json';
import es from '../../../../../public/i18n/es.json';
import { platformSigner } from '../documents-test-kit';
import type { PlatformDocumentDetail, SignerCandidate } from './documents.models';
import {
  canReturn,
  closingViewsOf,
  returnBlockOf,
  returnReportOf,
  returnSummaryOf,
  returnWarningsOf,
} from './document-return';

const doc = (over: Partial<PlatformDocumentDetail> = {}): PlatformDocumentDetail =>
  ({
    id: 'd1',
    name: 'Contrato',
    kind: 'WEB',
    status: { progress: 3, state: 0, label: 'firmado' },
    anchored: false,
    turn: { order: 2, onHold: false, pending: 0 },
    signedReturn: { allowed: true },
    previousClosings: [],
    signers: [
      platformSigner({ identityId: 'i1', signerId: 's1', checked: true }),
      platformSigner({ identityId: 'i2', signerId: 's2', checked: true, order: 2 }),
    ],
    ...over,
  }) as PlatformDocumentDetail;

const candidate = (over: Partial<SignerCandidate> = {}): SignerCandidate => ({
  id: 's9',
  name: 'Pedro Gil',
  email: 'pedro@x.co',
  minor: false,
  autoSign: false,
  ...over,
});

const NOW = new Date('2026-12-15T12:00:00Z');
const stamp = (iso: string) => iso.slice(0, 10);
const keys = (list: { key: string }[]) => list.map((item) => item.key);
const warnings = (
  over: Partial<PlatformDocumentDetail> = {},
  person: SignerCandidate | null = candidate(),
  notify = true,
) => keys(returnWarningsOf(doc(over), person, notify, NOW, stamp));

describe('Devolver a en proceso: cuándo', () => {
  it('lo decide el core: se ofrece si lo permite, con su razón si no, y nunca si no está firmado', () => {
    expect(canReturn(doc())).toBe(true);
    expect(returnBlockOf(doc())).toBeNull();
    const blocked = doc({ signedReturn: { allowed: false, block: 'SIN_PDF_BASE' } });
    expect(canReturn(blocked)).toBe(false);
    expect(returnBlockOf(blocked)).toBe('SIN_PDF_BASE');
    const open = doc({ signedReturn: undefined });
    expect(canReturn(open)).toBe(false);
    expect(returnBlockOf(open)).toBeNull();
  });
});

describe('Devolver a en proceso: lo que va a pasar', () => {
  it('dice cuántas firmas se conservan, el turno del nuevo, el historial y el cierre', () => {
    expect(returnSummaryOf(doc())).toEqual([
      { key: 'docs.return.sum.kept', params: { signed: 2 } },
      { key: 'docs.return.sum.turn', params: { order: 3 } },
      { key: 'docs.return.sum.history' },
      { key: 'docs.return.sum.close' },
    ]);
  });

  it('con una sola firma lo dice en singular, y con certificado también lo nombra', () => {
    const one = doc({
      signers: [platformSigner({ checked: true })],
      certificate: { sha256: 'c', issuedAt: '2026-12-01T10:00:00Z' },
    });
    expect(keys(returnSummaryOf(one))).toEqual([
      'docs.return.sum.keptOne',
      'docs.return.sum.turn',
      'docs.return.sum.historyCert',
      'docs.return.sum.close',
    ]);
  });
});

describe('Devolver a en proceso: avisos', () => {
  it('siempre avisa que las copias ya enviadas dejan de ser la versión final', () => {
    expect(warnings()).toEqual(['docs.return.warn.copies']);
    expect(warnings({}, null)).toEqual(['docs.return.warn.copies']);
  });

  it('avisa el registro en blockchain, el radicado, el archivado, la integración y el plazo vencido', () => {
    const loaded = doc({
      anchored: true,
      filing: { requested: true, number: 'R-7' },
      status: { progress: 3, state: 1, label: 'archivado' },
      kind: 'API',
      signing: { deadline: '2026-12-01T00:00:00Z' },
    });
    expect(returnWarningsOf(loaded, null, true, NOW, stamp)).toEqual([
      { key: 'docs.return.warn.copies' },
      { key: 'docs.return.warn.chain' },
      { key: 'docs.return.warn.filing', params: { number: 'R-7' } },
      { key: 'docs.return.warn.archived' },
      { key: 'docs.return.warn.integration' },
      { key: 'docs.return.warn.deadline', params: { date: '2026-12-01' } },
    ]);
  });

  it('un plazo que todavía corre no se avisa', () => {
    expect(warnings({ signing: { deadline: '2027-01-01T00:00:00Z' } })).toEqual([
      'docs.return.warn.copies',
    ]);
  });

  it('de la persona avisa la minoría de edad, la firma automática y la falta de correo', () => {
    const person = candidate({ minor: true, autoSign: true, email: undefined });
    expect(warnings({}, person)).toEqual([
      'docs.return.warn.copies',
      'docs.addSigner.warn.minor',
      'docs.turnNotice.warn.autoSign',
      'docs.addSigner.warn.noEmail',
    ]);
    expect(warnings({}, person, false)).toEqual([
      'docs.return.warn.copies',
      'docs.addSigner.warn.minor',
      'docs.addSigner.warn.quiet',
    ]);
  });
});

describe('Devolver a en proceso: resultado e historial', () => {
  it('dice quién quedó y en qué turno, y si se quitó el plazo vencido', () => {
    const outcome = { identityId: 'i9', order: 3, withdrawnVersions: [2], wasAnchored: true };
    expect(returnReportOf('Pedro Gil', outcome)).toEqual([
      { key: 'docs.return.done', params: { name: 'Pedro Gil', order: 3 } },
    ]);
    expect(
      returnReportOf('Pedro Gil', { ...outcome, removedDeadline: '2026-12-01T00:00:00Z' }),
    ).toEqual([
      { key: 'docs.return.done', params: { name: 'Pedro Gil', order: 3 } },
      { key: 'docs.return.deadlineRemoved' },
    ]);
  });

  it('los cierres anteriores van del más nuevo al más viejo y solo enlazan direcciones web', () => {
    const base = { returnedAt: '2026-12-01T10:00:00Z', reason: 'Faltaba uno' };
    const views = closingViewsOf([
      {
        ...base,
        index: 0,
        version: 2,
        checksum: 'a'.repeat(64),
        blockchainUrl: 'https://cadena/0x1',
        certificate: { sha256: 'c', issuedAt: base.returnedAt },
        filing: { requested: true, number: 'R-7' },
      },
      { ...base, index: 1, version: 3, blockchainUrl: 'javascript:alert(1)' },
    ]);
    expect(views.map((v) => [v.index, v.version, v.hash, v.chainUrl, v.hasCertificate])).toEqual([
      [1, 3, null, null, false],
      [0, 2, 'aaaaaaaa…aaaaaaaa', 'https://cadena/0x1', true],
    ]);
    expect(views[1].filing).toBe('R-7');
    expect(closingViewsOf(undefined)).toEqual([]);
  });

  it('cada frase existe en los dos idiomas y recibe lo que su texto pide', () => {
    const leaf = (catalog: unknown, key: string): unknown =>
      key
        .split('.')
        .reduce<unknown>((n, part) => (n as Record<string, unknown> | undefined)?.[part], catalog);
    const outcome = {
      identityId: 'i',
      order: 3,
      withdrawnVersions: [2],
      wasAnchored: false,
      removedDeadline: 'x',
    };
    const loaded = doc({
      anchored: true,
      filing: { requested: true, number: 'R-7' },
      status: { progress: 3, state: 1, label: '' },
      kind: 'API',
      signing: { deadline: '2026-12-01T00:00:00Z' },
    });
    const phrases = [
      ...returnSummaryOf(doc()),
      ...returnSummaryOf(
        doc({
          signers: [platformSigner({ checked: true })],
          certificate: { sha256: 'c', issuedAt: 'x' },
        }),
      ),
      ...returnWarningsOf(loaded, candidate({ minor: true }), false, NOW, stamp),
      ...returnReportOf('Pedro', outcome),
    ];
    for (const { key, params } of phrases)
      for (const catalog of [es, en]) {
        const text = leaf(catalog, key);
        expect(typeof text, key).toBe('string');
        for (const [, name] of (text as string).matchAll(/{{\s*(\w+)\s*}}/g))
          expect(Object.keys(params ?? {}), `${key} → ${name}`).toContain(name);
      }
  });
});
