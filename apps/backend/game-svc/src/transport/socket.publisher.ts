import { Inject, Injectable } from '@nestjs/common';
import { Game as GameEvent, GameEnd, Lobby, Watch } from '@chess/contract';
import { lobbyRoom, room, userRoom, watchRoom } from '@chess/game-protocol';
import type { GameEmitter } from '@chess/game-protocol';
import type { Game, GameDomainEvent } from '../domain/game/entities/game';
import type { GameAdapterI } from '../game/game.adapter.interface';
import { GamePublisher } from '../game/game.publisher';
import { lobbyView } from '../game/game-view.mapper';
import { SOCKET_EMITTER } from './socket-emitter.provider';

@Injectable()
export class SocketEventPublisher extends GamePublisher {
  constructor(
    @Inject(SOCKET_EMITTER) private readonly io: GameEmitter,
    @Inject('GameAdapterI') private readonly adapter: GameAdapterI,
  ) {
    super();
  }

  public publish(game: Game, events: GameDomainEvent[]): void {
    for (const event of events) this.emit(game, event);
  }

  private emit(game: Game, event: GameDomainEvent): void {
    const gameRoom = room(game.id);
    // One publish for players and spectators.
    const everyone = this.io.to(gameRoom).to(watchRoom(game.id));
    switch (event.type) {
      case 'created': {
        this.io.in(userRoom(game.players[0].userId)).socketsJoin(gameRoom);
        if (game.rematch) this.offerRematch(game, true);
        else if (game.inviteKey) {
          this.io
            .to(userRoom(game.players[0].userId))
            .emit(GameEvent.invite, { gameId: game.id, key: game.inviteKey });
        } else this.io.to(lobbyRoom).emit(Lobby.added, lobbyView(game));
        break;
      }
      case 'cancelled':
        if (game.rematch) this.offerRematch(game, false);
        if (!game.config.private) this.unlist(game);
        break;
      case 'started':
        for (const pl of game.players) {
          this.io.in(userRoom(pl.userId)).socketsJoin(gameRoom);
          this.io
            .to(userRoom(pl.userId))
            .emit(
              GameEvent.init,
              this.adapter.initedGameDataDto(pl.userId, game),
            );
        }
        // These were never in the lobby.
        if (!game.config.private && !game.tournamentId) this.unlist(game);
        break;
      case 'moved':
        everyone.emit(GameEvent.boardUpdate, {
          gameId: game.id,
          effect: event.result,
          update: {
            figure: event.figure,
            cell: event.cell,
            prevCell: event.prevCell,
            side: event.side,
          },
          clock: game.clockState(),
        });
        break;
      case 'chatPosted':
        this.io.to(gameRoom).emit(GameEvent.message, {
          ...event.message,
          date: event.message.date.toISOString(),
          gameId: game.id,
        });
        break;
      case 'drawProposed':
        this.io.to(gameRoom).emit(GameEvent.drawPropose, {
          ...game.draw,
          gameId: game.id,
        });
        break;
      case 'drawRejected':
        this.io.to(gameRoom).emit(GameEvent.rejectDraw, {
          ...game.draw,
          gameId: game.id,
        });
        break;
      case 'timeAdded':
        everyone.emit(GameEvent.addTime, {
          ...game.clockState(),
          gameId: game.id,
        });
        break;
      case 'ended':
        this.ended(game, event.reason);
        break;
    }
  }

  private unlist({ id }: Game): void {
    this.io.to(lobbyRoom).emit(Lobby.removed, { gameId: id });
  }

  private offerRematch({ rematch }: Game, offered: boolean): void {
    this.io
      .to(userRoom(rematch.opponentId))
      .emit(GameEvent.rematch, { gameId: rematch.gameId, offered });
  }

  private ended(game: Game, reason: GameEnd): void {
    this.io.to(watchRoom(game.id)).emit(Watch.end, {
      gameId: game.id,
      ...this.adapter.watchResultDto(game),
    });
    if (reason === GameEnd.mate) return;
    if (reason === GameEnd.draw || reason === GameEnd.stalemate) {
      this.io.to(room(game.id)).emit(GameEvent.end, {
        reason,
        game: this.adapter.gameWithDrawDto(game),
      });
      return;
    }
    const dto = this.adapter.gameWithWinnerDto(game);
    this.io
      .to(userRoom(game.winner.userId))
      .emit(GameEvent.end, { winner: true, game: dto, reason });
    this.io
      .to(userRoom(game.looser.userId))
      .emit(GameEvent.end, { winner: false, game: dto, reason });
  }
}
