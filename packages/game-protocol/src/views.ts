import type { GameData } from '@chess/contract';

// The same shape for a game in the lobby and for a running one.
export type LobbyView = GameData;

export type UserView = {
  gameId: number;
  status: 'lobby' | 'active';
  opponentId: number | null;
};
