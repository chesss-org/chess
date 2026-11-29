import { IsInt } from 'class-validator';
import type { GameRef } from '@chess/contract';

export class GameRefBody implements GameRef {
  @IsInt()
  gameId: number;
}
