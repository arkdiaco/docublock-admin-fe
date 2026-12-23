import { isCeremonyCancelled, isDeviceUnable, isPasskeyAlreadyHere } from './passkey-ceremony.service';

const fallo = (name: string) => Object.assign(new Error(name), { name });

describe('lectura de los fallos del navegador con la passkey', () => {
  it('cancelar, dejar vencer el tiempo o abortar cuentan como cancelación', () => {
    expect(isCeremonyCancelled(fallo('NotAllowedError'))).toBe(true);
    expect(isCeremonyCancelled(fallo('AbortError'))).toBe(true);
    expect(isCeremonyCancelled(fallo('SecurityError'))).toBe(false);
    expect(isCeremonyCancelled(null)).toBe(false);
  });

  it('reconoce el equipo que ya tiene la passkey', () => {
    expect(isPasskeyAlreadyHere(fallo('InvalidStateError'))).toBe(true);
    expect(isPasskeyAlreadyHere(fallo('NotAllowedError'))).toBe(false);
  });

  it('reconoce el equipo que no puede guardar una passkey con huella, rostro o PIN', () => {
    expect(isDeviceUnable(fallo('ConstraintError'))).toBe(true);
    expect(isDeviceUnable(fallo('NotSupportedError'))).toBe(true);
    expect(isDeviceUnable('texto')).toBe(false);
  });
});
