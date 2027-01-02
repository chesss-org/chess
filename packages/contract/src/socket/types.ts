import type { Emit, Game, GameEnd, Lobby, User, Watch } from './events';

export type Side = 'w' | 'b';
export type Cell = string;
// K1/K2 are knights, Kn is the king.
export type Figure = string;

export type PlainBoardState = {
  b: { [key: string]: string };
  w: { [key: string]: string };
};

export type ClockState = {
  w: number;
  b: number;
  running: Side | null;
  serverNow: number;
};

export type StrikedData = {
  strikedSide: Side;
  figure: string;
  cell: string;
};

export type ShahData = {
  shachedSide: Side;
  byFigure: string;
};

export type MateData = {
  matedSide: Side;
  byFigure: string;
};

export type CastlingData = {
  figure: Figure;
  from: Cell;
  to: Cell;
};

// As in figure ids, K is the knight.
export type PromotionPiece = 'Q' | 'R' | 'B' | 'K';

export type CompletedMove = {
  mate: null | MateData;
  shah: null | ShahData;
  // On en passant strike.cell is the cell of the pawn, not the target cell.
  strike: null | StrikedData;
  stalemate?: boolean;
  castling?: null | CastlingData;
  promotedTo?: null | Figure;
};

export type DrawAgreement = {
  w: boolean;
  b: boolean;
  gameId?: number;
};

export type InitedGameData = {
  board: PlainBoardState;
  gameId: number;
  side: Side;
  maxTime: number;
  timeIncrement: number;
  clock: ClockState;
  opponent?: PlayerInfo;
  moves?: PlayedMove[];
  tournamentId?: number;
};

export type GameConfig = {
  side: Side | 'rand';
  time: number;
  timeIncrement: number;
  bet: number;
  // Not shown in the lobby. Has no bet.
  private?: boolean;
};

export type PlayerInfo = {
  userId: number;
  name: string;
  side: Side;
};

export type GameData = {
  id: number;
  players: PlayerInfo[];
  config: GameConfig;
};

export type Move = {
  side: Side;
  figure: Figure;
  from: Cell;
  to: Cell;
  strikedData?: StrikedData;
  shahData?: ShahData;
  mateData?: MateData;
};

export type GameResult = {
  id: number;
  config: GameConfig;
  moves: Move[];
};

export type GameWithWinner = GameResult & {
  winner: PlayerInfo;
  looser: PlayerInfo;
};

export type DrawGame = GameResult & {
  pl1: PlayerInfo;
  pl2: PlayerInfo;
};

export type ChatAuthor = {
  id: number;
  name: string;
};

export type ChatMessage = {
  id: number;
  text: string;
  author: ChatAuthor;
  date: string;
  gameId?: number;
};

export type CreateGame = {
  side: Side | 'rand';
  time: number;
  timeIncrement: number;
  bet: number;
  private?: boolean;
};

export type ConnectToGame = {
  gameId: number;
  // From an invite link.
  key?: string;
};

export type GameInvite = {
  gameId: number;
  key: string;
};

export type JoinRefusal = {
  gameId: number;
  message: string;
};

export type RematchOffer = {
  // The finished game.
  gameId: number;
  // False when the opponent takes the offer back.
  offered: boolean;
};

export type GameRef = {
  gameId: number;
};

export type RunningGame = {
  gameId: number;
  // Unknown for a game that started before the server kept them.
  side?: Side;
  turn?: Side;
  tournamentId?: number;
};

export type TournamentRef = {
  tournamentId: number;
};

export type Turn = {
  gameId: number;
  figure: string;
  cell: string;
  promotion?: PromotionPiece;
};

export type SendChatMessage = {
  gameId: number;
  text: string;
};

export type AnonymousTokenPayload = {
  tempToken: string;
  userId: number;
};

export type MoveUpdate = {
  figure: Figure;
  cell: Cell;
  prevCell: Cell;
  side: Side;
};

