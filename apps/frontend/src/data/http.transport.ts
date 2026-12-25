export type Failable<T> = T & { error?: string; message?: string };

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  token?: string | null;
  body?: object;
};

export class Http {
  #base: string;

  constructor(base: string) {
    this.#base = base;
  }

  async request<T>(
    path: string,
    { method = 'GET', token, body }: RequestOptions = {},
  ): Promise<Failable<T>> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(this.#base + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    try {
      const data: Failable<T> = text ? JSON.parse(text) : {};
      // The body of a 500 has a message but no error.
      if (!res.ok) data.error ??= res.statusText || 'Request failed';
      return data;
    } catch {
      return { error: res.statusText || 'Bad response' } as Failable<T>;
    }
  }
}
