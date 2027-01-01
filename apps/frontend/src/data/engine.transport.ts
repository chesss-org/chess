// Stockfish, built for one thread: more threads would need headers that isolate the page.
const SCRIPT = '/engine/stockfish-19-lite-single.js';

export type SearchLimit = {
  depth: number;
  // From 0 to 20, full strength.
  skill?: number;
};
// Moves look like "e2e4" or "e7e8q". The score is in centipawns for the side to move, infinite for a forced mate.
export type SearchResult = { best: string; score: number };

const scoreOf = (line: string) => {
  const match = /score (cp|mate) (-?\d+)/.exec(line);
  if (!match) return undefined;
  const value = Number(match[2]);
  if (match[1] === 'cp') return value;
  return value > 0 ? Infinity : -Infinity;
};

// A chess engine in a worker, so it costs the server nothing and does not block the page.
export class Engine {
  #worker = new Worker(SCRIPT);
  #last: Promise<unknown> = Promise.resolve();

  // Searches run one after another: the engine has one position at a time.
  search(moves: string[], limit: SearchLimit): Promise<SearchResult> {
    const result = this.#last.then(() => this.#search(moves, limit));
    this.#last = result.catch(() => undefined);
    return result;
  }

  close() {
    this.#worker.terminate();
  }

  #search(moves: string[], { depth, skill = 20 }: SearchLimit) {
    return new Promise<SearchResult>((resolve, reject) => {
      let score = 0;
      this.#worker.onerror = () => reject(new Error('The engine has failed'));
      this.#worker.onmessage = ({ data }: MessageEvent<string>) => {
        score = scoreOf(data) ?? score;
        const best = /^bestmove (\S+)/.exec(data)?.[1];
        if (best) resolve({ best, score });
      };
      this.#worker.postMessage(`setoption name Skill Level value ${skill}`);
      this.#worker.postMessage(`position startpos moves ${moves.join(' ')}`);
      this.#worker.postMessage(`go depth ${depth}`);
    });
  }
}