export type PlayedMove = {
  effect: CompletedMove;
  update: MoveUpdate;
};

export type BoardUpdate = {
  effect: CompletedMove;
  update: MoveUpdate;
  clock: ClockState;
  gameId?: number;
};

export type ClockUpdate = ClockState & { gameId?: number };

export type OpponentPresence = {
  opponent: ChatAuthor;
  gameId?: number;
};

export type GameEndDraw = {
  reason: GameEnd.draw | GameEnd.stalemate;
  game: DrawGame;
};

export type GameEndDecisive = {
  reason: Exclude<GameEnd, GameEnd.draw | GameEnd.stalemate | GameEnd.mate>;
  winner: boolean;
  game: GameWithWinner;
};

export type GameEndPayload = GameEndDraw | GameEndDecisive;

export type LiveStats = {
  online: number;
  games: number;
  featured: GameData[];
};

export type WatchResult = {
  // Null on a draw.
  winner: Side | null;
  reason: GameEnd;
};

export type WatchState = {
  gameId: number;
  board: PlainBoardState;
  players: PlayerInfo[];
  moves: PlayedMove[];
  clock: ClockState;
  // Only when the game is over.
  result?: WatchResult;
};

export type WatchEnd = WatchResult & { gameId: number };

export type ServerToClientEvents = {
  [User.anonymousToken]: (payload: AnonymousTokenPayload) => void;
  [Lobby.update]: (games: GameData[]) => void;
  [Lobby.added]: (game: GameData) => void;
  [Lobby.removed]: (payload: GameRef) => void;
  [Lobby.live]: (stats: LiveStats) => void;
  [Watch.state]: (state: WatchState) => void;
  [Watch.end]: (payload: WatchEnd) => void;
  [Watch.missing]: (payload: GameRef) => void;
  [Game.pendingGame]: (payload: GameRef) => void;
  [Game.running]: (games: RunningGame[]) => void;
  [Game.init]: (data: InitedGameData) => void;
  [Game.boardUpdate]: (payload: BoardUpdate) => void;
  [Game.message]: (message: ChatMessage) => void;
  [Game.drawPropose]: (draw: DrawAgreement) => void;
  [Game.rejectDraw]: (draw: DrawAgreement) => void;
  [Game.addTime]: (clock: ClockUpdate) => void;
  [Game.end]: (payload: GameEndPayload) => void;
  [Game.playerDiconnected]: (payload: OpponentPresence) => void;
  [Game.playerReconected]: (payload: OpponentPresence) => void;
  [Game.invite]: (invite: GameInvite) => void;
  [Game.joinRefused]: (refusal: JoinRefusal) => void;
  [Game.rematch]: (offer: RematchOffer) => void;
};

// A rejoin without an id, from an older tab, opens the newest running game.
// tournamentWait is repeated while the player is ready for the next game of the tournament.
export type ClientToServerEvents = {
  [Emit.createGame]: (config: CreateGame) => void;
  [Emit.gameJoin]: (payload: ConnectToGame) => void;
  [Emit.gameRejoin]: (payload?: GameRef) => void;
  [Emit.figureMove]: (turn: Turn) => void;
  [Emit.pushMessage]: (message: SendChatMessage) => void;
  [Emit.addTime]: (payload: GameRef) => void;
  [Emit.surrender]: (payload: GameRef) => void;
  [Emit.drawPropose]: (payload: GameRef) => void;
  [Emit.drawReject]: (payload: GameRef) => void;
  [Emit.drawAccept]: (payload: GameRef) => void;
  [Emit.leave]: () => void;
  [Emit.cancel]: () => void;
  [Emit.rematch]: (payload: GameRef) => void;
  [Emit.lobbySubscribe]: () => void;
  [Emit.lobbyUnsubscribe]: () => void;
  [Emit.watch]: (payload: GameRef) => void;
  [Emit.unwatch]: () => void;
  [Emit.tournamentWait]: (payload: TournamentRef) => void;
};
