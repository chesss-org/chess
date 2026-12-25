import { IsEnum, IsInt, IsNumber, Min } from 'class-validator';
import type { CreateGame } from '@chess/contract';

enum Side {
  White = 'w',
  Black = 'b',
  Random = 'rand',
}

export class CreateGameDto implements CreateGame {
  @IsEnum(Side)
  side: 'w' | 'b' | 'rand';

  @IsNumber()
  time: number;

  @IsNumber()
  timeIncrement: number;

  @IsInt()
  @Min(0)
  bet: number;
}
