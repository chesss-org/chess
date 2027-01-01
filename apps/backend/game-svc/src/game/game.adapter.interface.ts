import type {
  InitedGameData,
  PlainBoardState,
  WatchResult,
  WatchState,
} from '@chess/contract';
import { DrawGame, Game, GameWithWinner } from '../domain/game/entities/game';

export interface GameAdapterI {
  initedGameDataDto: (userId: number, game: Game) => InitedGameData;
  gameWithWinnerDto: (game: Game) => GameWithWinner;
  gameWithDrawDto: (game: Game) => DrawGame;
  watchStateDto: (game: Game) => WatchState;
  watchResultDto: (game: Game) => WatchResult;
  plainBoardState: (game: Game) => PlainBoardState;
}
