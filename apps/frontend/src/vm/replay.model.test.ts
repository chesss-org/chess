import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OPENINGS, OPERA_GAME, moveLabel, position } from './replay.model.ts';

const at = (moves: string[], cell: string) => {
  const piece = position(moves).find((p) => p.cell === cell);
  return piece && `${piece.side} ${piece.figure}`;
};

test('replays the Opera Game to mate', () => {
  const { moves, notation } = OPERA_GAME;
  assert.equal(at(moves, 'd8'), 'w R');
  assert.equal(at(moves, 'e8'), 'b Kn');
  assert.equal(at(moves, 'c1'), 'w Kn');
  assert.equal(position(moves).length, 20);
  assert.equal(moveLabel(notation, moves.length), '17. Rd8#');
  assert.equal(moveLabel(notation, 2), '1... e5');
});

test('castling moves the rook too', () => {
  const upToCastling = OPERA_GAME.moves.slice(0, 23);
  assert.equal(at(upToCastling, 'c1'), 'w Kn');
  assert.equal(at(upToCastling, 'd1'), 'w R');
});

test('every move of a replay starts on a piece of the side to move', () => {
  for (const { moves } of [OPERA_GAME, ...OPENINGS]) {
    moves.forEach((uci, i) => {
      const piece = at(moves.slice(0, i), uci.slice(0, 2));
      assert.equal(piece?.[0], i % 2 === 0 ? 'w' : 'b', uci);
    });
  }
});
