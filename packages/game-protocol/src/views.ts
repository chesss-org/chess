import type { GameData } from '@chess/contract';

export type LobbyView = GameData;

export type UserView = {
  gameId: number;
  status: 'lobby' | 'active';
  opponentId: number | null;
};
