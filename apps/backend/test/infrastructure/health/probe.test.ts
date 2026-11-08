import { probe } from '../../../src/infrastructure/health';

describe('probe', () => {
  it('reports up when the check resolves', async () => {
    await expect(probe(Promise.resolve('PONG'))).resolves.toBe('up');
  });

  it('reports down when the check rejects', async () => {
    await expect(probe(Promise.reject(new Error('closed')))).resolves.toBe(
      'down',
    );
  });

  it('reports down when the check outlives the timeout', async () => {
    const hung = new Promise(() => undefined);
    await expect(probe(hung, 20)).resolves.toBe('down');
  });
});
