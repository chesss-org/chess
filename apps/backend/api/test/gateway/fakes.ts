export const fakeNotifier = () => ({
  bind: jest.fn(),
  toGame: jest.fn(),
  opponentDisconnected: jest.fn(),
  opponentReconnected: jest.fn(),
  opponentReturned: jest.fn(),
});
