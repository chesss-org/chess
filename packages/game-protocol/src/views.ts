import type { GameData, GameInvite } from '@chess/contract';

// The same shape for a game in the lobby and for a running one.
export type LobbyView = GameData;

// Who waits behind an invite link.
export type InviteView = GameInvite & { creatorId: number };

export type UserView = {
  gameId: number;
  status: 'lobby' | 'active';
  opponentId: number | null;
};
