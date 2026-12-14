import { isMinorBirth, todayIso } from './signer-minor';

describe('Firmantes › Menor de edad', () => {
  it('cuenta la edad con el cumpleaños', () => {
    expect(isMinorBirth('2008-12-15', '2026-12-14')).toBe(true);
    expect(isMinorBirth('2008-12-14', '2026-12-14')).toBe(false);
    expect(isMinorBirth('1990-01-01', '2026-12-14')).toBe(false);
  });

  it('una fecha incompleta o mal escrita no lo vuelve menor', () => {
    expect(isMinorBirth('', '2026-12-14')).toBe(false);
    expect(isMinorBirth('2014-2-1', '2026-12-14')).toBe(false);
  });

  it('el día de hoy sale en AAAA-MM-DD local', () => {
    expect(todayIso(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});
