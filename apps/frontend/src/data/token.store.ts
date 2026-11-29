import type { Tokens } from '@chess/contract';

const ACCESS = 'accessToken';
const REFRESH = 'refreshToken';
const ANON = 'anon-token';

export class TokenStore {
  get access() {
    return localStorage.getItem(ACCESS);
  }

  get refresh() {
    return localStorage.getItem(REFRESH);
  }

  get anon() {
    return localStorage.getItem(ANON);
  }

  save({ access, refresh }: Tokens) {
    localStorage.setItem(ACCESS, access);
    localStorage.setItem(REFRESH, refresh);
  }

  clear() {
    localStorage.removeItem(ACCESS);
    localStorage.removeItem(REFRESH);
  }

  saveAnon(token: string) {
    localStorage.setItem(ANON, token);
  }

  clearAnon() {
    localStorage.removeItem(ANON);
  }
}
