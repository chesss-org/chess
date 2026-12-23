import { ConflictException } from '@nestjs/common';
import {
  Figures,
  FiguresCellState,
  Cell,
  Figure,
  Board,
  CellUpdate,
  GameStateSnapshot,
} from '..';
import { GameState } from './game-state.entity';
import {
  CastlingData,
  CompletedMove,
  PromotionPiece,
  StrikedData,
} from '@chess/contract';

const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const CELLS: Cell[] = LETTERS.flatMap((letter) =>
  [1, 2, 3, 4, 5, 6, 7, 8].map((num) => `${letter}${num}`),
);

export class GameProcess {
  store: GameState;
  Letters: string[];

  // R rook, K knight, B bishop, Q queen, Kn king.
  public initBoard(): FiguresCellState {
    const black = {
      pawn1: 'a7',
      pawn2: 'b7',
      pawn3: 'c7',
      pawn4: 'd7',
      pawn5: 'e7',
      pawn6: 'f7',
      pawn7: 'g7',
      pawn8: 'h7',
      R1: 'a8',
      B1: 'c8',
      K1: 'b8',
      Q: 'd8',
      Kn: 'e8',
      K2: 'g8',
      B2: 'f8',
      R2: 'h8',
    };
    const white = {
      pawn1: 'a2',
      pawn2: 'b2',
      pawn3: 'c2',
      pawn4: 'd2',
      pawn5: 'e2',
      pawn6: 'f2',
      pawn7: 'g2',
      pawn8: 'h2',
      R1: 'a1',
      B1: 'c1',
      K1: 'b1',
      Q: 'd1',
      Kn: 'e1',
      K2: 'g1',
      B2: 'f1',
      R2: 'h1',
    };
    return {
      white: new Map(Object.entries(white)),
      black: new Map(Object.entries(black)),
    };
  }

  public get state(): FiguresCellState {
    return {
      white: this.store.getWhite(),
      black: this.store.getBlack(),
    };
  }
  public get turnSide(): 'w' | 'b' {
    return this.store.side;
  }

  public getBoard(side = this.store.side): Board {
    const { w, b } = this.store.state;

    return side === 'w'
      ? {
          board: w,
          opponent: b,
        }
      : { board: b, opponent: w };
  }

  public set moveSide(side: 'w' | 'b') {
    this.store.turnSide = side;
  }

  public removeFigure(turnSide: 'w' | 'b', figure: Figure): void {
    this.store.removeFigure(turnSide, figure);
  }

  public updateBoard(figure: Figure, cell: Cell): void {
    this.store.updateBoard(figure, cell);
  }

  public getOpponentSide(side = this.store.side): 'w' | 'b' {
    return side === 'w' ? 'b' : 'w';
  }

  constructor() {
    const { white, black } = this.initBoard();
    this.store = new GameState(white, black);
    this.Letters = LETTERS;
  }

