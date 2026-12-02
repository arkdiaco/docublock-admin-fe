import { stuckTicketOf } from './stuck-ticket';

describe('Ticket de firma sin aplicar', () => {
  it('lee el firmante, el documento y los intentos del más nuevo al más viejo', () => {
    const ticket = stuckTicketOf({
      createdByType: 'system',
      metadata: {
        origin: 'signature_stuck',
        identityId: 'i1',
        documentName: 'Contrato',
        signerEmail: 'hugo@x.co',
        stuck: [
          { code: 'A', reason: 'primero', attempts: 1, at: '2026-11-27T14:15:44Z' },
          { code: 'B', reason: 'segundo', detail: '500', attempts: 2, at: '2026-12-02T10:00:00Z' },
          { reason: 'sin código', at: '2026-12-02T10:00:00Z' },
        ],
      },
    });
    expect(ticket).toEqual({
      identityId: 'i1',
      documentName: 'Contrato',
      signerEmail: 'hugo@x.co',
      attempts: [
        { code: 'B', reason: 'segundo', detail: '500', attempts: 2, at: '2026-12-02T10:00:00Z' },
        { code: 'A', reason: 'primero', attempts: 1, at: '2026-11-27T14:15:44Z' },
      ],
    });
  });

  it('no aplica a otros tickets', () => {
    expect(
      stuckTicketOf({
        createdByType: 'system',
        metadata: { origin: 'signing_failure', identityId: 'i1' },
      }),
    ).toBeNull();
    expect(
      stuckTicketOf({
        createdByType: 'agent',
        metadata: { origin: 'signature_stuck', identityId: 'i1' },
      }),
    ).toBeNull();
    expect(
      stuckTicketOf({ createdByType: 'system', metadata: { origin: 'signature_stuck' } }),
    ).toBeNull();
  });
});
