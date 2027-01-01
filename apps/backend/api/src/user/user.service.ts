import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import bcrypt from 'bcrypt';
import { CreateUserDto } from './dto';
import { UserModel } from './user.model';
import { AuthService, Tokens } from '../auth';
import { UserGames } from './entities';
import { UserCache } from './user.cache';
import { playedMoves } from '@chess/game-protocol';
import type { StoredMove } from '@chess/game-protocol';

@Injectable()
export class UserService {
  constructor(
    private readonly model: UserModel,
    private readonly authService: AuthService,
    private readonly cache: UserCache,
  ) {}

  public async create(createUserDto: CreateUserDto): Promise<Tokens> {
    const confirmation = await this.model.findConfirmation(createUserDto.email);
    if (!confirmation?.isConfirmed) {
      throw new ConflictException('Confirm email first');
    }

    const user = await this.model.findProfileByEmail(createUserDto.email);
    if (user) throw new ConflictException('User already exists');

    createUserDto.password = await bcrypt.hash(createUserDto.password, 10);

    const userRecord = await this.model.createUser(
      confirmation.id,
      createUserDto,
    );

    return this.authService.createSession(
      userRecord.id,
      createUserDto.deviceId,
    );
  }

  public profile(id: number) {
    return this.model.findProfile(id);
  }

  private restructUserGames(userId: number, games: UserGames[]) {
    return games.map((g) => {
      const time = Math.floor(g.maxTime / (1000 * 60));
      const inc = Math.floor(g.timeIncrement / 1000);
      const [pl1, pl2] = g.players.map((pl) => {
        return {
          userId: pl.userId,
          side: pl.side,
          winner: pl.isWinner,
          name: pl.user.name,
        };
      });
      const result = g.isDraw
        ? { pl1, pl2 }
        : pl1.winner
          ? { winner: pl1, looser: pl2 }
          : { winner: pl2, looser: pl1 };
      return {
        id: g.id,
        key: g.id,
        cnf: {
          inc,
          time,
        },
        date: g.createdAt,
        result,
        sidepick: g.sideSelecting,
        bet: g.bet,
        ratingChange: g.players.find((pl) => pl.userId === userId).ratingChange,
      };
    });
  }
  public async games(id: number) {
    const gms = await this.model.findUserGames(id);
    const parsed = this.restructUserGames(id, gms);
    let wins = 0;
    let looses = 0;
    let draws = 0;
    for (const game of parsed) {
      const r = game.result;
      if (r.winner) {
        if (r.winner.userId === id) wins++;
        else looses++;
      } else draws++;
    }
    return { games: parsed, wins, looses, draws };
  }

  // Only for the players of the game.
  public async game(userId: number, id: number) {
    const game = await this.model.findUserGame(userId, id);
    if (!game) throw new NotFoundException('Game not found');
    const [item] = this.restructUserGames(userId, [game]);
    const moves = Array.isArray(game.moves) ? game.moves : [];
    return { ...item, moves: playedMoves(moves as StoredMove[]) };
  }

  public async updateUserName(id: number, name: string) {
    const userWithProvidedName = await this.model.findUserByName(name);
    if (userWithProvidedName) throw new ConflictException('This name is taken');
    const user = await this.model.updateUser(id, name);
    await this.cache.invalidate(id);
    return user;
  }

  public async topUpBalance(
    id: number,
    amount: number,
    stripeSessionId: string,
  ): Promise<boolean> {
    const credited = await this.model.topUpBalance(id, amount, stripeSessionId);
    await this.cache.invalidate(id);
    return credited;
  }

  public async getUserInvoices(id: number) {
    const allInvoices = await this.model.getUserInvoices(id);
    return { total: allInvoices.length, invoices: allInvoices };
  }
}
