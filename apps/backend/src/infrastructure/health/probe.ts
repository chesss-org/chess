export const CHECK_TIMEOUT_MS = 1000;

export function probe(
  check: PromiseLike<unknown>,
  timeoutMs = CHECK_TIMEOUT_MS,
): Promise<'up' | 'down'> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<'down'>((resolve) => {
    timer = setTimeout(() => resolve('down'), timeoutMs);
  });
  const result = Promise.resolve(check).then(
    () => 'up' as const,
    () => 'down' as const,
  );
  return Promise.race([result, timeout]).finally(() => clearTimeout(timer));
}
