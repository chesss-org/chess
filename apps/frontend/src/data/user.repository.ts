import type {
  LeaderboardResponse,
  PaymentHistoryResponse,
  SignUpRequest,
  Tokens,
  UpdateUserRequest,
  UserGameReview,
  UserGamesResponse,
  UserProfileResponse,
} from '@chess/contract';
import { deviceId } from './device.util.ts';
import type { Http } from './http.transport.ts';

export class UserRepository {
  #http: Http;

  constructor(http: Http) {
    this.#http = http;
  }

  profile(token: string) {
    return this.#http.request<UserProfileResponse>('/user', { token });
  }

  games(token: string) {
    return this.#http.request<UserGamesResponse>('/user/games', { token });
  }

  game(token: string | null, id: number) {
    return this.#http.request<UserGameReview>(`/user/games/${id}`, { token });
  }

  leaderboard() {
    return this.#http.request<LeaderboardResponse>('/leaderboard');
  }

  invoices(token: string) {
    return this.#http.request<PaymentHistoryResponse>('/user/payment/history', {
      token,
    });
  }

  signup(email: string, name: string, password: string) {
    const body: SignUpRequest = { email, name, password, deviceId: deviceId() };
    return this.#http.request<Tokens>('/user/signup', {
      method: 'POST',
      body,
    });
  }

  rename(token: string | null, name: string) {
    const body: UpdateUserRequest = { name };
    return this.#http.request<object>('/user', {
      method: 'PATCH',
      token,
      body,
    });
  }
}
