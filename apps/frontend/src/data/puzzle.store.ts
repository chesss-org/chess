const KEY = 'puzzle';

// `best` is missing in progress saved by an older version.
export type PuzzleProgress = { day: number; streak: number; best?: number };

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
