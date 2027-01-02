import { IsInt, Max, Min } from 'class-validator';
import type { CreateTournamentRequest } from '@chess/contract';

export class CreateTournamentDto implements CreateTournamentRequest {
  @IsInt()
  @Min(30_000)
  @Max(900_000)
  time: number;

  @IsInt()
  @Min(0)
  @Max(60_000)
  timeIncrement: number;

  @IsInt()
  @Min(1)
  @Max(24 * 60)
  startsInMinutes: number;

  @IsInt()
  @Min(10)
  @Max(4 * 60)
  minutes: number;
}
