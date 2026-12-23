import { Injectable } from '@angular/core';
import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/browser';

@Injectable({ providedIn: 'root' })
export class PasskeyCeremony {
  supported(): boolean {
    return browserSupportsWebAuthn();
  }

  authenticate(options: PublicKeyCredentialRequestOptionsJSON): Promise<AuthenticationResponseJSON> {
    return startAuthentication({ optionsJSON: options });
  }

  register(options: PublicKeyCredentialCreationOptionsJSON): Promise<RegistrationResponseJSON> {
    return startRegistration({ optionsJSON: options });
  }
}

const failedWith =
  (...names: string[]) =>
  (error: unknown): boolean =>
    error instanceof Error && names.includes(error.name);

export const isCeremonyCancelled = failedWith('NotAllowedError', 'AbortError');
export const isPasskeyAlreadyHere = failedWith('InvalidStateError');
export const isDeviceUnable = failedWith('ConstraintError', 'NotSupportedError');
