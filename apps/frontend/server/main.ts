import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify, { type FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';
import { loadServerConfig } from './config.ts';

const PROXIED = ['/api', '/socket.io'];

const config = loadServerConfig(process.env, process.argv);
const root = fileURLToPath(new URL('..', import.meta.url));
const app = Fastify({ logger: true });

const serveDist = async (app: FastifyInstance) => {
  const dist = join(root, 'dist');
  const assets = join(dist, 'assets');
  await app.register(fastifyStatic, {
    root: dist,
    preCompressed: true,
    cacheControl: false,
    setHeaders: (reply, path) => {
      reply.header(
        'Cache-Control',
        path.startsWith(assets)
          ? 'public, max-age=31536000, immutable'
          : 'no-cache',
      );
    },
  });
  app.setNotFoundHandler((req, reply) => {
    if (req.method === 'GET' && req.headers.accept?.includes('text/html')) {
      return reply.header('Cache-Control', 'no-cache').sendFile('index.html');
    }
    return reply.code(404).send({ message: 'Not found' });
  });
};

const serveDev = async (app: FastifyInstance, upstream: string) => {
  // Imported here because these are devDependencies, absent from the image.
  const { createServer } = await import('vite');
  const { default: middie } = await import('@fastify/middie');
  const { default: proxy } = await import('@fastify/http-proxy');

  await app.register(proxy, { upstream, prefix: '/api', rewritePrefix: '' });
  await app.register(proxy, {
    upstream,
    prefix: '/socket.io',
    rewritePrefix: '/socket.io',
    websocket: true,
  });

  const vite = await createServer({
    root,
    appType: 'spa',
    server: { middlewareMode: true },
    optimizeDeps: { force: true },
  });
  await app.register(middie);
  app.use((req, res, next) => {
    const proxied = PROXIED.some((p) => req.url?.startsWith(p));
    if (proxied) next();
    else vite.middlewares(req, res, next);
  });
  app.addHook('onClose', () => vite.close());
};

if (config.dev) await serveDev(app, config.coreUrl);
else await serveDist(app);

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => void app.close());
}

await app.listen({ port: config.port, host: config.host });
