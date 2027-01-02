import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  GameEnd,
  type PlainBoardState,
  type ClockState,
  type DrawAgreement,
  type CompletedMove,
  type InitedGameData,
  type WatchState,
} from '@chess/contract';
import { CreateGameDto, TurnBody } from '@chess/game-protocol';
import { Client, Player } from '../domain/game/entities';
import {
  Game,
  Message,
  GameWithWinner,
  DrawGame,
  Cell,
  Rematch,
} from '../domain/game/entities/game';
import {
  GameRepository,
  Updated,
} from '../infrastructure/game/game.repository';
import { GameMetrics } from '../infrastructure/game/game.metrics';
import { GamePublisher } from './game.publisher';
import type { GameAdapterI } from './game.adapter.interface';

// Keeps one player from joining every listing. Tournament games are not counted.
export const MAX_RUNNING_GAMES = 5;

type GameEnded = { winner: Player; looser: Player; gameDto: GameWithWinner };

@Injectable()
export class GameService {
  constructor(
    private readonly repo: GameRepository,
    private readonly metrics: GameMetrics,
    private readonly publisher: GamePublisher,
    @Inject('GameAdapterI') private readonly adapter: GameAdapterI,
  ) {}

  private requireActive(game: Game): void {
    if (!game.isActive) throw new ConflictException('Game is not active');
  }

  private ended(game: Game): void {
    this.metrics.gameEnded(game, game.endReason);
  }

  private async update<T>(
    id: number,
    mutate: (game: Game) => T,
  ): Promise<Updated<T>> {
    const updated = await this.repo.update(id, mutate);
    this.publisher.publish(updated.game, updated.game.pullEvents());
    return updated;
  }

  private async cancelLobbyGameOf(userId: number): Promise<void> {
    const games = await this.repo.findUserGames(userId);
    for (const { gameId } of games.filter((g) => g.status === 'lobby')) {
      await this.update(gameId, (g) => {
        if (g.status === 'lobby') g.cancel();
      });
    }
  }

  private async requireFreeSeat(userId: number): Promise<void> {
    const games = await this.repo.findUserGames(userId);
    const own = games.filter((g) => g.status === 'active' && !g.tournamentId);
    if (own.length >= MAX_RUNNING_GAMES) {
      throw new ConflictException(
        `You are already in ${MAX_RUNNING_GAMES} games. Finish one first`,
      );
    }
  }

  public async createGame(
    player: Client,
    config: CreateGameDto,
    rematch: Rematch | null = null,
  ): Promise<Game> {
    // Opening a link must not cost money.
    if (config.private && config.bet > 0) {
      throw new BadRequestException('A private game cannot have a bet');
    }
    await this.requireFreeSeat(player.userId);
    await this.cancelLobbyGameOf(player.userId);

    const newGame = new Game(player, config, await this.repo.nextId(), rematch);
    await this.repo.create(newGame);
    this.metrics.gameCreated(newGame);
    this.publisher.publish(newGame, newGame.pullEvents());
    return newGame;
  }

  public async connectToGame(player: Client, gameId: number): Promise<Game> {
    const lobbyGame = await this.repo.get(gameId);
    if (lobbyGame?.status !== 'lobby') {
      throw new NotFoundException('Game not found');
    }
    if (lobbyGame.findPlayer(player.userId)) {
      throw new ConflictException('You are already in game');
    }
    await this.requireFreeSeat(player.userId);
    await this.cancelLobbyGameOf(player.userId);

    const { game } = await this.update(gameId, (g) => {
      if (g.status !== 'lobby') throw new NotFoundException('Game not found');
      g.addPlayer(player);
      g.start();
    });
    return game;
  }

  // The first player offers a game with swapped sides, the second one starts it.
  public async rematch(gameId: number, player: Client): Promise<void> {
    const finished = await this.findGameById(gameId);
    if (finished.status !== 'ended') {
      throw new ConflictException('Game is not over');
    }
    const opponent = finished.opponentOf(player.userId);
    const games = await this.repo.findUserGames(opponent.userId);
    const waiting = games.find((g) => g.status === 'lobby');
    const offer = waiting && (await this.repo.get(waiting.gameId));
    if (offer?.rematch?.gameId === gameId) {
      await this.connectToGame(player, offer.id);
      return;
    }
    await this.createGame(
      player,
      { ...finished.config, side: opponent.side, bet: 0, private: true },
      { gameId, opponentId: opponent.userId },
    );
  }

  // Core may send this twice after a broken connection, so a running game of this tournament is returned.
  public async startGame(
    players: Client[],
    config: CreateGameDto,
    match: { matchId: string; tournamentId: number },
  ): Promise<number> {
    const games = await this.repo.findUserGames(players[0].userId);
    const running = games.find((g) => g.tournamentId === match.tournamentId);
    if (running) return running.gameId;
    for (const { userId } of players) await this.cancelLobbyGameOf(userId);

    const id = await this.repo.nextId();
    const game = Game.startBetween(players, config, id, match);
    await this.repo.create(game);
    this.metrics.gameCreated(game);
    this.publisher.publish(game, game.pullEvents());
    return id;
  }

  public async removeInitedGamesBy(player: Client): Promise<void> {
    await this.cancelLobbyGameOf(player.userId);
  }