  public static fromSnapshot(snapshot: GameStateSnapshot): GameProcess {
    const process = new GameProcess();
    process.store = GameState.fromSnapshot(snapshot);
    return process;
  }
  public findNextLetter(center: string): string[] {
    const result = [];
    for (let i = 0; i < this.Letters.length; i++) {
      if (this.Letters[i] === center) {
        if (this.Letters[i - 1]) {
          result.push(this.Letters[i - 1]);
        }
        if (this.Letters[i + 1]) {
          result.push(this.Letters[i + 1]);
        }
      }
    }
    return result;
  }
  public checkIsCellEmpty(board: Board, newCell: string): boolean {
    if (!CELLS.includes(newCell)) return false;
    for (const [figure] of board.board) {
      if (board.board.get(figure) === newCell) return false;
    }
    for (const [figure] of board.opponent) {
      if (board.opponent.get(figure) === newCell) return false;
    }
    return true;
  }
  public isEnemyInCell(opponent: Figures, cell: Cell): boolean {
    for (const [figure] of opponent) {
      if (opponent.get(figure) === cell) return true;
    }
    return false;
  }
  public getEmptyCellsAroundKn(board: Board, knCell: Cell): Cell[] {
    return this.getCellsAround(knCell).filter((cell: Cell) => {
      return (
        this.checkIsCellEmpty(board, cell) ||
        this.isEnemyInCell(board.opponent, cell)
      );
    });
  }
  public getCellsAround(center: Cell): Cell[] {
    const [letter, number] = center;
    const [leftLetter, rightLetter] = this.findNextLetter(letter);
    const nextNum = parseInt(number, 10) + 1;
    const prevNum = parseInt(number, 10) - 1;
    const result: Cell[] = [
      `${letter}${nextNum}`,
      `${letter}${prevNum}`,
      `${rightLetter}${nextNum}`,
      `${rightLetter}${prevNum}`,
      `${leftLetter}${nextNum}`,
      `${leftLetter}${prevNum}`,
      `${leftLetter}${number}`,
      `${rightLetter}${number}`,
    ];
    return result.filter(
      (cell) =>
        parseInt(cell[1]) <= 8 && parseInt(cell[1]) >= 1 && cell.length === 2,
    );
  }
  public getEmptyCellsBetween(knCell: Cell, cell: Cell) {
    const num1 = parseInt(cell[1]);
    const num2 = parseInt(knCell[1]);
    const index1 = this.Letters.findIndex((lett) => lett === cell[0]);
    const index2 = this.Letters.findIndex((lett) => lett === knCell[0]);
    const possibleMoves: string[] = [];

    const letterDistance = Math.abs(index1 - index2);
    const numDistance = Math.abs(num1 - num2);
    const isOnLine =
      letterDistance === 0 ||
      numDistance === 0 ||
      letterDistance === numDistance;
    // A knight attacks off the line: walking towards the king would never end
    if (!isOnLine) return possibleMoves;

    let indexChange = 0;
    if (index2 > index1) {
      indexChange = 1;
    } else if (index2 < index1) {
      indexChange = -1;
    }
    let numChange = 0;
    if (num2 > num1) {
      numChange = 1;
    } else if (num2 < num1) {
      numChange = -1;
    }

    for (
      let i = index1 + indexChange, nextNum = num1 + numChange;
      i !== index2 || nextNum !== num2;
      i += indexChange, nextNum += numChange
    ) {
      possibleMoves.push(`${this.Letters[i]}${nextNum}`);
    }
    return possibleMoves;
  }

