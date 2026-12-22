import boundaries from 'eslint-plugin-boundaries';
import {
  backendConfig,
  roleFiles,
  rolePolicies,
} from '@chess/backend-config/eslint';

const APP = ['game', 'transport', 'game-infra'];

const element = (type, extra = {}) => ({ element: { type, ...extra } });
const external = (source) => ({ module: { origin: 'external', source } });

export default backendConfig(import.meta.dirname, {
  files: ['src/**/*.ts'],
  plugins: { boundaries },
  settings: {
    'import/resolver': {
      typescript: { project: `${import.meta.dirname}/tsconfig.json` },
    },
    'boundaries/root-path': import.meta.dirname,
    'boundaries/flag-as-external': {
      customSourcePatterns: ['@chess/*', '@chess/*/**'],
    },
    'boundaries/elements': [
      { type: 'domain', pattern: 'src/domain', partialMatch: false },
      {
        type: 'game-infra',
        pattern: 'src/infrastructure/game',
        partialMatch: false,
      },
      { type: 'game', pattern: 'src/game', partialMatch: false },
      { type: 'transport', pattern: 'src/transport', partialMatch: false },
      { type: 'root', pattern: 'src', partialMatch: false },
    ],
    'boundaries/files': [
      roleFiles,
      {
        category: 'controller',
        pattern: ['**/*.controller.ts', '**/*.gateway.ts'],
      },
      { category: 'service', pattern: 'src/*/*.service.ts' },
      {
        category: 'repository',
        pattern: ['**/*.model.ts', '**/*.repository.ts'],
      },
    ],
  },
  rules: {
    'boundaries/no-unknown-files': 'error',
    'boundaries/dependencies': [
      'error',
      {
        default: 'disallow',
        checkAllOrigins: true,
        checkUnknownLocals: true,
        checkInternals: true,
        message:
          '{{ from.element.type }} may not depend on {{ to.element.type }} {{ to.element.fileInternalPath }}: see the boundaries policies in eslint.config.mjs.',
        policies: [
          { allow: { to: { module: { origin: ['external', 'core'] } } } },
          { allow: { dependency: { relationship: { to: 'internal' } } } },
          {
            disallow: {
              to: {
                module: { origin: 'local' },
                element: { isUnknown: true },
              },
            },
            message:
              '{{ dependency.source }} is outside the game-svc architecture: apps never import each other.',
          },
          {
            disallow: {
              dependency: { source: ['@chess/*/src/**', '@chess/*/dist/**'] },
            },
            message:
              'Import @chess/* packages by their entry, not src/ or dist/.',
          },
          {
            disallow: {
              to: external(['frontend', 'frontend/**', 'api', 'api/**']),
            },
            message:
              'Apps never import each other; reach api through gRPC replies, the event stream or socket emits.',
          },
          {
            disallow: { to: external(['@prisma/*']) },
            message: 'game-svc runs without Postgres.',
          },
          {
            from: element('domain'),
            disallow: {
              to: external([
                'ioredis',
                'socket.io',
                'socket.io-client',
                '@prisma/*',
                '@opentelemetry/*',
                '@grpc/*',
                '@chess/backend-kit',
                '@chess/backend-kit/**',
                '@chess/game-protocol',
                '@chess/game-protocol/**',
              ]),
            },
            message:
              'domain is the pure game model: no infrastructure, transport or application-layer imports.',
          },
          {
            from: element(APP),
            allow: { to: [element('domain'), element(APP)] },
          },
          {
            from: element('root'),
            allow: { to: [element('domain'), element(APP)] },
          },
          {
            from: { file: { categories: 'controller' } },
            disallow: {
              to: [{ file: { categories: 'repository' } }],
            },
            message:
              'Controllers call services; only *.repository.ts touches Redis.',
          },
          {
            from: { file: { categories: 'service' } },
            disallow: { to: { file: { categories: 'controller' } } },
            message: 'Services must not depend on controllers.',
          },
          {
            from: { file: { categories: 'repository' } },
            disallow: {
              to: { file: { categories: ['service', 'controller'] } },
            },
            message:
              'Repositories are the bottom layer: no services or controllers.',
          },
          ...rolePolicies,
        ],
      },
    ],
  },
});
