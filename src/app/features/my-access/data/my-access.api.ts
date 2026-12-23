import { HttpClient, HttpContext } from '@angular/common/http';
import { SILENT_ERRORS } from '../../../core/http/http.interceptors';
import { Injectable, inject } from '@angular/core';
import type {
  PublicKeyCredentialCreationOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/browser';
import type { Observable } from 'rxjs';

export interface MySession {
  sid: string;
  device: string | null;
  ip: string | null;
  createdAt: string | null;
  lastUsedAt: string | null;
  expiresAt: string;
  current: boolean;
}

export interface MyPasskey {
  credentialId: string;
  deviceName: string | null;
  backedUp: boolean;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface MyPasskeys {
  enabled: boolean;
  items: MyPasskey[];
}

export interface NewPasskey {
  challenge: string;
  response: RegistrationResponseJSON;
  deviceName: string;
}

const silent = (): { context: HttpContext } => ({
  context: new HttpContext().set(SILENT_ERRORS, true),
});

@Injectable({ providedIn: 'root' })
export class MyAccessApi {
  private readonly http = inject(HttpClient);

  sessions(): Observable<{ items: MySession[] }> {
    return this.http.get<{ items: MySession[] }>('/platform/auth/sessions');
  }

  revoke(sid: string): Observable<{ revoked: boolean }> {
    return this.http.delete<{ revoked: boolean }>(`/platform/auth/sessions/${sid}`, silent());
  }

  passkeys(): Observable<MyPasskeys> {
    return this.http.get<MyPasskeys>('/platform/auth/passkeys', silent());
  }

  passkeyChallenge(): Observable<PublicKeyCredentialCreationOptionsJSON> {
    return this.http.post<PublicKeyCredentialCreationOptionsJSON>(
      '/platform/auth/passkeys/challenge',
      {},
      silent(),
    );
  }

  savePasskey(input: NewPasskey): Observable<MyPasskey> {
    return this.http.post<MyPasskey>('/platform/auth/passkeys', input, silent());
  }

  removePasskey(credentialId: string): Observable<{ revoked: boolean }> {
    return this.http.delete<{ revoked: boolean }>(
      `/platform/auth/passkeys/${encodeURIComponent(credentialId)}`,
      silent(),
    );
  }
}
