import type {
  CreateTournamentRequest,
  TournamentResponse,
  TournamentsResponse,
} from '@chess/contract';
import type { Http } from './http.transport.ts';

export class TournamentsRepository {
  #http: Http;

  constructor(http: Http) {
    this.#http = http;
  }

  list() {
    return this.#http.request<TournamentsResponse>('/tournaments');
  }

  get(id: number) {
    return this.#http.request<TournamentResponse>(`/tournaments/${id}`);
  }

  create(token: string | null, body: CreateTournamentRequest) {
    return this.#http.request<TournamentResponse>('/tournaments', {
      method: 'POST',
      token,
      body,
    });
  }

  join(token: string | null, id: number) {
    return this.#http.request<TournamentResponse>(
      `/tournaments/${id}/players`,
      { method: 'POST', token },
    );
  }
}
