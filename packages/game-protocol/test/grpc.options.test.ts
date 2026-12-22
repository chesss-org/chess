import { CLIENT_CHANNEL_OPTIONS } from '../src/grpc';

test('commands are not idempotent, so only UNAVAILABLE is retried', () => {
  const config = JSON.parse(
    CLIENT_CHANNEL_OPTIONS['grpc.service_config'] as string,
  ) as {
    methodConfig: { retryPolicy: { retryableStatusCodes: string[] } }[];
  };
  expect(
    config.methodConfig.flatMap((m) => m.retryPolicy.retryableStatusCodes),
  ).toEqual(['UNAVAILABLE']);
});
