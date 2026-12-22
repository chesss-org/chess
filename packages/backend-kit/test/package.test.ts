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
