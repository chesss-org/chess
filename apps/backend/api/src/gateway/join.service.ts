import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BetsModel } from '../bets';
import { GameReadModel } from '../game-read';
import { UserCache } from '../user';
import { Client } from './entities/client.entity';
import { GameClient } from './game.client';
import { SocketNotifier } from './socket.notifier';

@Injectable()
export class JoinService {
  constructor(
    private readonly games: GameClient,
    private readonly views: GameReadModel,
    private readonly bets: BetsModel,
    private readonly users: UserCache,
    private readonly notifier: SocketNotifier,
  ) {}

  // Holds the bet of both players while the game runs; game history settles it.
  public async join(client: Client, gameId: number): Promise<void> {
    const game = await this.views.lobbyGame(gameId);
    if (!game) throw new NotFoundException('Game not found');

    const { bet } = game.config;
    if (!(bet > 0)) {
      await this.games.joinGame(client, gameId);
      return;
    }
    if (!client.authorized) {
      throw new ForbiddenException('Sign in to play for a bet');
    }

    const playerIds = [game.players[0].userId, client.userId];
    await this.bets.hold(gameId, playerIds, bet);
    try {
      await this.games.joinGame(client, gameId);
    } catch (err) {
      // After a timeout the game may have started anyway: then the bets stay held.
      if (!(await this.hasStarted(client, gameId))) {
        await this.bets.release(gameId);
      }
      throw err;
    } finally {
      await this.users.invalidate(...playerIds);
    }
  }

  // A private game has no bet, so there is nothing to hold.
  public async joinByInvite(
    client: Client,
    gameId: number,
    key: string,
  ): Promise<void> {
    const invite = await this.views.invite(gameId);
    if (invite?.key !== key) {
      throw new NotFoundException('This invite is no longer open');
    }
    // The clock starts at once, and an invite survives a lost connection.
    if (!(await this.notifier.isOnline(invite.creatorId))) {
      throw new ConflictException('The player who invited you is offline');
    }
    await this.games.joinGame(client, gameId);
  }

  private async hasStarted(client: Client, gameId: number): Promise<boolean> {
    const games = await this.views.userGames(client.userId);
    return games.some((g) => g.gameId === gameId && g.status === 'active');
  }
}
