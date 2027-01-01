import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BetsModel } from '../bets';
import { GameReadModel } from '../game-read';
import { UserCache } from '../user';
import { Client } from './entities/client.entity';
import { GameClient } from './game.client';

@Injectable()
export class JoinService {
  constructor(
    private readonly games: GameClient,
    private readonly views: GameReadModel,
    private readonly bets: BetsModel,
    private readonly users: UserCache,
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

  private async hasStarted(client: Client, gameId: number): Promise<boolean> {
    const games = await this.views.userGames(client.userId);
    return games.some((g) => g.gameId === gameId && g.status === 'active');
  }
}
