import type { InviteView, LobbyView } from '@chess/game-protocol';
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
