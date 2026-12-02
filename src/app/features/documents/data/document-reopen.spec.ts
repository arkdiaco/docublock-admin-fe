import es from '../../../../../public/i18n/es.json';
import en from '../../../../../public/i18n/en.json';
import { platformSigner } from '../documents-test-kit';
import { canReopen, reopenPreviewOf, reopenReportOf, reopenWarningsOf } from './document-reopen';
import type { PlatformDocumentDetail, PlatformSigner, ReopenOutcome } from './documents.models';
import { traceReadingOf } from './trace-reading';
import { TRACE_KEYS } from './trace-keys';

const NOW = new Date('2026-12-02T12:00:00.000Z');
const stamp = (iso: string) => `[${iso.slice(0, 10)}]`;

const firmante = (
  identityId: string,
  name: string,
  order: number,
  checked: boolean,
  over: Partial<PlatformSigner> = {},
): PlatformSigner => platformSigner({ identityId, name, order, checked, ...over });

const ana = firmante('i1', 'Ana Ruiz', 1, true);
const luis = firmante('i2', 'Luis Mora', 1, true);
const pedro = firmante('i3', 'Pedro Gil', 1, false, {
  email: 'pedro@x.co',
  notices: { remindersSent: 1, notifiedAt: '2026-11-30T10:00:00.000Z' },
});

const rechazado = (over: Partial<PlatformDocumentDetail> = {}): PlatformDocumentDetail => ({
  id: 'd1',
  name: 'Contrato de arriendo',
  code: 'VPC-200',
  kind: 'WEB',
  portal: 'docublock',
  organization: { id: 'o1', businessName: 'Notaría 14' },
  owner: { id: 'u1', names: 'Marta Vidal' },
  status: { progress: 0, state: 0, label: 'rechazado' },
  signedCount: 2,
  signerCount: 3,
  anchored: false,
  createdAt: '2026-11-20T10:00:00.000Z',
  enabledValidations: { identityValid: false, biometricValid: false, checkDataRegistry: false },
  signers: [ana, luis, pedro],
  versions: [
    { id: 'v1', index: 1, signatureProgress: '1', comments: [] },
    {
      id: 'v2',
      index: 2,
      signatureProgress: '0',
      comments: [
        { signerId: 'i3', comment: 'No era este contrato', date: '2026-12-01T09:30:00.000Z' },
      ],
    },
  ],
  turn: { order: 1, onHold: false, pending: 1 },
  fields: [],
  attachments: [],
  principalFolder: false,
  sourceTemplates: [],
  ...over,
});

describe('Rehabilitar un documento rechazado: cuándo se ofrece', () => {
  it('solo un rechazado activo o archivado', () => {
    expect(canReopen(rechazado())).toBe(true);
    expect(canReopen(rechazado({ status: { progress: 0, state: 1, label: '' } }))).toBe(true);
    expect(canReopen(rechazado({ status: { progress: 0, state: 4, label: '' } }))).toBe(false);
    expect(canReopen(rechazado({ status: { progress: 0, state: 5, label: '' } }))).toBe(false);
    expect(canReopen(rechazado({ status: { progress: 2, state: 0, label: '' } }))).toBe(false);
    expect(canReopen(rechazado({ status: { progress: 1, state: 0, label: '' } }))).toBe(false);
    expect(canReopen(rechazado({ status: { progress: 3, state: 0, label: '' } }))).toBe(false);
  });
});

