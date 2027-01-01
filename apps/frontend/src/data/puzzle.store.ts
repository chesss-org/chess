const KEY = 'puzzle';

export type PuzzleProgress = { day: number; streak: number };

export class PuzzleStore {
  get(): PuzzleProgress | null {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? 'null');
    } catch {
      return null;
    }
  }

  save(progress: PuzzleProgress) {
    localStorage.setItem(KEY, JSON.stringify(progress));
  }
}
