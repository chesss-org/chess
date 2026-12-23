import { ConflictException } from '@nestjs/common';
import type { Cell, Figure } from '../../src/domain/game/entities/game';
import { GameProcess } from '../../src/domain/game/entities/game/process/game-process.entity';
import { GameState } from '../../src/domain/game/entities/game/process/game-state.entity';

type Pieces = Record<Figure, Cell>;

const position = (white: Pieces, black: Pieces, side: 'w' | 'b' = 'w') => {
  const process = new GameProcess();
  process.store = new GameState(
    new Map(Object.entries(white)),
    new Map(Object.entries(black)),
  );
  process.store.turnSide = side;
  return process;
};

const play = (process: GameProcess, ...moves: [Figure, Cell][]) => {
  const results = moves.map(([figure, cell]) => {
    const result = process.makeTurn(figure, cell);
    process.store.setNextTurnSide();
    return result;
  });
  return results.at(-1);
};

const illegal = new ConflictException("Can't move this figure in cell");

describe('Game rules (unit)', () => {
  describe('castling', () => {
    const white = { Kn: 'e1', R1: 'a1', R2: 'h1' };
    const black = { Kn: 'e8', R1: 'a8', R2: 'h8' };

    test.each([
      ['w', 'g1', { figure: 'R2', from: 'h1', to: 'f1' }],
      ['w', 'c1', { figure: 'R1', from: 'a1', to: 'd1' }],
      ['b', 'g8', { figure: 'R2', from: 'h8', to: 'f8' }],
      ['b', 'c8', { figure: 'R1', from: 'a8', to: 'd8' }],
    ] as const)('%s king to %s should move the rook', (side, cell, rook) => {
      const process = position(white, black, side);
      expect(process.makeTurn('Kn', cell).castling).toStrictEqual(rook);
      const { board } = process.getBoard();
      expect(board.get('Kn')).toBe(cell);
      expect(board.get(rook.figure)).toBe(rook.to);
    });

    test.each<[string, Pieces, Pieces, [Figure, Cell]]>([
      [
        'a figure is in the way',
        { ...white, B2: 'f1' },
        { Kn: 'e8' },
        ['Kn', 'e7'],
      ],
      ['the king is in check', white, { Kn: 'd8', R1: 'b5' }, ['R1', 'e5']],
      [
        'the king passes a cell attacked by a rook',
        white,
        { Kn: 'e8', R1: 'b5' },
        ['R1', 'f5'],
      ],
      [
        'the king passes a cell attacked by a pawn',
        white,
        { Kn: 'e8', pawn1: 'e3' },
        ['pawn1', 'e2'],
      ],
    ])('should be refused when %s', (_, whites, blacks, blackMove) => {
      const process = position(whites, blacks, 'b');
      play(process, blackMove);
      expect(() => process.makeTurn('Kn', 'g1')).toThrow(illegal);
    });

    it('should be refused when the king ends on an attacked cell', () => {
      const process = position(white, { Kn: 'e8', R1: 'g5' });
      expect(() => process.makeTurn('Kn', 'g1')).toThrow(
        new ConflictException('Shah appears after this move'),
      );
    });
    it('should be allowed when only the rook is attacked', () => {
      const process = position(white, { Kn: 'e8', R1: 'b5' });
      expect(process.makeTurn('Kn', 'c1').castling).toBeTruthy();
    });
    it('should be refused after the king moved and came back', () => {
      const process = position(white, black);
      play(process, ['Kn', 'e2'], ['Kn', 'e7'], ['Kn', 'e1'], ['Kn', 'e8']);
      expect(() => process.makeTurn('Kn', 'g1')).toThrow(illegal);
    });
    it('should be refused only on the side of a moved rook', () => {
      const process = position(white, { Kn: 'e8' });
      play(process, ['R2', 'h2'], ['Kn', 'e7'], ['R2', 'h1'], ['Kn', 'e8']);
      expect(() => process.makeTurn('Kn', 'g1')).toThrow(illegal);
      expect(process.makeTurn('Kn', 'c1').castling).toBeTruthy();
    });
    it('should be refused after the rook was captured', () => {
      const process = position(white, { Kn: 'e8', B1: 'e4' }, 'b');
      play(process, ['B1', 'h1']);
      expect(process.store.castlingRooks.w).toEqual(new Set(['R1']));
    });
  });

  describe('en passant', () => {
    const start = () =>
      position({ Kn: 'e1', pawn5: 'e5' }, { Kn: 'e8', pawn4: 'd7' }, 'b');

    it('should capture the pawn that made a double step', () => {
      const process = start();
      const { strike } = play(process, ['pawn4', 'd5'], ['pawn5', 'd6']);
      expect(strike).toStrictEqual({
        strikedSide: 'b',
        figure: 'pawn4',
        cell: 'd5',
      });
      expect(process.state.black.has('pawn4')).toBe(false);
      expect(process.state.white.get('pawn5')).toBe('d6');
    });
    it('should be possible only on the next move', () => {
      const process = start();
      play(process, ['pawn4', 'd5'], ['Kn', 'e2'], ['Kn', 'e7']);
      expect(() => process.makeTurn('pawn5', 'd6')).toThrow(illegal);
    });
    it('should be refused after two single steps', () => {
      const process = start();
      process.store.whiteBoard.set('pawn5', 'e4');
      play(process, ['pawn4', 'd6'], ['pawn5', 'e5'], ['pawn4', 'd5']);
      expect(() => process.makeTurn('pawn5', 'd6')).toThrow(illegal);
    });
    it('should be refused when it opens the king', () => {
      const process = position(
        { Kn: 'a5', pawn5: 'e5' },
        { Kn: 'e8', pawn4: 'd7', R1: 'h5' },
        'b',
      );
      play(process, ['pawn4', 'd5']);
      expect(() => process.makeTurn('pawn5', 'd6')).toThrow(
        new ConflictException('Shah appears after this move'),
      );
    });
  });

  describe('promotion', () => {
    const start = () =>
      position({ Kn: 'e1', pawn1: 'a7' }, { Kn: 'e6', K1: 'b8' });

    it('should make a queen by default', () => {
      const process = start();
      expect(process.makeTurn('pawn1', 'a8').promotedTo).toBe('Q3');
      expect(process.state.white.has('pawn1')).toBe(false);
      expect(process.state.white.get('Q3')).toBe('a8');
    });
    test.each([
      ['Q', 'Q3'],
      ['R', 'R3'],
      ['B', 'B3'],
      ['K', 'K3'],
    ] as const)('should make the chosen figure %s', (piece, figure) => {
      expect(start().makeTurn('pawn1', 'a8', piece).promotedTo).toBe(figure);
    });
    it('should work with a capture and give check by the new figure', () => {
      const { promotedTo, strike } = start().makeTurn('pawn1', 'b8');
      expect(promotedTo).toBe('Q3');
      expect(strike.figure).toBe('K1');

      const process = position({ Kn: 'e1', pawn1: 'a7' }, { Kn: 'e8' });
      expect(process.makeTurn('pawn1', 'a8').shah).toStrictEqual({
        shachedSide: 'b',
        byFigure: 'Q3',
      });
    });
    it('should not promote before the last rank', () => {
      const process = position({ Kn: 'e1', pawn1: 'a6' }, { Kn: 'e8' });
      expect(process.makeTurn('pawn1', 'a7').promotedTo).toBeNull();
    });
  });

  describe('stalemate and mate', () => {
    it('should report stalemate when there is no legal move and no check', () => {
      const process = position({ Kn: 'c7', Q: 'g5' }, { Kn: 'a8' });
      expect(process.makeTurn('Q', 'b5')).toMatchObject({
        stalemate: false,
      });
      const stale = position({ Kn: 'c7', Q: 'b5' }, { Kn: 'a8' });
      expect(stale.makeTurn('Q', 'b6')).toMatchObject({
        shah: null,
        mate: null,
        stalemate: true,
      });
    });
    it('should not report stalemate while another figure can move', () => {
      const process = position(
        { Kn: 'c7', Q: 'b5' },
        { Kn: 'a8', pawn8: 'h7' },
      );
      expect(process.makeTurn('Q', 'b6').stalemate).toBe(false);
    });
    it('should report stalemate when the last figure is pinned', () => {
      const process = position({ Kn: 'b6', R1: 'h1' }, { Kn: 'a8', B1: 'b8' });
      expect(process.makeTurn('R1', 'h8')).toMatchObject({
        shah: null,
        stalemate: true,
      });
    });
    it("should find the fool's mate", () => {
      const result = play(
        new GameProcess(),
        ['pawn6', 'f3'],
        ['pawn5', 'e5'],
        ['pawn7', 'g4'],
        ['Q', 'h4'],
      );
      expect(result).toMatchObject({
        mate: { matedSide: 'w', byFigure: 'Q' },
        stalemate: false,
      });
    });
    it('should report a discovered check', () => {
      const process = position({ Kn: 'a1', R1: 'e1', B1: 'e4' }, { Kn: 'e8' });
      expect(process.makeTurn('B1', 'b1').shah).toStrictEqual({
        shachedSide: 'b',
        byFigure: 'R1',
      });
    });
    it('should not let the king step into an attacked cell', () => {
      const process = position({ Kn: 'e1' }, { Kn: 'e8', R1: 'd8' });
      expect(() => process.makeTurn('Kn', 'd1')).toThrow(
        new ConflictException('Shah appears after this move'),
      );
    });
  });
});
