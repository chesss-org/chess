import type { Side } from '@chess/contract';

export type ReplayPiece = {
  id: string;
  // Class of the sprite: K is the knight, Kn the king.
  figure: string;
  side: Side;
  cell: string;
};

export type Replay = { moves: string[]; notation: string[] };

const BACK_RANK = ['R', 'K', 'B', 'Q', 'Kn', 'B', 'K', 'R'];
const FILES = 'abcdefgh';

const START: ReplayPiece[] = [...FILES].flatMap((file, i) => [
  { id: `w${file}1`, figure: BACK_RANK[i], side: 'w', cell: `${file}1` },
  { id: `w${file}2`, figure: 'pawn', side: 'w', cell: `${file}2` },
  { id: `b${file}7`, figure: 'pawn', side: 'b', cell: `${file}7` },
  { id: `b${file}8`, figure: BACK_RANK[i], side: 'b', cell: `${file}8` },
]);

const ROOK_ON_CASTLING: Record<string, string> = {
  e1g1: 'h1f1',
  e1c1: 'a1d1',
  e8g8: 'h8f8',
  e8c8: 'a8d8',
};

const move = (pieces: ReplayPiece[], uci: string): ReplayPiece[] => {
  const [from, to] = [uci.slice(0, 2), uci.slice(2)];
  return pieces
    .filter((p) => p.cell !== to)
    .map((p) => (p.cell === from ? { ...p, cell: to } : p));
};

// Replays known games: moves are not checked, en passant and promotion are not supported.
export const position = (moves: string[]): ReplayPiece[] =>
  moves.reduce((pieces, uci) => {
    const isKing = pieces.some(
      (p) => p.figure === 'Kn' && p.cell === uci.slice(0, 2),
    );
    const rook = isKing ? ROOK_ON_CASTLING[uci] : undefined;
    const next = move(pieces, uci);
    return rook ? move(next, rook) : next;
  }, START);

// Pairs of a square move and its notation, such as "e2e4:e4".
const replay = (text: string): Replay => {
  const pairs = text.split(' ').map((pair) => pair.split(':'));
  return {
    moves: pairs.map(([uci]) => uci),
    notation: pairs.map(([, name]) => name),
  };
};

export const moveLabel = (notation: string[], count: number) => {
  if (count === 0) return 'Start';
  const dots = count % 2 === 1 ? '.' : '...';
  return `${Math.ceil(count / 2)}${dots} ${notation[count - 1]}`;
};

export const OPERA_GAME = replay(
  'e2e4:e4 e7e5:e5 g1f3:Nf3 d7d6:d6 d2d4:d4 c8g4:Bg4 d4e5:dxe5 g4f3:Bxf3 d1f3:Qxf3 d6e5:dxe5 f1c4:Bc4 g8f6:Nf6 f3b3:Qb3 d8e7:Qe7 b1c3:Nc3 c7c6:c6 c1g5:Bg5 b7b5:b5 c3b5:Nxb5 c6b5:cxb5 c4b5:Bxb5+ b8d7:Nbd7 e1c1:O-O-O a8d8:Rd8 d1d7:Rxd7 d8d7:Rxd7 h1d1:Rd1 e7e6:Qe6 b5d7:Bxd7+ f6d7:Nxd7 b3b8:Qb8+ d7b8:Nxb8 d1d8:Rd8#',
);

export type Opening = {
  name: string;
  line: string;
  idea: string;
  moves: string[];
};

export const OPENINGS: Opening[] = [
  {
    name: 'Italian Game',
    line: '1. e4 e5 2. Nf3 Nc6 3. Bc4',
    idea: 'Aim the bishop at f7, the weakest square next to the king.',
    moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'],
  },
  {
    name: 'Sicilian Defence',
    line: '1. e4 c5',
    idea: 'Black fights for the centre from the side and plays to win.',
    moves: ['e2e4', 'c7c5'],
  },
  {
    name: "Queen's Gambit",
    line: '1. d4 d5 2. c4',
    idea: 'Offer a wing pawn to pull a black pawn out of the centre.',
    moves: ['d2d4', 'd7d5', 'c2c4'],
  },
  {
    name: "King's Indian",
    line: '1. d4 Nf6 2. c4 g6 3. Nc3 Bg7',
    idea: 'Let White take the centre first, then strike back at it.',
    moves: ['d2d4', 'g8f6', 'c2c4', 'g7g6', 'b1c3', 'f8g7'],
  },
];
