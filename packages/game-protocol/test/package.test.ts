import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const manifest = JSON.parse(
  readFileSync(join(__dirname, '..', 'package.json'), 'utf8'),
) as { dependencies: Record<string, string> };

test('libraries shared with the apps are peers, so only one copy is loaded', () => {
  const shared = /^(@nestjs\/.+|class-validator|@grpc\/grpc-js|rxjs)$/;
  expect(
    Object.keys(manifest.dependencies).filter((name) => shared.test(name)),
  ).toEqual([]);
});

test('@nestjs/microservices has the exact version of @nestjs/core', () => {
  const version = (name: string) =>
    (
      JSON.parse(
        readFileSync(require.resolve(`${name}/package.json`), 'utf8'),
      ) as { version: string }
    ).version;
  expect(version('@nestjs/microservices')).toBe(version('@nestjs/core'));
});