  public canRockMove(board: Board, cells: CellUpdate): boolean {
    const { newCell, prevCell } = cells;
    const [prevLetter, num] = prevCell;
    const prevNum = parseInt(num, 10);
    for (let i = prevNum + 1; i < 9; i++) {
      const cell = `${prevLetter}${i}`;
      const isCellEmpty = this.checkIsCellEmpty(board, cell);
      const isEnemyInCell = this.isEnemyInCell(board.opponent, cell);
      const isCellFound = newCell === cell;

      if (isCellFound) {
        return isCellEmpty || isEnemyInCell;
      }
      if (!isCellEmpty) break;
    }
    for (let i = prevNum - 1; i > 0; i--) {
      const cell = `${prevLetter}${i}`;
      const isCellEmpty = this.checkIsCellEmpty(board, cell);
      const isEnemyInCell = this.isEnemyInCell(board.opponent, cell);
      const isCellFound = newCell === cell;

      if (isCellFound) {
        return isCellEmpty || isEnemyInCell;
      }
      if (!isCellEmpty) break;
    }

    const letterIndex = this.Letters.findIndex((lett) => lett === prevLetter);
    for (let i = letterIndex + 1; i < this.Letters.length; i++) {
      const cell = `${this.Letters[i]}${prevNum}`;
      const isCellEmpty = this.checkIsCellEmpty(board, cell);
      const isEnemyInCell = this.isEnemyInCell(board.opponent, cell);
      const isCellFound = newCell === cell;

      if (isCellFound) {
        return isCellEmpty || isEnemyInCell;
      }
      if (!isCellEmpty) break;
    }
    for (let i = letterIndex - 1; i >= 0; i--) {
      const cell = `${this.Letters[i]}${prevNum}`;
      const isCellEmpty = this.checkIsCellEmpty(board, cell);
      const isEnemyInCell = this.isEnemyInCell(board.opponent, cell);
      const isCellFound = newCell === cell;

      if (isCellFound) {
        return isCellEmpty || isEnemyInCell;
      }
      if (!isCellEmpty) break;
    }
    return false;
  }
  public canPawnMove(
    board: Board,
    { newCell, prevCell }: CellUpdate,
    side = this.store.side,
  ): boolean {
    const sideToMove = side === 'w' ? 1 : -1;
    const canStrike =
      this.isEnemyInCell(board.opponent, newCell) ||
      newCell === this.store.enPassantCell;

    const [prevLetter, prevNumber] = prevCell;
    const prevNum = parseInt(prevNumber, 10);
    const nextLetters = this.findNextLetter(prevLetter);
    const possibleNextNum = prevNum + sideToMove;

    const possibleNextCell = `${prevLetter}${possibleNextNum}`;
    const possibleNextDiagonalCell1 = `${nextLetters[0]}${possibleNextNum}`;
    const possibleNextDiagonalCell2 = `${nextLetters[1]}${possibleNextNum}`;

    if (possibleNextCell === newCell && this.checkIsCellEmpty(board, newCell)) {
      return true;
    }
    if (possibleNextDiagonalCell1 === newCell && canStrike) return true;
    if (possibleNextDiagonalCell2 === newCell && canStrike) return true;

    let cell;
    let pathCell;
    if (side === 'w' && prevNum === 2) {
      cell = `${prevLetter}${prevNum + 2}`;
      pathCell = `${prevLetter}${prevNum + 1}`;
    } else if (side === 'b' && prevNum === 7) {
      cell = `${prevLetter}${prevNum - 2}`;
      pathCell = `${prevLetter}${prevNum - 1}`;
    }

    return (
      newCell === cell &&
      this.checkIsCellEmpty(board, cell) &&
      this.checkIsCellEmpty(board, pathCell)
    );
  }
  public canQueenMove(board: Board, cells: CellUpdate): boolean {
    return this.canBishopMove(board, cells) || this.canRockMove(board, cells);
  }
  public canKnMove(board: Board, { prevCell, newCell }: CellUpdate): boolean {
    const possibleMoves = this.getEmptyCellsAroundKn(board, prevCell);
    for (const cell of possibleMoves) {
      if (cell === newCell) return true;
    }
    return false;
  }
  public canKnightMove(
    board: Board,
    { newCell, prevCell }: CellUpdate,
  ): boolean {
    const letterDistance = Math.abs(
      this.Letters.indexOf(newCell[0]) - this.Letters.indexOf(prevCell[0]),
    );
    const numDistance = Math.abs(parseInt(newCell[1]) - parseInt(prevCell[1]));
    return (
      letterDistance * numDistance === 2 &&
      (this.isEnemyInCell(board.opponent, newCell) ||
        this.checkIsCellEmpty(board, newCell))
    );
  }
  public canBishopMove(board: Board, cells: CellUpdate): boolean {
    const { newCell, prevCell } = cells;
    const [prevLetter, num] = prevCell;
    const prevNum = parseInt(num, 10);
    const letterIndex = this.Letters.findIndex((lett) => lett === prevLetter);

    for (
      let i = letterIndex + 1, nextNum = prevNum + 1;
      i < this.Letters.length;
      i++, nextNum++
    ) {
      if (nextNum > 8) break;
      const cell = `${this.Letters[i]}${nextNum}`;
      const isCellEmpty = this.checkIsCellEmpty(board, cell);
      const isEnemyInCell = this.isEnemyInCell(board.opponent, cell);
      const isCellFound = newCell === cell;

      if (isCellFound) {
        return isCellEmpty || isEnemyInCell;
      }
      if (!isCellEmpty) break;
    }
    for (
      let i = letterIndex - 1, nextNum = prevNum - 1;
      i >= 0;
      i--, nextNum--
    ) {
      if (nextNum <= 0) break;
      const cell = `${this.Letters[i]}${nextNum}`;
      const isCellEmpty = this.checkIsCellEmpty(board, cell);
      const isEnemyInCell = this.isEnemyInCell(board.opponent, cell);
      const isCellFound = newCell === cell;

      if (isCellFound) {
        return isCellEmpty || isEnemyInCell;
      }
      if (!isCellEmpty) break;
    }
    for (
      let i = letterIndex + 1, nextNum = prevNum - 1;
      i < this.Letters.length;
      i++, nextNum--
    ) {
      if (nextNum <= 0) break;
      const cell = `${this.Letters[i]}${nextNum}`;
      const isCellEmpty = this.checkIsCellEmpty(board, cell);
      const isEnemyInCell = this.isEnemyInCell(board.opponent, cell);
      const isCellFound = newCell === cell;

      if (isCellFound) {
        return isCellEmpty || isEnemyInCell;
      }
      if (!isCellEmpty) break;
    }
    for (
      let i = letterIndex - 1, nextNum = prevNum + 1;
      i >= 0;
      i--, nextNum++
    ) {
      if (nextNum <= 0) break;
      const cell = `${this.Letters[i]}${nextNum}`;
      const isCellEmpty = this.checkIsCellEmpty(board, cell);
      const isEnemyInCell = this.isEnemyInCell(board.opponent, cell);
      const isCellFound = newCell === cell;

      if (isCellFound) {
        return isCellEmpty || isEnemyInCell;
      }
      if (!isCellEmpty) break;
    }
    return false;
  }

