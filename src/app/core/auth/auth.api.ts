import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import type { Observable } from 'rxjs';
import { SILENT_ERRORS, SKIP_AUTH } from '../http/http.interceptors';
import type { IssuedSession, Me, RequestOtpResult } from './auth.models';

const silentPublicContext = (): { context: HttpContext } => ({
  context: new HttpContext().set(SKIP_AUTH, true).set(SILENT_ERRORS, true),
});

@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);

  requestOtp(input: { email: string; resend?: boolean }): Observable<RequestOtpResult> {
    return this.http.post<RequestOtpResult>('/platform/auth/request-otp', input, silentPublicContext());
  }

  login(input: { email: string; code: string }): Observable<IssuedSession> {
    return this.http.post<IssuedSession>('/platform/auth/login', input, silentPublicContext());
  }

  passkeyStatus(): Observable<{ enabled: boolean }> {
    return this.http.get<{ enabled: boolean }>('/platform/auth/passkey/status', silentPublicContext());
  }

  passkeyChallenge(): Observable<PublicKeyCredentialRequestOptionsJSON> {
    return this.http.post<PublicKeyCredentialRequestOptionsJSON>(
      '/platform/auth/passkey/challenge',
      {},
      silentPublicContext(),
    );
  }

  passkeyLogin(input: {
    challenge: string;
    response: AuthenticationResponseJSON;
  }): Observable<IssuedSession> {
    return this.http.post<IssuedSession>('/platform/auth/passkey/login', input, silentPublicContext());
  }

  me(): Observable<Me> {
    return this.http.get<Me>('/platform/auth/me');
  }

  logout(): Observable<{ loggedOut: boolean }> {
    return this.http.post<{ loggedOut: boolean }>('/platform/auth/logout', {});
  }
}
