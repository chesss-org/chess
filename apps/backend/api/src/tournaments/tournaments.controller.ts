import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Request,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { CacheTTL } from '@nestjs/cache-manager';
import type { TournamentResponse, TournamentsResponse } from '@chess/contract';
import { AuthGuard } from '../auth';
import { CreateTournamentDto } from './dto';
import { TournamentsCacheInterceptor } from './tournaments-cache.interceptor';
import { TournamentsService } from './tournaments.service';

// Every open tournament page asks again every 5 s, so all of them share one answer.
@UseInterceptors(TournamentsCacheInterceptor)
@CacheTTL(2000)
@Controller('tournaments')
export class TournamentsController {
  constructor(private readonly service: TournamentsService) {}

  @Get('')
  list(): Promise<TournamentsResponse> {
    return this.service.list();
  }

  @Get('/:id')
  get(@Param('id', ParseIntPipe) id: number): Promise<TournamentResponse> {
    return this.service.get(id);
  }

  @Post('')
  @UseGuards(AuthGuard)
  create(
    @Request() { user },
    @Body() tournament: CreateTournamentDto,
  ): Promise<TournamentResponse> {
    return this.service.create(user.id, tournament);
  }

  @Post('/:id/players')
  @UseGuards(AuthGuard)
  join(
    @Request() { user },
    @Param('id', ParseIntPipe) id: number,
  ): Promise<TournamentResponse> {
    return this.service.join(id, user.id);
  }
}
