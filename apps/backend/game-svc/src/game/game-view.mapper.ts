import type { InviteView, LobbyView, UserGameView } from '@chess/game-protocol';
import { Game } from '../domain/game/entities/game';

export function lobbyView(game: Game): LobbyView {
  return {
    id: game.id,
    players: game.players.map(({ userId, name, side }) => ({
      userId,
      name,
      side,
    })),
    config: game.config,
  };
}

export function inviteView(game: Game): InviteView {
  return {
    gameId: game.id,
    key: game.inviteKey,
    creatorId: game.players[0].userId,
  };
}

export function userGameView(game: Game, userId: number): UserGameView {
  return {
    gameId: game.id,
    status: game.isActive ? 'active' : 'lobby',
    opponentId: game.opponentOf(userId)?.userId ?? null,
    side: game.findPlayer(userId).side,
    turn: game.process.turnSide,
    tournamentId: game.tournamentId,
  };
}
