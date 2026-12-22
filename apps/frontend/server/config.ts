export type ServerConfig = Readonly<{
  dev: boolean;
  port: number;
  host: string;
  coreUrl: string;
}>;

export const loadServerConfig = (
  env: NodeJS.ProcessEnv,
  argv: string[],
): ServerConfig => {
  const dev = argv.includes('--dev');
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be a TCP port, got "${env.PORT}"`);
  }
  return Object.freeze({
    dev,
    port,
    host: env.HOST ?? (dev ? 'localhost' : '0.0.0.0'),
    coreUrl: new URL(env.CORE_URL ?? 'http://localhost:9200').origin,
  });
};
