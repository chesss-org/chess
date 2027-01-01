import type {
  PaymentHistoryResponse,
  UserGameItem,
  UserGamesResponse,
  UserProfileResponse,
} from '@chess/contract';
import type { AnonGame } from '../data/anon-games.store.ts';

export type Player = { userId: number; name: string };

export type GameRow = {
  id: number;
  date?: string;
  time: number;
  inc: number;
  bet?: number;
  ratingChange?: number | null;
  sidepick: string;
  winner?: Player;
  looser?: Player;
};

export type InvoiceRow = { id: number; topUpAmount: number; date: string };

export type Profile = {
  userId: number;
  name: string;
  balance: number;
  winningBalance: number;
  createdAt: string;
  isAuthorized: boolean;
  wins: number;
  looses: number;
  draws: number;
  games: GameRow[];
  invoices: InvoiceRow[];
  // Null until the first rated game.
  rating: number | null;
};

// Anonymous players share one name, so their avatar comes from the id.
export const avatarSeed = ({ isAuthorized, name, userId }: Profile) =>
  isAuthorized ? name : String(userId);

const fromUserGame = (g: UserGameItem): GameRow => ({
  id: g.id,
  date: g.date,
  time: g.cnf.time,
  inc: g.cnf.inc,
  bet: g.bet,
  ratingChange: g.ratingChange,
  sidepick: g.sidepick,
  ...(g.result.winner
    ? { winner: g.result.winner, looser: g.result.looser }
    : {}),
});

const fromAnonGame = (g: AnonGame): GameRow => ({
  id: g.id,
  time: g.cnf.time,
  inc: g.cnf.inc,
  sidepick: g.sidepick,
  ...('winner' in g.result
    ? { winner: g.result.winner, looser: g.result.looser }
    : {}),
});

export const toProfile = (
  user: UserProfileResponse,
  games: Partial<UserGamesResponse>,
  history: Partial<PaymentHistoryResponse>,
): Profile => ({
  userId: user.id,
  name: user.name,
  balance: user.balance,
  winningBalance: user.winningBalance,
  createdAt: user.createdAt,
  isAuthorized: true,
  wins: games.wins ?? 0,
  looses: games.looses ?? 0,
  draws: games.draws ?? 0,
  rating: user.ratedGames ? (user.rating ?? null) : null,
  games: (games.games ?? []).map(fromUserGame),
  invoices: (history.invoices ?? []).map(({ id, topUpAmount, date }) => ({
    id,
    topUpAmount,
    date,
  })),
});

export const anonProfile = (userId: number, games: AnonGame[]): Profile => {
  const rows = games.map(fromAnonGame);
  const wins = rows.filter((g) => g.winner?.userId === userId).length;
  const draws = rows.filter((g) => !g.winner).length;
  return {
    userId,
    name: 'Anonymous',
    balance: 0,
    winningBalance: 0,
    createdAt: '',
    isAuthorized: false,
    wins,
    draws,
    looses: rows.length - wins - draws,
    games: rows,
    invoices: [],
    rating: null,
  };
};
