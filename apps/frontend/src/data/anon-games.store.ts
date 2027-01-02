import type { DrawGame, GameWithWinner, PlayerInfo } from '@chess/contract';

const KEY = 'anon-games';

export type AnonGame = {
  id: number;
  key: number;
  cnf: { inc: number; time: number };
  sidepick: string;
  result:
    | { winner: PlayerInfo; looser: PlayerInfo }
    | { pl1: PlayerInfo; pl2: PlayerInfo };
};

const toAnonGame = (g: DrawGame | GameWithWinner): AnonGame => ({
  id: g.id,
  key: g.id,
  cnf: {
    inc: Math.floor(g.config.timeIncrement / 1000),
    time: Math.floor(g.config.time / (1000 * 60)),
  },
  sidepick: g.config.side,
  result:
    'winner' in g
      ? { winner: g.winner, looser: g.looser }
      : { pl1: g.pl1, pl2: g.pl2 },
});

export class AnonGamesStore {
  list(): AnonGame[] {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  add(game: DrawGame | GameWithWinner) {
    // Every open tab adds the same game.
    const others = this.list().filter(({ id }) => id !== game.id);
    localStorage.setItem(KEY, JSON.stringify([...others, toAnonGame(game)]));
  }

  clear() {
    localStorage.removeItem(KEY);
  }
}