describe('Rehabilitar un documento rechazado: lo que se ve antes de confirmar', () => {
  it('dice quién rechazó, por qué, cuándo, cuántas firmas se conservan y a quién le toca', () => {
    expect(reopenPreviewOf(rechazado())).toEqual({
      signed: 2,
      total: 3,
      target: 'partial',
      rejection: {
        by: 'Pedro Gil',
        reason: 'No era este contrato',
        at: '2026-12-01T09:30:00.000Z',
      },
      invitable: ['i3'],
    });
  });

  it('sin firmas queda pendiente', () => {
    const doc = rechazado({
      signers: [firmante('i1', 'Ana Ruiz', 1, false), firmante('i2', 'Luis Mora', 2, false)],
    });
    expect(reopenPreviewOf(doc)).toMatchObject({ signed: 0, total: 2, target: 'pending' });
    expect(reopenPreviewOf(doc).invitable).toEqual(['i1']);
  });

  it('el rechazo de la organización (detener proceso) lleva el nombre del dueño', () => {
    const doc = rechazado({
      versions: [
        {
          id: 'v2',
          index: 2,
          comments: [{ signerId: '', userId: 'u1', comment: 'Lo detuve yo' }],
        },
      ],
    });
    expect(reopenPreviewOf(doc).rejection).toEqual({ by: 'Marta Vidal', reason: 'Lo detuve yo' });
  });

  it('sin comentario en la versión vigente no inventa quién rechazó', () => {
    expect(reopenPreviewOf(rechazado({ versions: [] })).rejection).toBeNull();
    const ajeno = rechazado({
      versions: [{ id: 'v2', index: 2, comments: [{ signerId: 'zz', comment: 'x' }] }],
    });
    expect(reopenPreviewOf(ajeno).rejection).toEqual({ by: null, reason: 'x' });
  });

  it('sin avisar: dice que nadie recibe el enlace y cómo enviarlo después', () => {
    expect(reopenWarningsOf(rechazado(), false, NOW, stamp)).toEqual([
      { key: 'docs.reopen.warn.quiet', params: { names: 'Pedro Gil' } },
    ]);
  });

  it('al avisar usa los avisos de la invitación normal', () => {
    const otraVez = reopenWarningsOf(rechazado(), true, NOW, stamp);
    expect(otraVez).toEqual([
      { key: 'docs.turnNotice.warn.again', params: { names: 'Pedro Gil' } },
    ]);
  });

  it('avisa del flujo, del archivo, de la integración, del plazo vencido y de todos firmados', () => {
    const doc = rechazado({
      kind: 'BRIDGE',
      status: { progress: 0, state: 1, label: '' },
      flow: { processId: 'p1', processName: 'Arriendo completo' },
      signing: { deadline: '2026-11-30T23:59:00.000Z' },
      signers: [ana, luis],
    });
    expect(reopenWarningsOf(doc, true, NOW, stamp)).toEqual([
      { key: 'docs.reopen.warn.allSigned' },
      { key: 'docs.reopen.warn.archived' },
      { key: 'docs.reopen.warn.flow', params: { name: 'Arriendo completo' } },
      { key: 'docs.reopen.warn.integration' },
      { key: 'docs.reopen.warn.deadline', params: { date: '[2026-11-30]' } },
    ]);
  });
});

const resultado = (over: Partial<ReopenOutcome> = {}): ReopenOutcome => ({
  status: { progress: 2, state: 0 },
  signed: 2,
  total: 3,
  deadlinePassed: false,
  cancelledInFlow: [],
  ...over,
});