  public verifyFigureMove(
    figures: Figures,
    enemyFigures: Figures,
    figure: Figure,
    cell: Cell,
    side = this.store.side,
  ): boolean {
    const board: Board = {
      board: figures,
      opponent: enemyFigures,
    };
    const cells: CellUpdate = {
      prevCell: figures.get(figure),
      newCell: cell,
    };
    if (/pawn/.test(figure)) {
      return this.canPawnMove(board, cells, side);
    } else if (/R/.test(figure)) {
      return this.canRockMove(board, cells);
    } else if (/Kn/.test(figure)) {
      return this.canKnMove(board, cells);
    } else if (/B/.test(figure)) {
      return this.canBishopMove(board, cells);
    } else if (/Q/.test(figure)) {
      return this.canQueenMove(board, cells);
    } else if (/K/.test(figure)) {
      return this.canKnightMove(board, cells);
    }
  }

  public getStrike(
    figure: Figure,
    cell: Cell,
    side = this.store.side,
  ): null | StrikedData {
    const { board, opponent } = this.getBoard(side);
    const isEnPassant =
      /pawn/.test(figure) && cell === this.store.enPassantCell;
    const strikedCell = isEnPassant
      ? `${cell[0]}${board.get(figure)[1]}`
      : cell;

    for (const [enemy, enemyCell] of opponent) {
      if (enemyCell === strikedCell) {
        return {
          strikedSide: this.getOpponentSide(side),
          cell: strikedCell,
          figure: enemy,
        };
      }
    }
    return null;
  }

  private findShahFigure(
    { board, opponent }: Board,
    side: 'w' | 'b',
  ): Figure | undefined {
    const enemySide = this.getOpponentSide(side);
    return [...opponent.keys()].find((figure) =>
      this.verifyFigureMove(
        opponent,
        board,
        figure,
        board.get('Kn'),
        enemySide,
      ),
    );
  }

  public isShahAfterMove(
    figure: Figure,
    cell: Cell,
    side = this.store.side,
  ): boolean {
    const strike = this.getStrike(figure, cell, side);
    const { board, opponent } = this.getBoard(side);
    if (strike) opponent.delete(strike.figure);
    board.set(figure, cell);
    return !!this.findShahFigure({ board, opponent }, side);
  }

