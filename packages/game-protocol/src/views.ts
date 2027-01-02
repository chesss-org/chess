import type { GameData, GameInvite, Side } from '@chess/contract';

// The same shape for a game in the lobby and for a running one.
export type LobbyView = GameData;

// Who waits behind an invite link.
export type InviteView = GameInvite & { creatorId: number };

// One of the running or listed games of a player.
export type UserGameView = {
  gameId: number;
  status: 'lobby' | 'active';
  opponentId: number | null;
  side?: Side;
  turn?: Side;
  tournamentId?: number;
};

// The view before a player could have several games: only the last game. Old pods still read it.
export type UserView = {
  gameId: number;
  status: 'lobby' | 'active';
  opponentId: number | null;
};

// Games saved before the release are only in the old view, until their next move.
export const userGamesOf = (
  entries: string[],
  old: Record<string, string>,
): UserGameView[] => {
  if (entries.length > 0 || !old.gameId) {
    return entries.map((entry) => JSON.parse(entry) as UserGameView);
  }
  return [
    {
      gameId: Number(old.gameId),
      status: old.status as UserGameView['status'],
      opponentId: old.opponentId ? Number(old.opponentId) : null,
    },
  ];
};
