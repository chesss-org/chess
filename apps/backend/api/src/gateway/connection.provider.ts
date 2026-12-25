import { randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AuthService, TokenService } from '../auth';
import { Socket } from 'socket.io';
import { Client } from './entities/client.entity';

const MAX_ANONYMOUS_ID = 2 ** 47;

type TokenPayload = { id?: number; deviceId?: string; userId?: number };

@Injectable()
export class ConnectionPatchProvider {
  constructor(
    private readonly authService: AuthService,
    private readonly tokensService: TokenService,
  ) {}

  public async processClient(socket: Socket): Promise<Client> {
    const token = socket.handshake.query['Authorization'] as string;
    const payload = this.parse(token);
    return (
      (await this.signedIn(payload)) ??
      this.returningAnonymous(payload, token) ??
      this.newAnonymous()
    );
  }

  private parse(token: string): TokenPayload {
    try {
      return this.tokensService.parseToken(token);
    } catch {
      return {};
    }
  }

  private async signedIn({
    id,
    deviceId,
  }: TokenPayload): Promise<Client | null> {
    try {
      const user = await this.authService.checkoutUserSession(id, deviceId);
      return { authorized: true, name: user.name, userId: user.id };
    } catch {
      return null;
    }
  }

  // Old anonymous tokens hold a positive id, which may belong to a real user.
  private returningAnonymous(
    { userId }: TokenPayload,
    token: string,
  ): Client | null {
    return userId < 0 ? this.anonymous(userId, token) : null;
  }

  // Real user ids are positive, so a negative id never matches one.
  private newAnonymous(): Client {
    const userId = -randomInt(1, MAX_ANONYMOUS_ID);
    return this.anonymous(
      userId,
      this.tokensService.anonymousToken(userId).token,
    );
  }

  private anonymous(userId: number, anonymousTempToken: string): Client {
    return {
      authorized: false,
      name: 'Anonymous',
      userId,
      anonymousTempToken,
    };
  }
}
