import { ShahData } from '@chess/contract';
import { Figures, Figure, Cell, FiguresSet, GameStateSnapshot } from '..';

export class GameState {
  blackBoard: Figures;
  whiteBoard: Figures;
  shahData: null | ShahData;
  castlingRooks: FiguresSet;
  enPassantCell: null | Cell;

  sideToTurn: 'w' | 'b';

  constructor(white: Figures, black: Figures) {
    this.blackBoard = black;
    this.whiteBoard = white;
    this.sideToTurn = 'w';
    this.castlingRooks = { w: new Set(['R1', 'R2']), b: new Set(['R1', 'R2']) };
    this.enPassantCell = null;
    this.shahData = null;
  }

  public updateBoard(figure: Figure, cell: Cell): void {
    if (this.sideToTurn === 'w') {
      this.whiteBoard.set(figure, cell);
    } else {
      this.blackBoard.set(figure, cell);
    }
  }

  public getBlack(): Figures {
    return new Map(this.blackBoard);
  }
  public getWhite(): Figures {
    return new Map(this.whiteBoard);
  }
  get state() {
    return { w: this.getWhite(), b: this.getBlack() };
  }
  get side() {
    return this.sideToTurn;
  }
  setNextTurnSide() {
    this.sideToTurn = this.sideToTurn === 'w' ? 'b' : 'w';
  }
  set turnSide(side: 'w' | 'b') {
    this.sideToTurn = side;
  }
  get shah() {
    return this.shahData ? { ...this.shahData } : null;
  }

  public removeFigure(side: 'w' | 'b', figure: Figure): void {
    const board = side === 'w' ? this.whiteBoard : this.blackBoard;
    board.delete(figure);
    this.castlingRooks[side].delete(figure);
  }
  public forbidCastling(figure: Figure): void {
    const rooks = this.castlingRooks[this.sideToTurn];
    if (figure === 'Kn') rooks.clear();
    else rooks.delete(figure);
  }

  public toSnapshot(): GameStateSnapshot {
    return {
      white: [...this.whiteBoard.entries()],
      black: [...this.blackBoard.entries()],
      sideToTurn: this.sideToTurn,
      shahData: this.shahData,
      // Unused, but pods of the previous version still read them in a rollout
      possibleShahes: { w: [], b: [] },
      strikeAroundKn: { w: [], b: [] },
      castlingRooks: {
        w: [...this.castlingRooks.w],
        b: [...this.castlingRooks.b],
      },
      enPassantCell: this.enPassantCell,
    };
  }

  public static fromSnapshot(snapshot: GameStateSnapshot): GameState {
    const state = new GameState(
      new Map(snapshot.white),
      new Map(snapshot.black),
    );
    state.sideToTurn = snapshot.sideToTurn;
    state.shahData = snapshot.shahData;
    // Older snapshots don't say whether a rook has moved, so no castling there
    state.castlingRooks = {
      w: new Set(snapshot.castlingRooks?.w),
      b: new Set(snapshot.castlingRooks?.b),
    };
    state.enPassantCell = snapshot.enPassantCell ?? null;
    return state;
  }
}
