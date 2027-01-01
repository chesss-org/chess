import { Injectable } from '@nestjs/common';
import type {
  InitedGameData,
  PlainBoardState,
  PlayerInfo,
  WatchResult,
  WatchState,
} from '@chess/contract';
import { playedMoves } from '@chess/game-protocol';
import type { StoredMove } from '@chess/game-protocol';
import {
  DrawGame,
  FiguresCellState,
  GameWithWinner,
} from '../domain/game/entities/game/game.types';
import { Game } from '../domain/game/entities/game/game.entity';
import { GameAdapterI } from './game.adapter.interface';
import { Player } from '../domain/game/entities/player.entity';

const playerInfo = ({ userId, name, side }: Player): PlayerInfo => ({
  userId,
  name,
  side,
});

const moves = (game: Game) => playedMoves(game.moves as StoredMove[]);

@Injectable()
export class GameAdapter implements GameAdapterI {
  public plainBoardState(game: Game): PlainBoardState {
    const boards: FiguresCellState = game.process.state;

    const plainObj = {
      w: {},
      b: {},
    };

    const [white, black] = Object.values(boards);
    for (const [figure, cell] of white.entries()) {
      plainObj.w[cell] = figure;
    }
    for (const [figure, cell] of black.entries()) {
      plainObj.b[cell] = figure;
    }
    return plainObj;
  }

  public initedGameDataDto(userId: number, game: Game): InitedGameData {
    const plainObj = this.plainBoardState(game);
    return {
      board: plainObj,
      gameId: game.id,
      side: game.players.find((pl) => pl.userId === userId).side,
      maxTime: game.config.time,
      timeIncrement: game.config.timeIncrement,
      clock: game.clockState(),
      opponent: playerInfo(game.opponentOf(userId)),
      moves: moves(game),
      ...(game.tournamentId && { tournamentId: game.tournamentId }),
    };
  }

  public watchStateDto(game: Game): WatchState {
    return {
      gameId: game.id,
      board: this.plainBoardState(game),
      players: game.players.map(playerInfo),
      moves: moves(game),
      clock: game.clockState(),
      ...(game.isFinished && { result: this.watchResultDto(game) }),
    };
  }

  public watchResultDto(game: Game): WatchResult {
    return { winner: game.winner?.side ?? null, reason: game.endReason };
  }

  public gameWithWinnerDto(game: Game): GameWithWinner {
    const base = {
      id: game.id,
      moves: game.moves,
      config: game.config,
    };

    return {
      ...base,
      winner: playerInfo(game.winner),
      looser: playerInfo(game.looser),
    };
  }
  public gameWithDrawDto(game: Game): DrawGame {
    const [pl1, pl2] = game.players.map(playerInfo);

    return { id: game.id, moves: game.moves, config: game.config, pl1, pl2 };
  }
}
