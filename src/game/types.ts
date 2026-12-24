export type Color = 'w' | 'b';

export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export interface Piece {
  color: Color;
  type: PieceType;
}

export type Square = string; // e.g. 'e4'

export type Board = (Piece | null)[][]; // [rankIdx 0=rank8 .. 7=rank1][fileIdx 0=a .. 7=h]

export interface CastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export interface GamePosition {
  board: Board;
  turn: Color;
  castling: CastlingRights;
  enPassant: Square | null;
  halfmoveClock: number;
  fullmoveNumber: number;
}

export interface LegalMove {
  from: Square;
  to: Square;
  piece: Piece;
  captured?: Piece | null;
  promotion?: PieceType;
  isEnPassant?: boolean;
  isCastling?: 'K' | 'Q';
  san: string;
}

export interface MoveRecord {
  ply: number;
  color: Color;
  san: string;
  from: Square | null;
  to: Square;
  captured?: Piece | null;
  isCastling?: boolean;
  fenAfter: string;
  boardAfter: Board;
  lastMoveFrom: Square | null;
  lastMoveTo: Square;
  inCheck: boolean;
  thoughts?: string | null;
  durationMs?: number;
  modelName?: string | null;
  wasStandardLegal?: boolean;
}

export interface BoardArrow {
  from: Square;
  to: Square;
  color: 'green' | 'amber' | 'red';
}

export type AnimationSpeed = 'fast' | 'normal' | 'slow' | 'off';

export type GameStatus =
  | 'title'
  | 'playing'
  | 'checkmate'
  | 'stalemate'
  | 'draw'
  | 'resigned'
  | 'timeout'
  | 'king_captured';

export interface GameResult {
  status: GameStatus;
  winner: Color | null; // null for draw/stalemate
  reason: string;
}

export type ReasoningEffort = 'auto' | 'none' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';

export type BoardThemeId = 'green' | 'walnut' | 'slate' | 'navy' | 'coral';

export interface BoardTheme {
  id: BoardThemeId;
  name: string;
  light: string;
  dark: string;
  lightLabel: string;
  darkLabel: string;
  lastMoveLight: string;
  lastMoveDark: string;
  selectedLight: string;
  selectedDark: string;
}

export type TimeControlId = 'untimed' | '10+0' | '5+0' | '3+2' | '1+0';

export interface TimeControl {
  id: TimeControlId;
  label: string;
  initialSeconds: number;
  incrementSeconds: number;
}

export type SidePreference = 'white' | 'black' | 'random';

export interface ModelOption {
  id: string;
  label: string;
  ownedBy?: string;
  supportsEffort?: boolean;
}

export interface ApiSettings {
  baseUrl: string;
  apiKey: string;
  model: string;
  effort: ReasoningEffort;
}

export type VaultStatus = 'uninitialized' | 'locked' | 'unlocked';

export interface VaultMetadata {
  salt: string;
  verifierCipher: string;
  verifierIv: string;
  iterations: number;
}

export interface EncryptedApiProfileRecord {
  id: string;
  ownerId: string;
  name: string;
  baseUrl: string;
  model: string;
  effort: ReasoningEffort;
  keyHint: string;
  cipherKey: string;
  iv: string;
  createdAt: number;
  updatedAt: number;
  lastUsedAt: number;
}

export interface ApiProfile {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string; // Empty string when vault is locked; decrypted strictly in memory when unlocked.
  keyHint: string;
  model: string;
  effort: ReasoningEffort;
  cipherKey?: string;
  iv?: string;
  createdAt: number;
  updatedAt: number;
  lastUsedAt: number;
}

export interface UserAccountProfile {
  uid: string;
  displayName: string;
  avatarKind: 'google' | 'preset' | 'custom';
  avatarPreset: string;
  googlePhotoUrl: string;
  vaultSalt: string;
  vaultVerifierCipher: string;
  vaultVerifierIv: string;
  vaultIterations: number;
}

export type StockfishStrengthId = 'club' | 'strong' | 'master' | 'max';

export type StockfishMode = 'api' | 'local';

export type HelperPersona = 'stockfish' | 'levy' | 'mittens';

export type PieceSetId = 'maestro' | 'cburnett' | 'chessnut' | 'merida' | 'staunty';

export interface GamePreferences {
  baseUrl: string;
  model: string;
  effort: ReasoningEffort;
  boardTheme: BoardThemeId;
  timeControl: TimeControlId;
  sidePreference: SidePreference;
  soundEnabled: boolean;
  animationSpeed: AnimationSpeed;
  showEvalBar: boolean;
  showCoordinates: boolean;
  activeProfileId?: string | null;
  stockfishEnabled?: boolean;
  stockfishStrength?: StockfishStrengthId;
  stockfishMode?: StockfishMode;
  helperPersona?: HelperPersona;
  maxOutputTokens?: number | null;
  showMoveRatings?: boolean;
  chessComUiEnabled?: boolean;
  chessComUiConsentAccepted?: boolean;
  pieceSet?: PieceSetId;
}

export type MoveRating =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'tricky';

export interface AnalyzedMove {
  ply: number;
  color: Color;
  san: string;
  rating: MoveRating;
  evalBeforeCp: number; // White perspective
  evalAfterCp: number; // White perspective
  cpLoss: number; // Mover perspective (>= 0)
  bestUci: string | null;
  wasStandardLegal: boolean;
}

export interface SideRatingSummary {
  accuracy: number; // 0..100
  estimatedRating: number; // ~400..3000
  acpl: number;
  moveCount: number;
  counts: Record<MoveRating, number>;
}

export interface MatchAnalysis {
  moves: AnalyzedMove[];
  white: SideRatingSummary;
  black: SideRatingSummary;
  analyzedAt: number;
  usedStockfishApi: boolean;
}

export interface ApiErrorState {
  code: 'invalid_url' | 'auth' | 'forbidden' | 'not_found' | 'rate_limit' | 'timeout' | 'network' | 'server' | 'bad_response' | 'missing_key' | 'missing_model';
  message: string;
  status?: number;
}

export interface ParsedMoveIntent {
  raw: string;
  kind: 'castle_k' | 'castle_q' | 'move';
  from?: Square;
  to?: Square;
  pieceType?: PieceType;
  disambigFile?: string;
  disambigRank?: string;
  promotion?: PieceType;
  isCapture?: boolean;
  isEnPassant?: boolean;
  sanDisplay: string;
}
