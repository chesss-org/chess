import boundaries from 'eslint-plugin-boundaries';
import {
  backendConfig,
  roleFiles,
  rolePolicies,
} from '@chess/backend-config/eslint';

const PUBLIC_SURFACE = ['index.ts', '*.module.ts', 'dto/**', 'entities/**'];
const PERSISTENCE = {
  type: 'infra',
  captured: { adapter: ['prisma'] },
};
const DB_CLIENTS = ['ioredis', '@prisma/client', '@prisma/adapter-pg'];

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
      {
        type: 'infra',
        pattern: 'src/infrastructure/*',
        capture: ['adapter'],
        partialMatch: false,
      },
      {
        type: 'module',
        pattern: 'src/*',
        capture: ['module'],
        partialMatch: false,
      },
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
              dependency: { source: ['@chess/*/src/**', '@chess/*/dist/**'] },
            },
            message:
              'Import @chess/* packages by their entry, not src/ or dist/.',
          },
          {
            from: element('infra'),
            allow: { to: element('infra') },
          },
          {
            from: element(['module', 'root']),
            allow: {
              to: [
                element('infra'),
                element('module', { fileInternalPath: PUBLIC_SURFACE }),
              ],
            },
          },
          {
            from: element('root'),
            allow: { to: element('module') },
          },
          {
            from: { file: { categories: 'controller' } },
            disallow: {
              to: [
                { file: { categories: 'repository' } },
                { element: PERSISTENCE },
                external(DB_CLIENTS),
              ],
            },
            message:
              'Controllers and gateways call services; only *.model.ts / *.repository.ts touch Prisma or Redis.',
          },
          {
            from: { file: { categories: 'service' } },
            disallow: { to: { file: { categories: 'controller' } } },
            message: 'Services must not depend on controllers or gateways.',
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
          {
            disallow: {
              to: {
                module: { origin: 'local' },
                element: { isUnknown: true },
              },
            },
            message:
              '{{ dependency.source }} is outside the api architecture: apps never import each other.',
          },
          {
            disallow: {
              to: external([
                'frontend',
                'frontend/**',
                'game-svc',
                'game-svc/**',
              ]),
            },
            message:
              'Apps never import each other; share code through @chess/* packages.',
          },
        ],
      },
    ],
  },
});
