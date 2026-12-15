import { platformSigner } from '../documents-test-kit';
import type { PlatformDocumentDetail, SignerCandidate } from './documents.models';
import {
  additionDoneOf,
  additionSummaryOf,
  additionValidationsOf,
  additionWarningsOf,
  candidateOptionsOf,
  turnChoicesOf,
} from './signer-addition';

const doc = (over: Partial<PlatformDocumentDetail> = {}): PlatformDocumentDetail =>
  ({
    id: 'd1',
    name: 'Contrato',
    kind: 'WEB',
    status: { progress: 2, state: 0, label: '' },
    turn: { order: 2, onHold: false, pending: 1 },
    signers: [
      platformSigner({ identityId: 'i1', signerId: 's1', name: 'Ana Ruiz', checked: true }),
      platformSigner({ identityId: 'i2', signerId: 's2', name: 'Luis Mora', order: 2 }),
      platformSigner({ identityId: 'i3', signerId: 's3', name: 'Sara Paz', order: 3 }),
      platformSigner({ identityId: 'i4', name: 'Aval', order: 4, type: 'guarantor' }),
    ],
    ...over,
  }) as PlatformDocumentDetail;

const candidate = (over: Partial<SignerCandidate> = {}): SignerCandidate => ({
  id: 's9',
  name: 'Pedro Gil',
  identification: '2000',
  email: 'pedro@x.co',
  minor: false,
  autoSign: false,
  ...over,
});

const NOW = new Date('2026-12-14T12:00:00Z');
const stamp = (iso: string) => iso.slice(0, 10);
const keys = (list: { key: string }[]) => list.map((item) => item.key);

describe('Agregar firmante: turno', () => {
  it('ofrece el turno abierto, los siguientes con alguien por firmar y al final; nunca uno que ya pasó ni el de solo avalistas', () => {
    expect(turnChoicesOf(doc())).toEqual([
      { value: '2', kind: 'now', atTurn: 2, order: 2, names: 'Luis Mora' },
      { value: '3', kind: 'later', atTurn: 3, order: 3, names: 'Sara Paz' },
      { value: 'end', kind: 'end', order: 5, names: '' },
    ]);
  });

  it('cuando nadie tiene firmas pendientes solo queda al final', () => {
    const done = doc({
      turn: { order: 1, onHold: false, pending: 0 },
      signers: [platformSigner({ name: 'Ana Ruiz', checked: true })],
    });
    expect(turnChoicesOf(done)).toEqual([{ value: 'end', kind: 'end', order: 2, names: '' }]);
    expect(keys(additionSummaryOf(done, turnChoicesOf(done)[0]))).toEqual([
      'docs.addSigner.turn.end',
      'docs.addSigner.turn.fix',
    ]);
  });

  it('dice cuándo firma y cuándo le llega la invitación', () => {
    const [now, later, end] = turnChoicesOf(doc());
    expect(additionSummaryOf(doc(), now)).toEqual([
      { key: 'docs.addSigner.turn.now', params: { order: 2, names: 'Luis Mora' } },
    ]);
    expect(keys(additionSummaryOf(doc(), later))).toEqual(['docs.addSigner.turn.later']);
    expect(keys(additionSummaryOf(doc(), end))).toEqual(['docs.addSigner.turn.end']);
  });
});

describe('Agregar firmante: a quién', () => {
  it('muestra nombre, identificación y correo, y no deja elegir a quien ya está', () => {
    const options = candidateOptionsOf(doc(), [
      candidate(),
      candidate({ id: 's2', name: 'Luis Mora', identification: undefined, email: undefined }),
    ]);
    expect(options).toEqual([
      { id: 's9', label: 'Pedro Gil · 2000 · pedro@x.co', present: false },
      { id: 's2', label: 'Luis Mora', present: true },
    ]);
  });
});

describe('Agregar firmante: avisos', () => {
  const [now, later] = turnChoicesOf(doc());

  it('una persona mayor con correo en un documento de la web no avisa nada', () => {
    expect(additionWarningsOf(doc(), candidate(), now, true, NOW, stamp)).toEqual([]);
  });

  it('avisa al menor, la firma automática, la falta de correo, el plazo vencido y la integración', () => {
    const integration = doc({
      kind: 'API',
      signing: { deadline: '2026-12-01T00:00:00Z' },
    } as Partial<PlatformDocumentDetail>);
    const person = candidate({ minor: true, autoSign: true, email: undefined });
    expect(keys(additionWarningsOf(integration, person, now, true, NOW, stamp))).toEqual([
      'docs.addSigner.warn.minor',
      'docs.turnNotice.warn.autoSign',
      'docs.addSigner.warn.noEmail',
      'docs.turnNotice.warn.integration',
      'docs.turnNotice.warn.deadline',
    ]);
  });

  it('si todavía no se invita, solo avisa lo que aplica ahora', () => {
    const person = candidate({ autoSign: true, email: undefined });
    expect(keys(additionWarningsOf(doc(), person, now, false, NOW, stamp))).toEqual([
      'docs.addSigner.warn.quiet',
    ]);
    expect(
      keys(additionWarningsOf(doc({ kind: 'BRIDGE' }), person, later, true, NOW, stamp)),
    ).toEqual(['docs.addSigner.warn.integration']);
  });
});

describe('Agregar firmante: lo que se envía y lo que se dice al terminar', () => {
  it('manda solo las validaciones encendidas, con los nombres del core', () => {
    expect(
      additionValidationsOf({
        identityValid: false,
        biometricValid: true,
        checkDataRegistry: false,
        fullIdentity: true,
        reqDocument: false,
        skipEmail: true,
      }),
    ).toEqual({ biometricValid: true, basicIdentityValid: true, skipEmail: true });
  });

  it('dice en qué turno quedó', () => {
    expect(
      additionDoneOf('Pedro Gil', { identityId: 'i9', order: 3, joins: true, invitable: false }),
    ).toEqual({ key: 'docs.addSigner.done', params: { name: 'Pedro Gil', order: 3 } });
  });
});
