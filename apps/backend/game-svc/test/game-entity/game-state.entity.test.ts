import { GameState } from '../../src/domain/game/entities/game/process/game-state.entity';
import { boardFabric } from './utils';
import { Cell, Figure } from '../../src/domain/game/entities/game';

describe('GameState (unit)', () => {
  let state: GameState;
  beforeEach(() => {
    const { white, black } = boardFabric();
    state = new GameState(white, black);
  });
  it('constructor', () => {
    expect(state).toBeDefined();
    expect(state.sideToTurn).toEqual('w');
    expect(state.castlingRooks).toStrictEqual({
      w: new Set(['R1', 'R2']),
      b: new Set(['R1', 'R2']),
    });
    expect(state.enPassantCell).toBeNull();
  });
  it('getBlack', () => {
    const bl = state.blackBoard;
    expect(state.getBlack()).not.toBe(bl);
    expect(state.getBlack()).toStrictEqual(bl);
  });
  it('getWhite', () => {
    const bl = state.whiteBoard;
    expect(state.getWhite()).not.toBe(bl);
    expect(state.getWhite()).toStrictEqual(bl);
  });
  it('get state', () => {
    const st = state.state;
    expect(st).toStrictEqual({
      w: state.whiteBoard,
      b: state.blackBoard,
    });
    expect(st.b).not.toBe(state.blackBoard);
    expect(st.w).not.toBe(state.whiteBoard);
  });
  it('get side', () => {
    expect(state.side).toEqual('w');
  });
  it('set turnSide', () => {
    state.turnSide = 'b';
    expect(state.sideToTurn).toEqual('b');
    state.turnSide = 'w';
    expect(state.sideToTurn).toEqual('w');
  });
  it('setNextTurnSide', () => {
    state.setNextTurnSide();
    expect(state.sideToTurn).toEqual('b');
    state.setNextTurnSide();
    expect(state.sideToTurn).toEqual('w');
  });
  it('get shah', () => {
    expect(state.shah).toEqual(null);
    state.shahData = { shachedSide: 'b', byFigure: 'w' };
    expect(state.shah).toStrictEqual({
      shachedSide: 'b',
      byFigure: 'w',
    });
  });
  describe('forbidCastling', () => {
    const cases: [Figure, Figure[]][] = [
      ['Kn', []],
      ['R1', ['R2']],
      ['Q', ['R1', 'R2']],
    ];
    test.each(cases)('after %s moved, rooks left: %p', (figure, rooks) => {
      state.forbidCastling(figure);
      expect(state.castlingRooks.w).toEqual(new Set(rooks));
      expect(state.castlingRooks.b).toEqual(new Set(['R1', 'R2']));
    });
  });
  it('should forbid castling in games saved before it existed', () => {
    const snapshot = state.toSnapshot();
    delete snapshot.castlingRooks;
    delete snapshot.enPassantCell;
    const restored = GameState.fromSnapshot(snapshot);
    expect(restored.castlingRooks).toStrictEqual({
      w: new Set(),
      b: new Set(),
    });
    expect(restored.enPassantCell).toBeNull();
  });
  it('removeFigure', () => {
    state.removeFigure('w', 'B1');
    expect(state.whiteBoard.get('B1')).not.toBeDefined();
  });
  describe('updateBoard', () => {
    const cases = [
      ['w', 'pawn1', 'd4'],
      ['b', 'pawn2', 'f5'],
      ['w', 'pawn1', 'f3'],
      ['w', 'pawn1', 'd3'],
      ['b', 'pawn1', 'g5'],
      ['b', 'pawn1', 'a6'],
      ['w', 'pawn1', 'b6'],
      ['w', 'pawn1', 'd6'],
    ];
    test.each(cases)(
      'for side: %s, figure: %s, cell: %s should update board',
      (side: 'w' | 'b', figure: Figure, cell: Cell) => {
        state.sideToTurn = side;
        state.updateBoard(figure, cell);
        if (side === 'w') expect(state.whiteBoard.get(figure)).toBe(cell);
        else expect(state.blackBoard.get(figure)).toBe(cell);
      },
    );
  });
});
