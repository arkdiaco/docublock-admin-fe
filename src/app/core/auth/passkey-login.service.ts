import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthApi } from './auth.api';
import { PasskeyCeremony } from './passkey-ceremony.service';
import { SessionService } from './session.service';

@Injectable({ providedIn: 'root' })
export class PasskeyLogin {
  private readonly api = inject(AuthApi);
  private readonly ceremony = inject(PasskeyCeremony);
  private readonly session = inject(SessionService);

  async available(): Promise<boolean> {
    if (!this.ceremony.supported()) return false;
    try {
      return (await firstValueFrom(this.api.passkeyStatus())).enabled;
    } catch {
      return false;
    }
  }

  async enter(): Promise<void> {
    const options = await firstValueFrom(this.api.passkeyChallenge());
    const response = await this.ceremony.authenticate(options);
    await this.session.open(
      await firstValueFrom(this.api.passkeyLogin({ challenge: options.challenge, response })),
    );
  }
}
