import { Injectable } from '@nestjs/common';
import { Game as GameEvent } from '@chess/contract';
import type { OpponentPresence, ServerToClientEvents } from '@chess/contract';
import { userRoom, room } from '@chess/game-protocol';
import type { GameNamespace } from '@chess/game-protocol';

export { userRoom };

@Injectable()
export class SocketNotifier {
  private server: GameNamespace;

  public bind(server: GameNamespace): void {
    this.server = server;
  }

  public toGame<E extends keyof ServerToClientEvents>(
    gameId: number,
    event: E,
    ...args: Parameters<ServerToClientEvents[E]>
  ): void {
    this.server.to(room(gameId)).emit(event, ...args);
  }

  public async isOnline(userId: number): Promise<boolean> {
    return (await this.server.in(userRoom(userId)).fetchSockets()).length > 0;
  }

  public opponentDisconnected(
    opponentId: number,
    presence: OpponentPresence,
  ): void {
    this.server
      .to(userRoom(opponentId))
      .emit(GameEvent.playerDiconnected, presence);
  }

  public opponentReturned(
    opponentId: number,
    presence: OpponentPresence,
  ): void {
    this.server
      .to(userRoom(opponentId))
      .emit(GameEvent.playerReconected, presence);
  }

  public opponentReconnected(gameId: number, presence: OpponentPresence): void {
    // Old tabs clear their pending game on this; once none are left, add .except(socket.id).
    this.toGame(gameId, GameEvent.playerReconected, presence);
  }
}
