export type CreateTournamentRequest = {
  time: number;
  timeIncrement: number;
  startsInMinutes: number;
  minutes: number;
};

export type TournamentStatus = 'upcoming' | 'running' | 'finished';

export type TournamentSummary = {
  id: number;
  host: string;
  time: number;
  timeIncrement: number;
  startsAt: string;
  endsAt: string;
  status: TournamentStatus;
  players: number;
};

export type TournamentsResponse = {
  tournaments: TournamentSummary[];
};

export type TournamentStanding = {
  userId: number;
  name: string;
  score: number;
  wins: number;
  games: number;
  playing: boolean;
};

export type TournamentResponse = TournamentSummary & {
  // From the first place.
  standings: TournamentStanding[];
};
