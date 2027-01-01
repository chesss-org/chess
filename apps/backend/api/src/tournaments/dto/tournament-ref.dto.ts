import { IsInt } from 'class-validator';
import type { TournamentRef } from '@chess/contract';

export class TournamentRefDto implements TournamentRef {
  @IsInt()
  tournamentId: number;
}
