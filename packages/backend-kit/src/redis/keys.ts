const prefix = '{chess}';

export const RedisKeys = {
  gameSeq: `${prefix}:game:seq`,
  game: (id: number | string) => `${prefix}:game:${id}`,
  lobby: `${prefix}:lobby`,
  active: `${prefix}:active`,
  deadlines: `${prefix}:deadlines`,
  lobbyView: `${prefix}:view:lobby`,
  liveView: `${prefix}:view:live`,
  inviteView: (gameId: number) => `${prefix}:view:invite:${gameId}`,
  online: `${prefix}:online`,
  userView: (userId: number) => `${prefix}:view:user:${userId}`,
  userViewPattern: `${prefix}:view:user:*`,
  userGames: (userId: number) => `${prefix}:view:user-games:${userId}`,
  userGamesPattern: `${prefix}:view:user-games:*`,
  tournamentWaiting: (id: number) => `${prefix}:tournament:${id}:waiting`,
  tournamentLock: (id: number) => `${prefix}:tournament:${id}:lock`,
  events: `${prefix}:events`,
  deadEvents: `${prefix}:events:dead`,
  clockLeader: `${prefix}:clock:leader`,
} as const;