  public async findPendingGame(client: Client): Promise<Game> {
    const ids = await this.runningIds(client.userId);
    const game = ids.length > 0 && (await this.repo.get(Math.max(...ids)));
    if (!game?.isActive) throw new NotFoundException('Game not found');
    return game;
  }

  private async runningIds(userId: number): Promise<number[]> {
    const games = await this.repo.findUserGames(userId);
    return games.filter((g) => g.status === 'active').map((g) => g.gameId);
  }

  public async leaveGame(client: Client): Promise<GameEnded> {
    const ids = await this.runningIds(client.userId);
    if (ids.length === 0) throw new NotFoundException('Game not found');
    if (ids.length > 1) {
      throw new ConflictException('Several games are running: name one');
    }
    const { game } = await this.update(ids[0], (g) => {
      this.requireActive(g);
      g.endGame(
        g.opponentOf(client.userId),
        g.findPlayer(client.userId),
        GameEnd.playerLeave,
      );
    });
    this.ended(game);
    return {
      winner: game.winner,
      looser: game.looser,
      gameDto: this.adapter.gameWithWinnerDto(game),
    };
  }

  public async findGameById(id: number): Promise<Game> {
    const game = await this.repo.get(id);
    if (!game || game.status === 'cancelled') {
      throw new NotFoundException('Game not found');
    }
    return game;
  }

  public async findRunningGame(id: number): Promise<Game> {
    const game = await this.findGameById(id);
    if (!game.isActive) throw new NotFoundException('Game not found');
    return game;
  }

  public getActualGameState(game: Game): PlainBoardState {
    return this.adapter.plainBoardState(game);
  }

  public async pushMessage(
    gameId: number,
    message: string,
    client: Client,
  ): Promise<Message> {
    const { result } = await this.update(gameId, (g) =>
      g.postMessage(message, client),
    );
    return result;
  }

  public async surrender(gameId: number, client: Client): Promise<GameEnded> {
    const { game } = await this.update(gameId, (g) => {
      this.requireActive(g);
      g.endGame(
        g.opponentOf(client.userId),
        g.findPlayer(client.userId),
        GameEnd.surrender,
      );
    });
    this.ended(game);
    return {
      winner: game.winner,
      looser: game.looser,
      gameDto: this.adapter.gameWithWinnerDto(game),
    };
  }

  public async proposeDraw(
    gameId: number,
    client: Client,
  ): Promise<DrawAgreement> {
    const { game } = await this.update(gameId, (g) => {
      this.requireActive(g);
      const { side } = g.findPlayer(client.userId);
      if (g.draw[side]) throw new ConflictException('Propose already set');
      g.setDrawProposeFrom(side);
    });
    return game.draw;
  }

  public async acceptDraw(gameId: number, client: Client): Promise<DrawGame> {
    const { game } = await this.update(gameId, (g) => {
      this.requireActive(g);
      const { w, b } = g.draw;
      if (!w && !b) throw new ConflictException('Draw propose wasnt set');
      g.acceptDraw(g.findPlayer(client.userId).side);
    });
    this.ended(game);
    return this.adapter.gameWithDrawDto(game);
  }

  public async rejectDraw(gameId: number): Promise<DrawAgreement> {
    await this.update(gameId, (g) => {
      const { w, b } = g.draw;
      if (!w && !b) throw new ConflictException('Draw propose wasnt set');
      g.rejectDraw();
    });
    return { w: false, b: false };
  }

  public async addTimeToAnotherPlayer(
    gameId: number,
    player: Client,
  ): Promise<ClockState> {
    const { game } = await this.update(gameId, (g) => {
      this.requireActive(g);
      g.addTimeTo(g.opponentOf(player.userId), g.config.timeIncrement);
    });
    return game.clockState();
  }

  public async makeTurn(
    gameId: number,
    userId: number,
    { figure, cell, promotion }: TurnBody,
  ): Promise<{
    result: CompletedMove;
    prevCell: Cell;
    side: 'w' | 'b';
    clock: ClockState;
  }> {
    const { game, result } = await this.update(gameId, (g) => {
      const now = Date.now();
      const completedMove = g.makeTurn(userId, figure, cell, now, promotion);
      if (completedMove.result.mate) {
        g.endGame(g.findPlayer(userId), g.opponentOf(userId), GameEnd.mate);
      }
      if (completedMove.result.stalemate) {
        g.endGameByDraw(now, GameEnd.stalemate);
      }
      return completedMove;
    });
    if (game.status === 'ended') this.ended(game);
    return { ...result, clock: game.clockState() };
  }

  public async endByTimeout(gameId: number, now = Date.now()): Promise<void> {
    const { game, result } = await this.update(gameId, (g) =>
      g.isTimeOver(now) ? g.endByTimeout(now) : null,
    );
    if (result) this.ended(game);
  }

  public async watchGame(id: number): Promise<WatchState> {
    const game = await this.findGameById(id);
    if (game.status === 'lobby') throw new NotFoundException('Game not found');
    return this.adapter.watchStateDto(game);
  }

  public getInitedGameData(userId: number, game: Game): InitedGameData {
    return this.adapter.initedGameDataDto(userId, game);
  }
}
