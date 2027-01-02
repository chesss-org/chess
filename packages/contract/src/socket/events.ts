// Never rename a member or change its string: old tabs and pods still use it. Add a new one.
export enum Lobby {
  update = 'lobby:update',
  added = 'lobby:added',
  removed = 'lobby:removed',
  live = 'lobby:live',
}

export enum Game {
  pendingGame = 'game:pending-one',
  running = 'game:running',
  init = 'game:init-data',
  end = 'game:end',
  rejectDraw = 'game:draw_rejected',
  addTime = 'game:add-time',
  boardUpdate = 'game:board-update',
  message = 'game:chat-message',
  drawPropose = 'game:draw_propose',
  playerDiconnected = 'game:opponent-disconnected',
  playerReconected = 'game:player-reconnected',
  invite = 'game:invite',
  joinRefused = 'game:join-refused',
  rematch = 'game:rematch',
}

export enum Watch {
  state = 'watch:state',
  end = 'watch:end',
  missing = 'watch:missing',
}

export enum User {
  anonymousToken = 'user:anon-token',
}

export enum Emit {
  createGame = 'create',
  gameJoin = 'join',
  gameRejoin = 'rejoin',
  figureMove = 'move',
  pushMessage = 'chat-message',
  addTime = 'add_time',
  surrender = 'surrender',
  drawPropose = 'draw_propose',
  drawReject = 'draw_reject',
  drawAccept = 'draw_accept',
  leave = 'leave',
  cancel = 'cancel',
  rematch = 'rematch',
  lobbySubscribe = 'lobby:subscribe',
  lobbyUnsubscribe = 'lobby:unsubscribe',
  watch = 'watch',
  unwatch = 'unwatch',
  tournamentWait = 'tournament:wait',
}

export const LOBBY_SUBSCRIBE_QUERY = { lobby: 'subscribe' } as const;

export enum GameEnd {
  surrender = 'surrender',
  timeout = 'timeout',
  draw = 'draw',
  mate = 'mate',
  stalemate = 'stalemate',
  playerLeave = 'playerLeave',
}
