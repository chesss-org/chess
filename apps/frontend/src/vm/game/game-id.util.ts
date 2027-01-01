// A tab gets the events of every game it follows. An old server does not say which game an event is from.
export const isOtherGame = (eventGameId?: number, gameId?: number) =>
  eventGameId !== undefined && eventGameId !== gameId;
