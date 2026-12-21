import type {
  EmailLoginRequest,
  GoogleOauthLinkResponse,
  GoogleOauthRequest,
  GoogleOauthResponse,
  NameLoginRequest,
  OkResponse,
  SendVerificationMailRequest,
  SendVerificationMailResponse,
  Tokens,
  UseRefreshRequest,
  VerifyEmailRequest,
} from '@chess/contract';
import { deviceId } from './device.util.ts';
import type { Http } from './http.transport.ts';

const EMAIL = /^[\w-.]+@([\w-]+\.)+[\w-]{2,4}$/;

export class AuthRepository {
  #http: Http;

  constructor(http: Http) {
    this.#http = http;
  }

  login(emailOrName: string, password: string) {
    const isEmail = EMAIL.test(emailOrName);
    const body: EmailLoginRequest | NameLoginRequest = isEmail
      ? { email: emailOrName, password, deviceId: deviceId() }
      : { name: emailOrName, password, deviceId: deviceId() };
    return this.#http.request<Tokens>(
      `/auth/login/${isEmail ? 'email' : 'name'}`,
      { method: 'POST', body },
    );
  }

  logout(token: string | null) {
    return this.#http.request<OkResponse>('/auth/logout', {
      method: 'DELETE',
      token,
    });
  }

  refresh(refreshToken: string) {
    const body: UseRefreshRequest = { refreshToken };
    return this.#http.request<Tokens>('/auth/use-refresh', {
      method: 'PUT',
      body,
    });
  }

  sendVerificationMail(email: string) {
    const body: SendVerificationMailRequest = { email };
    return this.#http.request<SendVerificationMailResponse>(
      '/auth/send-verification-mail',
      { method: 'POST', body },
    );
  }

  verifyEmail(code: string, email: string) {
    const body: VerifyEmailRequest = { code, email };
    return this.#http.request<OkResponse>('/auth/verify-email', {
      method: 'PATCH',
      body,
    });
  }

  googleLink() {
    return this.#http.request<GoogleOauthLinkResponse>(
      '/auth/google/oauth/link',
    );
  }

  googleLogin(code: string) {
    const body: GoogleOauthRequest = { code };
    return this.#http.request<GoogleOauthResponse>('/auth/google/oauth', {
      method: 'POST',
      body,
    });
  }
}
