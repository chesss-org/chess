import type { Side } from '@chess/contract';

const KEY = 'computer-game';

export type ComputerGame = { level: string; side: Side; moves: string[] };

// The running game against the computer, so a reload does not lose it.
export class ComputerGameStore {
  get(): ComputerGame | null {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? 'null');
    } catch {
      return null;
    }
  }

  save(game: ComputerGame) {
    localStorage.setItem(KEY, JSON.stringify(game));
  }

  clear() {
    localStorage.removeItem(KEY);
  }
}
