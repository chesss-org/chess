import type { Cell, PlainBoardState, Side } from '@chess/contract';

// Mates in two, found in engine games with Stockfish 19. In each one the first and the last move are the only ones that work.
// A position in FEN, then your move, the reply and the mate. No castling, en passant or promotion.
const SOURCE: [fen: string, moves: string][] = [
  [
    'r1b1k2r/pppp1ppp/2n5/2b1p3/1P2P2q/P1NB4/2PPNPPn/R1B1QRK1 b',
    'h2g4 b4c5 h4h2',
  ],
  ['r2n1knr/pq5p/3NRp2/2p3pP/1BBP2P1/P7/5K2/7R w', 'e6e8 f8g7 d6f5'],
  ['6k1/4qB2/4p2p/6p1/2p5/Pp6/1P6/K7 b', 'e7f7 a3a4 f7f1'],
  ['2k2b1r/1pp2p1p/p3bP2/8/3Np3/2P3P1/P4P1P/1q3BKR b', 'e6h3 a2a3 b1f1'],
  ['8/6k1/3Q3p/1q6/P5P1/2r4P/5P2/7K b', 'b5f1 h1h2 c3h3'],
  ['3q1rk1/8/p3p1pP/2p2p2/R4P2/1rNPP3/1P2KPQ1/1R6 w', 'g2g6 g8h8 g6g7'],
  ['2b5/4kppR/2n1p1n1/p7/4PP2/1P4P1/2q5/3r1BK1 b', 'c8a6 h7g7 d1f1'],
  ['2kr3r/pp3ppp/3q4/4n3/PbP1N1n1/1PN5/4QPPP/R1B2RK1 b', 'e5f3 g2f3 d6h2'],
  ['r2q1k1r/1pp1b1pp/p3b3/2P2P1Q/1P1p4/3P3P/P1NN2P1/R4RK1 w', 'f5e6 f8g8 h5f7'],
  ['7k/R7/8/3p1p1N/3P1P2/1pP5/6PP/6K1 w', 'h5f6 b3b2 a7h7'],
  ['2rrQ3/kp6/1b1P1p2/1p2p2p/8/5P2/P1q3PP/R6K b', 'c2c1 a1c1 c8c1'],
  ['4R3/5ppk/6p1/1P4q1/4B3/2PQB3/1K3P2/8 w', 'e3g5 f7f5 d3h3'],
  ['3n1k2/1p5p/3Pr3/5p1K/3P1p2/1p5P/r7/3R4 b', 'd8f7 d1a1 e6h6'],
  ['r4n1r/1pq1k1p1/p1b1PN1n/2p3Q1/P2p4/3P4/1PP2PPP/R3R1K1 w', 'f6d5 e7d6 g5e5'],
  ['6k1/2R5/5p2/6p1/4P2P/5BP1/2P5/1rKR4 w', 'c1b1 g5h4 d1d8'],
  ['rr2k3/5pp1/3Q4/2R1P2p/3P4/1P3N2/P3bPPP/R5K1 w', 'c5c7 e2f3 d6e7'],
  ['6k1/p4ppp/8/3p4/8/7Q/Pqr3PP/2R2B1K w', 'h3c8 c2c8 c1c8'],
  ['2r2b1r/pp3kpp/nn6/1P3p2/3P4/P1P2Q2/5P1P/RNB1R2K w', 'f3f5 f7g8 f5e6'],
  ['r1b2k2/1p1p2p1/1p4r1/2P1p1Np/P1BnP3/6q1/5PP1/5RK1 b', 'd4f3 g1h1 g3h2'],
  ['1k6/5R2/1K6/3p1B2/1r1P4/2P1P3/8/8 w', 'c3b4 b8a8 f7f8'],
  ['7r/1kN3pp/3P4/2p5/3pP3/6P1/Q1PBKP1P/7q w', 'a2a6 b7b8 a6a8'],
  ['2k5/1p4pn/2P1bbp1/1qp1B2p/4P3/P3Q2P/8/K6R b', 'f6e5 e3d4 e5d4'],
  ['6k1/8/8/5pp1/8/1R3p2/r4P1P/7K b', 'a2a1 b3b1 a1b1'],
  ['r5k1/pp3ppp/8/1p3b2/1PP5/P6P/1K1R4/R3q3 b', 'e1d2 b2b3 d2c2'],
  ['8/3R2r1/2Q1pk2/5p1p/1P4pP/P3P1P1/8/1R4K1 w', 'c6c3 e6e5 c3c6'],
  ['3r1k1r/p2Qppbp/6p1/qB6/8/2N1BN1P/PP3PP1/3RK2R w', 'd7d8 a5d8 d1d8'],
  ['2k5/2p3pp/pR2r3/1p3QN1/8/2P3BP/PP2qnP1/6K1 b', 'e2e1 g1h2 e1h1'],
  ['r3r1k1/1p3p1p/p1p2qpQ/8/6N1/2PP3P/P4pP1/2KR3R w', 'g4f6 g8h8 h6h7'],
  ['2bR4/2P5/8/p3k3/P7/5pK1/4q3/8 b', 'e2g2 g3h4 g2g4'],
  ['r5k1/5bbp/p4p2/7P/1pp5/2P5/Q2PqB1K/8 b', 'e2f2 h2h1 f7d5'],
];

const KINDS: Record<string, string> = {
  p: 'pawn',
  r: 'R',
  n: 'K',
  b: 'B',
  q: 'Q',
  k: 'Kn',
};
// Free of 1 and 2: the move hints take the rooks R1 and R2 for ones that can castle.
const FIRST_NUMBER = 3;

export type Puzzle = { board: PlainBoardState; side: Side; moves: string[] };

const parse = (fen: string): Pick<Puzzle, 'board' | 'side'> => {
  const [rows, side] = fen.split(' ');
  const board: PlainBoardState = { w: {}, b: {} };
  let number = FIRST_NUMBER;
  rows.split('/').forEach((row, i) => {
    let file = 0;
    for (const char of row) {
      if (/\d/.test(char)) {
        file += Number(char);
        continue;
      }
      const cell: Cell = `${'abcdefgh'[file++]}${8 - i}`;
      const kind = KINDS[char.toLowerCase()];
      const owner = char === char.toLowerCase() ? 'b' : 'w';
      board[owner][cell] = kind === 'Kn' ? kind : `${kind}${number++}`;
    }
  });
  return { board, side: side as Side };
};

const DAY_MS = 24 * 3600 * 1000;

// Counted in UTC, so the puzzle changes for everyone at the same moment.
export const dayOf = (time: number) => Math.floor(time / DAY_MS);

export const puzzleOf = (day: number): Puzzle => {
  const [fen, moves] = SOURCE[day % SOURCE.length];
  return { ...parse(fen), moves: moves.split(' ') };
};

export const PUZZLES = SOURCE.length;
