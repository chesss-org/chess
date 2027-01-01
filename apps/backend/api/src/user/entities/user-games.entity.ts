import { Prisma } from '@prisma/client';

export class UserGames {
  id: number;
  maxTime: number;
  timeIncrement: number;
  sideSelecting: string;
  isDraw: boolean;
  // Only when one game is read: the list does not need them.
  moves?: Prisma.JsonValue;
  bet: number;
  createdAt: Date;
  players: {
    userId: number;
    side: string;
    isWinner: boolean;
    ratingChange: number | null;
    user: {
      id: number;
      name: string;
    };
  }[];
}
