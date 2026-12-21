export type Config = Readonly<{
  apiHost: string;
  wsHost: string;
}>;

type Env = Record<string, string | boolean | undefined>;

const host = (env: Env, key: string, fallback: string): string => {
  const raw = env[key];
  const value = typeof raw === 'string' && raw !== '' ? raw : fallback;
  if (value !== '' && !value.startsWith('/') && !/^https?:\/\//.test(value)) {
    throw new Error(
      `${key} must be empty, a path or an http(s) URL, got "${value}"`,
    );
  }
  return value.replace(/\/+$/, '');
};

export const parseConfig = (env: Env): Config =>
  Object.freeze({
    apiHost: host(env, 'VITE_API_HOST', '/api'),
    wsHost: host(env, 'VITE_WS_HOST', ''),
  });

export const config = parseConfig(import.meta.env);