describe('Rehabilitar un documento rechazado: lo que se informa después', () => {
  it('sin envío solo confirma el estado nuevo', () => {
    expect(reopenReportOf(resultado(), rechazado())).toEqual({
      done: { key: 'docs.reopen.done.partial', params: { signed: 2, total: 3 } },
      extra: [],
      failed: false,
    });
    expect(
      reopenReportOf(resultado({ status: { progress: 1, state: 0 }, signed: 0 }), rechazado()).done,
    ).toEqual({ key: 'docs.reopen.done.pending' });
  });

  it('nombra a quién le llegó el enlace y a quién no', () => {
    const report = reopenReportOf(
      resultado({ resend: { sent: ['i3'], failed: ['i2'] } }),
      rechazado(),
    );
    expect(report.extra).toEqual([
      { key: 'docs.reopen.sent', params: { names: 'Pedro Gil' } },
      { key: 'docs.reopen.notSent', params: { names: 'Luis Mora' } },
    ]);
    expect(report.failed).toBe(true);
  });

  it('si el envío falló entero lo dice con el código, y el documento igual quedó rehabilitado', () => {
    const report = reopenReportOf(
      resultado({ resend: { sent: [], failed: [], error: 'SIN_FIRMANTES_PENDIENTES' } }),
      rechazado(),
    );
    expect(report.done.key).toBe('docs.reopen.done.partial');
    expect(report.extra).toEqual([
      { key: 'docs.reopen.sendFailed', params: { code: 'SIN_FIRMANTES_PENDIENTES' } },
    ]);
    expect(report.failed).toBe(true);
  });

  it('lista los documentos del flujo que siguen cancelados y el plazo vencido', () => {
    const report = reopenReportOf(
      resultado({
        deadlinePassed: true,
        cancelledInFlow: [
          { id: 'd2', code: 'VPC-201', name: 'Anexo' },
          { id: 'd3', name: 'Pagaré' },
        ],
      }),
      rechazado(),
    );
    expect(report.extra).toEqual([
      { key: 'docs.reopen.flowCancelled', params: { docs: 'VPC-201 Anexo, Pagaré' } },
      { key: 'docs.reopen.deadline' },
    ]);
    expect(report.failed).toBe(false);
  });
});

describe('Rehabilitar un documento rechazado: línea de tiempo y textos', () => {
  it('la traza dice cuántas firmas se conservaron y el motivo del rechazo', () => {
    expect(TRACE_KEYS.has('admin_document_reopened')).toBe(true);
    const reading = traceReadingOf({
      type: 'admin.document_reopened',
      timestamp: '2026-12-02T12:00:00.000Z',
      actor: { type: 'system' },
      details: {
        reason: 'Lo confirmó por WhatsApp',
        signed: 2,
        rejectedBy: 'i3',
        rejectionReason: 'No era este contrato',
      },
    });
    expect(reading.lines).toEqual([
      { key: 'docs.traceUi.reason', params: { reason: 'Lo confirmó por WhatsApp' }, failed: false },
      { key: 'docs.traceUi.reopen.kept', params: { total: 2 } },
      { key: 'docs.traceUi.reopen.rejected', params: { reason: 'No era este contrato' } },
    ]);
  });

  it('cada llave existe en español y en inglés', () => {
    const llaves = [
      'docs.act.reopen.label',
      'docs.reopen.title',
      'docs.reopen.confirm',
      'docs.reopen.who',
      'docs.reopen.whoUnknown',
      'docs.reopen.when',
      'docs.reopen.why',
      'docs.reopen.kept.partial',
      'docs.reopen.kept.pending',
      'docs.reopen.notify.label',
      'docs.reopen.notify.hint',
      'docs.reopen.warn.quiet',
      'docs.reopen.warn.allSigned',
      'docs.reopen.warn.archived',
      'docs.reopen.warn.flow',
      'docs.reopen.warn.integration',
      'docs.reopen.warn.deadline',
      'docs.reopen.done.partial',
      'docs.reopen.done.pending',
      'docs.reopen.sent',
      'docs.reopen.notSent',
      'docs.reopen.sendFailed',
      'docs.reopen.flowCancelled',
      'docs.reopen.deadline',
      'docs.trace.admin_document_reopened',
      'docs.traceUi.reopen.kept',
      'docs.traceUi.reopen.rejected',
      'docs.error.REHABILITAR_NO_PERMITIDO',
      'act.documents.reopen',
    ];
    const valor = (catalogo: unknown, llave: string): unknown =>
      llave
        .split('.')
        .reduce<unknown>(
          (nodo, parte) =>
            nodo && typeof nodo === 'object' ? (nodo as Record<string, unknown>)[parte] : undefined,
          catalogo,
        );
    for (const catalogo of [es, en]) {
      expect(llaves.filter((llave) => typeof valor(catalogo, llave) !== 'string')).toEqual([]);
    }
  });
});
