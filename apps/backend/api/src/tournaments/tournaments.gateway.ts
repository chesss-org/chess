import { UseFilters, UsePipes, ValidationPipe } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import { Emit } from '@chess/contract';
import type { GameSocket } from '@chess/game-protocol';
import { ClientStore } from '../gateway';
import { WsValidationFilter } from '../infrastructure/socket/ws-validation.filter';
import { TournamentRefDto } from './dto';
import { TournamentsService } from './tournaments.service';

@WebSocketGateway({ namespace: 'game', cors: true, transports: ['websocket'] })
@UsePipes(new ValidationPipe())
@UseFilters(new WsValidationFilter())
export class TournamentsGateway {
  constructor(
    private readonly clients: ClientStore,
    private readonly tournaments: TournamentsService,
  ) {}

  // Pairing takes only players who joined, so there is nothing to check here.
  @SubscribeMessage(Emit.tournamentWait)
  async wait(
    @ConnectedSocket() socket: GameSocket,
    @MessageBody() { tournamentId }: TournamentRefDto,
  ): Promise<void> {
    const client = this.clients.getClient(socket);
    if (client?.authorized) {
      await this.tournaments.wait(tournamentId, client.userId);
    }
  }
}
