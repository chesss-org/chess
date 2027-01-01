export type LeaderboardEntry = {
  userId: number;
  name: string;
  rating: number;
  games: number;
};

export type LeaderboardResponse = {
  players: LeaderboardEntry[];
};