  // Castling is left out: when it is possible, the rook can move as well
  public hasLegalMove(side: 'w' | 'b'): boolean {
    const { board, opponent } = this.getBoard(side);
    return [...board.keys()].some((figure) =>
      CELLS.some(
        (cell) =>
          this.verifyFigureMove(board, opponent, figure, cell, side) &&
          !this.isShahAfterMove(figure, cell, side),
      ),
    );
  }

  public getCastling(figure: Figure, cell: Cell): null | CastlingData {
    if (figure !== 'Kn' || this.store.shah) return null;

    const side = this.store.side;
    const num = side === 'w' ? 1 : 8;
    const castlings: Record<Cell, CastlingData> = {
      [`c${num}`]: { figure: 'R1', from: `a${num}`, to: `d${num}` },
      [`g${num}`]: { figure: 'R2', from: `h${num}`, to: `f${num}` },
    };
    const castling = castlings[cell];
    if (!castling) return null;
    if (!this.store.castlingRooks[side].has(castling.figure)) return null;

    const board = this.getBoard();
    const isPathEmpty = this.getEmptyCellsBetween(
      `e${num}`,
      castling.from,
    ).every((pathCell) => this.checkIsCellEmpty(board, pathCell));
    // The king passes over the cell where the rook lands
    if (!isPathEmpty || this.isShahAfterMove('Kn', castling.to)) return null;
    return castling;
  }

  private promote(
    pawn: Figure,
    cell: Cell,
    piece: PromotionPiece,
  ): null | Figure {
    if (!/pawn/.test(pawn) || !/[18]/.test(cell[1])) return null;
    // Ids 1 and 2 belong to the initial figures
    const figure = `${piece}${parseInt(pawn.slice(4)) + 2}`;
    this.removeFigure(this.store.side, pawn);
    this.updateBoard(figure, cell);
    return figure;
  }

  private getEnPassantCell(
    figure: Figure,
    { prevCell, newCell }: CellUpdate,
  ): null | Cell {
    const [from, to] = [parseInt(prevCell[1]), parseInt(newCell[1])];
    const isDoubleStep = /pawn/.test(figure) && Math.abs(to - from) === 2;
    return isDoubleStep ? `${newCell[0]}${(from + to) / 2}` : null;
  }

  public makeTurn(
    figure: Figure,
    cell: Cell,
    promotion: PromotionPiece = 'Q',
  ): CompletedMove {
    const { board, opponent } = this.getBoard();
    const castling = this.getCastling(figure, cell);
    if (!castling && !this.verifyFigureMove(board, opponent, figure, cell)) {
      throw new ConflictException("Can't move this figure in cell");
    }
    if (this.isShahAfterMove(figure, cell)) {
      throw new ConflictException(
        this.store.shah ? 'Stil shah!' : 'Shah appears after this move',
      );
    }

    const strike = this.getStrike(figure, cell);
    if (strike) this.removeFigure(strike.strikedSide, strike.figure);
    this.updateBoard(figure, cell);
    if (castling) this.updateBoard(castling.figure, castling.to);
    const promotedTo = this.promote(figure, cell, promotion);

    this.store.forbidCastling(figure);
    this.store.enPassantCell = this.getEnPassantCell(figure, {
      prevCell: board.get(figure),
      newCell: cell,
    });

    return { strike, castling, promotedTo, ...this.updateShah() };
  }

  private updateShah(): Pick<CompletedMove, 'shah' | 'mate' | 'stalemate'> {
    const side = this.getOpponentSide();
    const byFigure = this.findShahFigure(this.getBoard(side), side);
    const canMove = this.hasLegalMove(side);

    this.store.shahData = byFigure ? { shachedSide: side, byFigure } : null;
    return {
      shah: this.store.shah,
      mate: byFigure && !canMove ? { matedSide: side, byFigure } : null,
      stalemate: !byFigure && !canMove,
    };
  }
}
