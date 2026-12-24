import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BrainCircuit,
  Crown,
  KeyRound,
  Settings,
  Swords,
  Trophy,
} from 'lucide-react';
import {
  faBrain,
  faChessPawn,
  faGear,
  faKey,
  faMagnifyingGlassChart,
  faTrophy,
  type IconDefinition,
} from '@fortawesome/free-solid-svg-icons';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import {
  applyLegalMove,
  buildPgn,
  cloneBoard,
  computeCapturedAndMaterial,
  coordsToSquare,
  createInitialPosition,
  evaluateGameResult,
  executeMoveFromIntent,
  findKing,
  generateLegalMoves,
  isInCheck,
  oppositeColor,
  parseFen,
  parseMoveIntent,
  toFen,
} from './game/engine';
import type {
  AnimationSpeed,
  ApiErrorState,
  ApiProfile,
  BoardThemeId,
  Color,
  EncryptedApiProfileRecord,
  GamePosition,
  GameResult,
  HelperPersona,
  MatchAnalysis,
  ModelOption,
  MoveRating,
  MoveRecord,
  PieceSetId,
  PieceType,
  ReasoningEffort,
  SidePreference,
  Square,
  StockfishMode,
  StockfishStrengthId,
  TimeControlId,
  VaultStatus,
} from './game/types';
import { BOARD_THEMES, normalizeBaseUrl, TIME_CONTROLS, validateBaseUrl } from './game/validation';
import { UiSkinProvider } from './context/UiSkinContext';
import { FaIcon } from './components/FaIcon';
import { AvatarView } from './components/AvatarView';
import { ChessBoard } from './components/ChessBoard';
import { ChessComConsentModal } from './components/ChessComConsentModal';
import { EvalBar } from './components/EvalBar';
import { LaserEyesOverlay, type ActiveLaserEvent } from './components/LaserEyesOverlay';
import { LevyCoinCutscene, type LevyCoinEvent } from './components/LevyCoinCutscene';
import { PlayerBar } from './components/PlayerBar';
import { GamePanel } from './components/GamePanel';
import { ThoughtsPanel } from './components/ThoughtsPanel';
import { ApiPanel } from './components/ApiPanel';
import { ProfileQuickSwitcher } from './components/ProfileQuickSwitcher';
import { ProfileSettingsModal } from './components/ProfileSettingsModal';
import { SettingsPanel } from './components/SettingsPanel';
import { TournamentPanel, type AiModelConfig } from './components/TournamentPanel';
import { TournamentCutscene } from './components/TournamentCutscene';
import { GameOverModal } from './components/GameOverModal';
import { ReviewPanel } from './components/ReviewPanel';
import {
  type AvatarKind,
  DEFAULT_AVATAR_PRESET,
  deleteCustomAvatar,
  loadCustomAvatar,
  loadGuestDisplayMeta,
  saveCustomAvatar,
  saveGuestDisplayMeta,
  validatePhotoUrl,
} from './utils/avatarStore';
import {
  createVault,
  decryptSecret,
  encryptSecret,
  isValidVaultMetadata,
  unlockVault,
  type VaultMetadata,
} from './utils/cryptoVault';
import {
  playCaptureSound,
  playCastleSound,
  playCheckSound,
  playCheckmateSound,
  playCoinFlipSound,
  playGameEndSound,
  playMoveSound,
} from './utils/sound';
import {
  clearAllLocalEncryptedProfiles,
  deleteLocalEncryptedProfile,
  listLocalEncryptedProfiles,
  loadLocalVaultMetadata,
  putLocalEncryptedProfile,
  saveLocalVaultMetadata,
  type ProfileStorageMode,
} from './utils/profileDb';
import {
  generateProfileId,
  sanitizeProfileName,
  sortProfiles,
  validateProfileInput,
} from './utils/profileLogic';
import {
  createCloudEncryptedProfile,
  deleteCloudEncryptedProfile,
  getOrCreateCloudUserProfile,
  listCloudEncryptedProfiles,
  saveCloudVaultMetadata,
  updateCloudEncryptedProfile,
  updateCloudUserDisplay,
} from './utils/userStore';
import { loadPreferences, savePreferences } from './utils/storage';
import {
  CURSED_BOT_META,
  countKings,
  healKingAndReplaceOpponentPieces,
  pickLaserTargetSquare,
  pickRandomReviveSquare,
  removePieceAtSquare,
  rollLevyBonusLaser,
} from './utils/laserTarget';
import { requestLlmMoveStream } from './utils/llmStream';
import { analyzeFullMatch, analyzeSingleMove } from './utils/moveAnalysis';
import {
  StockfishClient,
  fetchStockfishApiBestMove,
  findLegalMoveForUci,
  pickFallbackLegalMove,
} from './utils/stockfishEngine';

type PanelTab = 'game' | 'thoughts' | 'tournament' | 'review' | 'api' | 'settings';

interface PositionSnapshot {
  pos: GamePosition;
  history: MoveRecord[];
  whiteClock: number;
  blackClock: number;
}

function resolveSide(pref: SidePreference): Color {
  if (pref === 'white') return 'w';
  if (pref === 'black') return 'b';
  return Math.random() < 0.5 ? 'w' : 'b';
}

function getTimeControlConfig(id: TimeControlId) {
  return TIME_CONTROLS.find((t) => t.id === id) || TIME_CONTROLS[1];
}

const VAULT_IDLE_LOCK_MS = 15 * 60 * 1000;

export default function App() {
  const initialPrefs = useMemo(() => loadPreferences(), []);
  const initialGuestMeta = useMemo(() => loadGuestDisplayMeta(), []);
  const initialTc = getTimeControlConfig(initialPrefs.timeControl);

  // Preferences & API configuration (API key stays in session memory only)
  const [baseUrl, setBaseUrl] = useState(initialPrefs.baseUrl);
  const [apiKey, setApiKey] = useState('0000000000');
  const [model, setModel] = useState(initialPrefs.model);
  const [effort, setEffort] = useState<ReasoningEffort>(initialPrefs.effort);
  const [maxOutputTokens, setMaxOutputTokens] = useState<number | null>(
    initialPrefs.maxOutputTokens ?? null
  );
  const [boardTheme, setBoardTheme] = useState<BoardThemeId>(initialPrefs.boardTheme);
  const [timeControl, setTimeControl] = useState<TimeControlId>(initialPrefs.timeControl);
  const [sidePreference, setSidePreference] = useState<SidePreference>(initialPrefs.sidePreference);
  const [soundEnabled, setSoundEnabled] = useState(initialPrefs.soundEnabled);
  const [animationSpeed, setAnimationSpeed] = useState<AnimationSpeed>(initialPrefs.animationSpeed);
  const [showEvalBar, setShowEvalBar] = useState(initialPrefs.showEvalBar);
  const [showCoordinates, setShowCoordinates] = useState(initialPrefs.showCoordinates);
  const [stockfishEnabled, setStockfishEnabled] = useState(initialPrefs.stockfishEnabled ?? false);
  const [stockfishStrength, setStockfishStrength] = useState<StockfishStrengthId>(
    initialPrefs.stockfishStrength ?? 'master'
  );
  const [stockfishMode, setStockfishMode] = useState<StockfishMode>(
    initialPrefs.stockfishMode ?? 'api'
  );
  const [helperPersona, setHelperPersona] = useState<HelperPersona>(
    initialPrefs.helperPersona ?? 'stockfish'
  );
  const [activeLaserEvent, setActiveLaserEvent] = useState<ActiveLaserEvent | null>(null);
  const [levyCoinEvent, setLevyCoinEvent] = useState<LevyCoinEvent | null>(null);
  const [cursedAvatarActive, setCursedAvatarActive] = useState(false);
  const [laseredSquare, setLaseredSquare] = useState<Square | null>(null);
  const [laserEffectType, setLaserEffectType] = useState<'scorch' | 'heal'>('scorch');
  const [showMoveRatings, setShowMoveRatings] = useState<boolean>(
    initialPrefs.showMoveRatings ?? false
  );
  const [chessComUiConsentAccepted, setChessComUiConsentAccepted] = useState<boolean>(
    initialPrefs.chessComUiConsentAccepted ?? false
  );
  const [chessComUiEnabled, setChessComUiEnabled] = useState<boolean>(
    Boolean(initialPrefs.chessComUiConsentAccepted && initialPrefs.chessComUiEnabled)
  );
  const [pieceSet, setPieceSet] = useState<PieceSetId>(initialPrefs.pieceSet ?? 'maestro');
  const [consentModalOpen, setConsentModalOpen] = useState(false);

  // Firebase Auth & Account / Profile Picture state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [displayName, setDisplayName] = useState(initialGuestMeta.displayName);
  const [avatarKind, setAvatarKind] = useState<AvatarKind>(initialGuestMeta.avatarKind);
  const [avatarPreset, setAvatarPreset] = useState<string>(initialGuestMeta.avatarPreset);
  const [googlePhotoUrl, setGooglePhotoUrl] = useState('');
  const [customAvatarDataUrl, setCustomAvatarDataUrl] = useState<string | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  // Encrypted AES-256-GCM key vault state (CryptoKey lives strictly in memory ref)
  const [vaultMeta, setVaultMeta] = useState<VaultMetadata | null>(null);
  const [vaultStatus, setVaultStatus] = useState<VaultStatus>('uninitialized');
  const [encryptedRecords, setEncryptedRecords] = useState<EncryptedApiProfileRecord[]>([]);
  const [profiles, setProfiles] = useState<ApiProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(
    initialPrefs.activeProfileId ?? null
  );
  const [storageMode, setStorageMode] = useState<ProfileStorageMode>('indexeddb');
  const [focusVaultSignal, setFocusVaultSignal] = useState(0);
  const vaultKeyRef = useRef<CryptoKey | null>(null);
  const idleTimerRef = useRef<number | null>(null);

  // Model discovery state
  const [models, setModels] = useState<ModelOption[]>([]);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [fetchError, setFetchError] = useState<ApiErrorState | null>(null);
  const [fetchWarning, setFetchWarning] = useState<string | null>(null);
  const [modelsFetched, setModelsFetched] = useState(false);

  // UI state
  const [activeTab, setActiveTab] = useState<PanelTab>('game');
  const [focusApiKeySignal, setFocusApiKeySignal] = useState(0);
  const [flipped, setFlipped] = useState(initialPrefs.sidePreference === 'black');
  const [copiedPgn, setCopiedPgn] = useState(false);
  const [showGameOverModal, setShowGameOverModal] = useState(false);

  // Game state
  const [position, setPosition] = useState<GamePosition>(() => createInitialPosition());
  const [history, setHistory] = useState<MoveRecord[]>([]);
  const [viewPly, setViewPly] = useState(0);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [playerColor, setPlayerColor] = useState<Color>(() =>
    initialPrefs.sidePreference === 'black' ? 'b' : 'w'
  );
  const [gameStarted, setGameStarted] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  });
  const [gameResult, setGameResult] = useState<GameResult | null>(null);
  const [thinking, setThinking] = useState(false);
  const [stockfishThinking, setStockfishThinking] = useState(false);
  const [liveThoughts, setLiveThoughts] = useState('');
  const [liveThoughtsColor, setLiveThoughtsColor] = useState<Color | null>(null);
  const [liveThoughtsModel, setLiveThoughtsModel] = useState<string | null>(null);
  const [liveRatings, setLiveRatings] = useState<Record<number, MoveRating>>({});
  const [matchAnalysis, setMatchAnalysis] = useState<MatchAnalysis | null>(null);
  const [analyzingMatch, setAnalyzingMatch] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });
  const [runtimeError, setRuntimeError] = useState<ApiErrorState | null>(null);
  const [whiteClock, setWhiteClock] = useState(initialTc.initialSeconds);
  const [blackClock, setBlackClock] = useState(initialTc.initialSeconds);
  const [retryToken, setRetryToken] = useState(0);

  const snapshotsRef = useRef<PositionSnapshot[]>([]);
  const activeRequestRef = useRef<number>(0);
  const streamAbortRef = useRef<AbortController | null>(null);
  const stockfishAbortRef = useRef<AbortController | null>(null);
  const analysisAbortRef = useRef<AbortController | null>(null);
  const stockfishRef = useRef<StockfishClient | null>(null);
  const laserSeqRef = useRef<number>(0);
  const levyCoinSeqRef = useRef<number>(0);
  const cursedCooldownRef = useRef<number | null>(null);
  const scorchTimerRef = useRef<number | null>(null);
  const levyCoinTimerRef = useRef<number | null>(null);
  const bonusLaserPendingRef = useRef<{
    eventId: number;
    targetColor: Color;
    previewOnly: boolean;
    firstSquare: Square;
  } | null>(null);
  const positionRef = useRef<GamePosition>(position);
  positionRef.current = position;
  const displayedBoardRef = useRef<GamePosition['board']>(position.board);
  const handlePlayerMoveRef = useRef<(from: Square, to: Square, promotion?: PieceType) => void>(
    () => {}
  );

  // Tournament AI vs AI state
  const [tournamentRunning, setTournamentRunning] = useState(false);
  const [tournamentPaused, setTournamentPaused] = useState(false);
  const [showTournamentCutscene, setShowTournamentCutscene] = useState(false);
  const [matchSpeedMs, setMatchSpeedMs] = useState(2500);
  const [tournamentCommentary, setTournamentCommentary] = useState<string[]>([]);
  const [thinkingWhite, setThinkingWhite] = useState(false);
  const [thinkingBlack, setThinkingBlack] = useState(false);

  const [whiteConfig, setWhiteConfig] = useState<AiModelConfig>({
    name: 'White LLM',
    baseUrl: 'https://api.apillmfree.com/v1',
    apiKey: '0000000000',
    model: '',
    effort: 'auto',
    maxOutputTokens: null,
  });

  const [blackConfig, setBlackConfig] = useState<AiModelConfig>({
    name: 'Black LLM',
    baseUrl: 'https://api.apillmfree.com/v1',
    apiKey: '0000000000',
    model: '',
    effort: 'auto',
    maxOutputTokens: null,
  });



  const toLockedViewProfiles = useCallback(
    (records: EncryptedApiProfileRecord[]): ApiProfile[] =>
      sortProfiles(
        records.map((r) => ({
          id: r.id,
          name: r.name,
          baseUrl: r.baseUrl,
          apiKey: '',
          keyHint: r.keyHint,
          model: r.model,
          effort: r.effort,
          cipherKey: r.cipherKey,
          iv: r.iv,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
          lastUsedAt: r.lastUsedAt,
        }))
      ),
    []
  );

  const lockVault = useCallback(
    (clearActiveSessionKey: boolean) => {
      vaultKeyRef.current = null;
      if (clearActiveSessionKey) {
        setApiKey('');
      }
      setProfiles((prev) => prev.map((p) => ({ ...p, apiKey: '' })));
      setVaultStatus((cur) => (cur === 'uninitialized' ? 'uninitialized' : 'locked'));
    },
    []
  );

  // Listen to Firebase Auth state and load encrypted cloud or guest vault
  useEffect(() => {
    let alive = true;
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!alive) return;
      // Clear decrypted key material immediately when switching auth context
      vaultKeyRef.current = null;
      setApiKey('');
      setAuthUser(user);

      try {
        if (user) {
          const [cloudUser, cloudProfiles, customImg] = await Promise.all([
            getOrCreateCloudUserProfile({
              uid: user.uid,
              defaultDisplayName: user.displayName || user.email?.split('@')[0] || 'Player',
              googlePhotoUrl: user.photoURL,
            }),
            listCloudEncryptedProfiles(user.uid),
            loadCustomAvatar(user.uid),
          ]);
          if (!alive) return;

          setDisplayName(cloudUser.displayName);
          setAvatarKind(cloudUser.avatarKind);
          setAvatarPreset(cloudUser.avatarPreset);
          setGooglePhotoUrl(cloudUser.googlePhotoUrl);
          setCustomAvatarDataUrl(customImg);
          setStorageMode('cloud');
          setEncryptedRecords(cloudProfiles);
          setProfiles(toLockedViewProfiles(cloudProfiles));

          const candidateMeta: VaultMetadata = {
            salt: cloudUser.vaultSalt,
            verifierCipher: cloudUser.vaultVerifierCipher,
            verifierIv: cloudUser.vaultVerifierIv,
            iterations: cloudUser.vaultIterations,
          };
          if (isValidVaultMetadata(candidateMeta)) {
            setVaultMeta(candidateMeta);
            setVaultStatus('locked');
          } else {
            setVaultMeta(null);
            setVaultStatus('uninitialized');
          }
        } else {
          const guestMeta = loadGuestDisplayMeta();
          const [localMeta, localData, customImg] = await Promise.all([
            loadLocalVaultMetadata(),
            listLocalEncryptedProfiles(),
            loadCustomAvatar('guest'),
          ]);
          if (!alive) return;

          setDisplayName(guestMeta.displayName);
          setAvatarKind(guestMeta.avatarKind);
          setAvatarPreset(guestMeta.avatarPreset);
          setGooglePhotoUrl('');
          setCustomAvatarDataUrl(customImg);
          setStorageMode(localData.mode);
          setEncryptedRecords(localData.profiles);
          setProfiles(toLockedViewProfiles(localData.profiles));
          setVaultMeta(localMeta);
          setVaultStatus(localMeta ? 'locked' : 'uninitialized');
        }
      } catch (err) {
        console.error('Failed loading user vault:', err);
        if (!alive) return;
        const localData = await listLocalEncryptedProfiles();
        if (!alive) return;
        setStorageMode(localData.mode);
        setEncryptedRecords(localData.profiles);
        setProfiles(toLockedViewProfiles(localData.profiles));
      } finally {
        if (alive) setAuthLoading(false);
      }
    });

    return () => {
      alive = false;
      unsub();
    };
  }, [toLockedViewProfiles]);

  // Idle auto-lock (15 min) while vault is unlocked
  useEffect(() => {
    if (vaultStatus !== 'unlocked') {
      if (idleTimerRef.current) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      return;
    }

    const resetTimer = () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = window.setTimeout(() => {
        lockVault(true);
      }, VAULT_IDLE_LOCK_MS);
    };

    resetTimer();
    window.addEventListener('pointerdown', resetTimer, { passive: true });
    window.addEventListener('keydown', resetTimer, { passive: true });
    return () => {
      if (idleTimerRef.current) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      window.removeEventListener('pointerdown', resetTimer);
      window.removeEventListener('keydown', resetTimer);
    };
  }, [vaultStatus, lockVault]);

  // Persist non-sensitive preferences (only activeProfileId reference, never raw API key)
  useEffect(() => {
    savePreferences({
      baseUrl,
      model,
      effort,
      boardTheme,
      timeControl,
      sidePreference,
      soundEnabled,
      animationSpeed,
      showEvalBar,
      showCoordinates,
      activeProfileId,
      stockfishEnabled,
      stockfishStrength,
      stockfishMode,
      helperPersona,
      maxOutputTokens,
      showMoveRatings,
      chessComUiEnabled,
      chessComUiConsentAccepted,
      pieceSet,
    });
  }, [
    baseUrl,
    model,
    effort,
    boardTheme,
    timeControl,
    sidePreference,
    soundEnabled,
    animationSpeed,
    showEvalBar,
    showCoordinates,
    activeProfileId,
    stockfishEnabled,
    stockfishStrength,
    stockfishMode,
    helperPersona,
    maxOutputTokens,
    showMoveRatings,
    chessComUiEnabled,
    chessComUiConsentAccepted,
    pieceSet,
  ]);

  // Sync HTML data-ui-skin for fonts & theme chrome
  useEffect(() => {
    document.documentElement.dataset.uiSkin = chessComUiEnabled ? 'chesscom' : 'default';
  }, [chessComUiEnabled]);

  // Sync document.body.dataset.state for clean lifecycle tracking
  useEffect(() => {
    if (gameResult) {
      document.body.dataset.state = 'gameover';
    } else if (gameStarted) {
      document.body.dataset.state = 'playing';
    } else {
      document.body.dataset.state = 'title';
    }
  }, [gameStarted, gameResult]);

  const apiConnected = Boolean(apiKey.trim() && baseUrl.trim() && model.trim());
  const activeTimeControl = getTimeControlConfig(timeControl);
  const showClocks = activeTimeControl.initialSeconds > 0;
  const theme = useMemo(() => {
    const base = BOARD_THEMES[boardTheme];
    if (chessComUiEnabled && boardTheme === 'green') {
      return {
        ...base,
        light: '#eeeed2',
        dark: '#769656',
        lightLabel: '#769656',
        darkLabel: '#eeeed2',
        lastMoveLight: '#f6f669',
        lastMoveDark: '#baca44',
        selectedLight: '#f6f669',
        selectedDark: '#baca44',
      };
    }
    return base;
  }, [boardTheme, chessComUiEnabled]);
  const opponentColor = oppositeColor(playerColor);

  const isViewingLive = viewPly === history.length;
  const displayedBoard = useMemo(() => {
    if (viewPly === 0) return createInitialPosition().board;
    if (isViewingLive) return position.board;
    return history[viewPly - 1]?.boardAfter || position.board;
  }, [viewPly, isViewingLive, history, position.board]);
  displayedBoardRef.current = displayedBoard;

  const lastMove = viewPly > 0 ? history[viewPly - 1] : null;

  const legalMoves = useMemo(() => {
    if (!isViewingLive || gameResult) return [];
    return generateLegalMoves(position);
  }, [isViewingLive, gameResult, position]);

  const { capturedByWhite, capturedByBlack, materialAdvantage } = useMemo(
    () => computeCapturedAndMaterial(displayedBoard),
    [displayedBoard]
  );

  const tournamentActive = tournamentRunning || tournamentPaused || showTournamentCutscene;

  const thoughtsCount = useMemo(
    () =>
      history.filter(
        (m) => (tournamentActive || m.color === opponentColor) && m.thoughts && m.thoughts.trim()
      ).length,
    [history, opponentColor, tournamentActive]
  );

  // Clocks tick while actively playing
  useEffect(() => {
    if (!gameStarted || gameResult || !showClocks) return;
    if (showTournamentCutscene || tournamentPaused || activeLaserEvent || levyCoinEvent) return;
    if (history.length === 0) return;

    const interval = window.setInterval(() => {
      if (position.turn === 'w') {
        setWhiteClock((prev) => Math.max(0, prev - 0.1));
      } else {
        setBlackClock((prev) => Math.max(0, prev - 0.1));
      }
    }, 100);

    return () => window.clearInterval(interval);
  }, [gameStarted, gameResult, showClocks, history.length, position.turn, showTournamentCutscene, tournamentPaused, activeLaserEvent, levyCoinEvent]);

  // Detect flag fall cleanly outside state updater functions
  useEffect(() => {
    if (!gameStarted || gameResult || !showClocks || history.length === 0) return;
    if (showTournamentCutscene || tournamentPaused) return;
    if (whiteClock <= 0) {
      setGameResult({ status: 'timeout', winner: 'b', reason: 'Timeout' });
      setShowGameOverModal(true);
      playGameEndSound(soundEnabled, playerColor === 'b');
    } else if (blackClock <= 0) {
      setGameResult({ status: 'timeout', winner: 'w', reason: 'Timeout' });
      setShowGameOverModal(true);
      playGameEndSound(soundEnabled, playerColor === 'w');
    }
  }, [
    whiteClock,
    blackClock,
    gameStarted,
    gameResult,
    showClocks,
    history.length,
    soundEnabled,
    playerColor,
    showTournamentCutscene,
    tournamentPaused,
  ]);

  const playSoundForMove = useCallback(
    (isCapture: boolean, isCastle: boolean, inCheck: boolean, capturedPiece?: PieceType | null) => {
      if (inCheck) {
        playCheckSound(soundEnabled);
      } else if (isCastle) {
        playCastleSound(soundEnabled);
      } else if (isCapture) {
        playCaptureSound(soundEnabled, capturedPiece ?? undefined);
      } else {
        playMoveSound(soundEnabled);
      }
    },
    [soundEnabled]
  );

  const finishGameIfNeeded = useCallback(
    (pos: GamePosition): boolean => {
      const outcome = evaluateGameResult(pos);
      if (outcome) {
        const helperPreventsKingLoss =
          !tournamentActive &&
          stockfishEnabled &&
          (helperPersona === 'levy' || helperPersona === 'mittens');
        if (
          helperPreventsKingLoss &&
          outcome.status === 'king_captured' &&
          outcome.winner !== playerColor
        ) {
          return false;
        }
        setGameResult(outcome);
        setShowGameOverModal(true);
        if (outcome.status === 'checkmate') {
          playCheckmateSound(soundEnabled, outcome.winner === playerColor);
        } else {
          playGameEndSound(soundEnabled, outcome.winner === playerColor);
        }
        return true;
      }
      return false;
    },
    [soundEnabled, playerColor, stockfishEnabled, helperPersona, tournamentActive]
  );

  const startNewGame = useCallback(
    (overrideSide?: SidePreference, options?: { keepTournament?: boolean }) => {
      activeRequestRef.current += 1;
      streamAbortRef.current?.abort();
      streamAbortRef.current = null;
      stockfishAbortRef.current?.abort();
      stockfishAbortRef.current = null;
      analysisAbortRef.current?.abort();
      analysisAbortRef.current = null;
      stockfishRef.current?.stop();
      setStockfishThinking(false);
      setThinkingWhite(false);
      setThinkingBlack(false);
      setLiveThoughts('');
      setLiveThoughtsColor(null);
      setLiveThoughtsModel(null);
      setLiveRatings({});
      setMatchAnalysis(null);
      setAnalyzingMatch(false);
      setAnalysisProgress({ done: 0, total: 0 });
      setActiveLaserEvent(null);
      setLevyCoinEvent(null);
      setCursedAvatarActive(false);
      setLaseredSquare(null);
      setLaserEffectType('scorch');
      bonusLaserPendingRef.current = null;
      if (cursedCooldownRef.current !== null) {
        window.clearTimeout(cursedCooldownRef.current);
        cursedCooldownRef.current = null;
      }
      if (scorchTimerRef.current !== null) {
        window.clearTimeout(scorchTimerRef.current);
        scorchTimerRef.current = null;
      }
      if (levyCoinTimerRef.current !== null) {
        window.clearTimeout(levyCoinTimerRef.current);
        levyCoinTimerRef.current = null;
      }

      if (!options?.keepTournament) {
        setTournamentRunning(false);
        setTournamentPaused(false);
        setShowTournamentCutscene(false);
      }

      const chosenSide = resolveSide(overrideSide ?? sidePreference);
      const tc = getTimeControlConfig(timeControl);
      setPlayerColor(chosenSide);
      setFlipped(options?.keepTournament ? false : chosenSide === 'b');
      setPosition(createInitialPosition());
      setHistory([]);
      setViewPly(0);
      setSelectedSquare(null);
      setGameResult(null);
      setShowGameOverModal(false);
      setRuntimeError(null);
      setThinking(false);
      setWhiteClock(tc.initialSeconds);
      setBlackClock(tc.initialSeconds);
      setGameStarted(true);
      if (!options?.keepTournament) {
        setActiveTab('game');
      }
      snapshotsRef.current = [];
    },
    [sidePreference, timeControl]
  );

  const triggerLaserSequence = useCallback(
    (
      targetBoard: GamePosition['board'],
      targetColor: Color,
      persona: Exclude<HelperPersona, 'stockfish'>,
      options: {
        previewOnly?: boolean;
        illegalSquare?: Square | null;
        isHeal?: boolean;
        targetSquare?: Square;
        isBonusFollowup?: boolean;
        excludeSquares?: Square[];
      } = {}
    ) => {
      const {
        previewOnly = false,
        illegalSquare = null,
        isHeal = false,
        targetSquare: explicitSquare,
        isBonusFollowup = false,
        excludeSquares = [],
      } = options;

      if (isHeal && explicitSquare) {
        const id = ++laserSeqRef.current;
        if (cursedCooldownRef.current !== null) {
          window.clearTimeout(cursedCooldownRef.current);
          cursedCooldownRef.current = null;
        }
        setLaserEffectType('heal');
        setCursedAvatarActive(true);
        setActiveLaserEvent({
          id,
          persona,
          targetSquare: explicitSquare,
          targetColor,
          previewOnly,
          sparedKing: false,
          isHeal: true,
        });
        return;
      }

      setLaserEffectType('scorch');
      const target = pickLaserTargetSquare(targetBoard, targetColor, persona, {
        illegalSquare,
        previewFallback: previewOnly,
        excludeSquares,
      });
      if (!target && !previewOnly) {
        // Neither Levy nor Mittens can laser the King; spare it cleanly
        const id = ++laserSeqRef.current;
        if (cursedCooldownRef.current !== null) {
          window.clearTimeout(cursedCooldownRef.current);
          cursedCooldownRef.current = null;
        }
        setCursedAvatarActive(true);
        setActiveLaserEvent({
          id,
          persona,
          targetSquare: null,
          targetColor,
          previewOnly,
          sparedKing: true,
          isHeal: false,
        });
        return;
      }
      if (!target) return;

      if (cursedCooldownRef.current !== null) {
        window.clearTimeout(cursedCooldownRef.current);
        cursedCooldownRef.current = null;
      }
      setCursedAvatarActive(true);

      // Buffed Levy: 0.5s coin roll cutscene when offensive laser activates (50% chance for a 2nd laser)
      if (persona === 'levy' && !isBonusFollowup) {
        if (levyCoinTimerRef.current !== null) {
          window.clearTimeout(levyCoinTimerRef.current);
          levyCoinTimerRef.current = null;
        }
        bonusLaserPendingRef.current = null;
        const wonBonus = rollLevyBonusLaser();
        const coinId = ++levyCoinSeqRef.current;
        playCoinFlipSound(soundEnabled, wonBonus);
        setLevyCoinEvent({ id: coinId, result: wonBonus ? 'heads' : 'tails' });

        const laserId = ++laserSeqRef.current;
        levyCoinTimerRef.current = window.setTimeout(() => {
          levyCoinTimerRef.current = null;
          setLevyCoinEvent((cur) => (cur?.id === coinId ? null : cur));
          if (wonBonus) {
            bonusLaserPendingRef.current = {
              eventId: laserId,
              targetColor,
              previewOnly,
              firstSquare: target.square,
            };
          }
          setActiveLaserEvent({
            id: laserId,
            persona,
            targetSquare: target.square,
            targetColor,
            previewOnly,
            sparedKing: false,
            isHeal: false,
          });
        }, 500);
        return;
      }

      const id = ++laserSeqRef.current;
      setActiveLaserEvent({
        id,
        persona,
        targetSquare: target.square,
        targetColor,
        previewOnly,
        sparedKing: false,
        isHeal: false,
      });
    },
    [soundEnabled]
  );

  const handleLaserImpact = useCallback(
    (event: ActiveLaserEvent) => {
      if (!event.targetSquare || event.sparedKing) return;
      setLaserEffectType(event.isHeal ? 'heal' : 'scorch');
      setLaseredSquare(event.targetSquare);
      if (scorchTimerRef.current !== null) {
        window.clearTimeout(scorchTimerRef.current);
      }
      scorchTimerRef.current = window.setTimeout(() => {
        setLaseredSquare((cur) => (cur === event.targetSquare ? null : cur));
      }, 1600);

      if (event.isHeal) {
        if (event.previewOnly) return;
        const currentPos = positionRef.current;
        const { nextPosition } = healKingAndReplaceOpponentPieces(currentPos, event.targetSquare, playerColor);
        setPosition(nextPosition);
        positionRef.current = nextPosition;

        // Sync the latest history snapshot board/FEN so Review & undo reflect the resurrection
        setHistory((prev) => {
          if (prev.length === 0) return prev;
          const copy = [...prev];
          const last = copy[copy.length - 1];
          copy[copy.length - 1] = {
            ...last,
            boardAfter: cloneBoard(nextPosition.board),
            fenAfter: toFen(nextPosition),
          };
          return copy;
        });
        return;
      }

      if (event.previewOnly) return;

      const currentPos = positionRef.current;
      const { nextPosition, removedPiece } = removePieceAtSquare(currentPos, event.targetSquare);
      if (!removedPiece) return;

      setPosition(nextPosition);
      positionRef.current = nextPosition;

      // Sync the latest history snapshot board/FEN so Review & undo reflect the vaporization
      setHistory((prev) => {
        if (prev.length === 0) return prev;
        const copy = [...prev];
        const last = copy[copy.length - 1];
        copy[copy.length - 1] = {
          ...last,
          boardAfter: cloneBoard(nextPosition.board),
          fenAfter: toFen(nextPosition),
        };
        return copy;
      });

      if (removedPiece.type === 'k') {
        const botName = CURSED_BOT_META[event.persona].cursedName;
        setGameResult({
          status: 'king_captured',
          winner: playerColor,
          reason: `King vaporized by ${botName}`,
        });
        setShowGameOverModal(true);
        playGameEndSound(soundEnabled, true);
      } else {
        finishGameIfNeeded(nextPosition);
      }
    },
    [playerColor, soundEnabled, finishGameIfNeeded]
  );

  const handleLaserComplete = useCallback(
    (event: ActiveLaserEvent) => {
      setActiveLaserEvent((cur) => (cur?.id === event.id ? null : cur));

      const pendingBonus = bonusLaserPendingRef.current;
      if (pendingBonus && pendingBonus.eventId === event.id) {
        bonusLaserPendingRef.current = null;
        const boardForBonus = pendingBonus.previewOnly
          ? displayedBoardRef.current
          : positionRef.current.board;
        const excludeSquares = pendingBonus.previewOnly ? [pendingBonus.firstSquare] : [];
        const secondTarget = pickLaserTargetSquare(boardForBonus, pendingBonus.targetColor, 'levy', {
          previewFallback: pendingBonus.previewOnly,
          excludeSquares,
        });
        if (secondTarget) {
          triggerLaserSequence(boardForBonus, pendingBonus.targetColor, 'levy', {
            previewOnly: pendingBonus.previewOnly,
            isBonusFollowup: true,
            excludeSquares,
          });
          return;
        }
      }

      if (cursedCooldownRef.current !== null) {
        window.clearTimeout(cursedCooldownRef.current);
      }
      cursedCooldownRef.current = window.setTimeout(() => {
        setCursedAvatarActive(false);
      }, 1800);
    },
    [triggerLaserSequence]
  );

  // Dispose Stockfish Web Worker and abort streams cleanly on unmount
  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
      stockfishAbortRef.current?.abort();
      analysisAbortRef.current?.abort();
      stockfishRef.current?.dispose();
      stockfishRef.current = null;
      if (cursedCooldownRef.current !== null) window.clearTimeout(cursedCooldownRef.current);
      if (scorchTimerRef.current !== null) window.clearTimeout(scorchTimerRef.current);
      if (levyCoinTimerRef.current !== null) window.clearTimeout(levyCoinTimerRef.current);
    };
  }, []);

  const handleToggleStockfish = useCallback(() => {
    setStockfishEnabled((prev) => {
      const next = !prev;
      if (!next) {
        stockfishAbortRef.current?.abort();
        stockfishAbortRef.current = null;
        stockfishRef.current?.stop();
        setStockfishThinking(false);
        setActiveLaserEvent(null);
        setLevyCoinEvent(null);
        setCursedAvatarActive(false);
        bonusLaserPendingRef.current = null;
        if (levyCoinTimerRef.current !== null) {
          window.clearTimeout(levyCoinTimerRef.current);
          levyCoinTimerRef.current = null;
        }
      }
      return next;
    });
  }, []);

  const handleFetchModels = useCallback(async () => {
    setFetchError(null);
    setFetchWarning(null);

    const urlCheck = validateBaseUrl(baseUrl);
    if (!urlCheck.ok) {
      setFetchError({ code: 'invalid_url', message: urlCheck.message });
      return;
    }

    if (!apiKey.trim()) {
      setFetchError({
        code: 'missing_key',
        message: 'Enter your API key before fetching models.',
      });
      return;
    }

    setBaseUrl(urlCheck.url);
    setFetchingModels(true);

    try {
      const res = await fetch('/api/llm/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: urlCheck.url,
          apiKey: apiKey.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.error) {
        setModelsFetched(false);
        setFetchError(
          data?.error || {
            code: 'bad_response',
            message: `Failed to fetch models (status ${res.status}). Check your Base URL and API key.`,
            status: res.status,
          }
        );
        return;
      }

      const list: ModelOption[] = Array.isArray(data?.models) ? data.models : [];
      setModels(list);
      setModelsFetched(true);
      if (data?.warning) {
        setFetchWarning(data.warning);
      }
      if (list.length > 0 && (!model.trim() || !list.some((m) => m.id === model.trim()))) {
        setModel(list[0].id);
      }
      setRuntimeError(null);
    } catch {
      setModelsFetched(false);
      setFetchError({
        code: 'network',
        message: 'Network error while reaching the server. Please try again.',
      });
    } finally {
      setFetchingModels(false);
    }
  }, [baseUrl, apiKey, model]);

  const handleRequestUnlockVault = useCallback(() => {
    setActiveTab('api');
    setFocusVaultSignal((n) => n + 1);
  }, []);

  const handleCreateVault = useCallback(
    async (passphrase: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const { metadata, key } = await createVault(passphrase);
        if (authUser) {
          await saveCloudVaultMetadata(authUser.uid, metadata);
          setStorageMode('cloud');
        } else {
          const mode = await saveLocalVaultMetadata(metadata);
          setStorageMode(mode);
        }
        vaultKeyRef.current = key;
        setVaultMeta(metadata);
        setVaultStatus('unlocked');
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not create encrypted vault.',
        };
      }
    },
    [authUser]
  );

  const handleUnlockVault = useCallback(
    async (passphrase: string): Promise<{ ok: boolean; error?: string }> => {
      if (!vaultMeta) {
        return { ok: false, error: 'No vault exists yet. Create one first.' };
      }
      const key = await unlockVault(passphrase, vaultMeta);
      if (!key) {
        return { ok: false, error: 'Incorrect vault passphrase. Please try again.' };
      }
      vaultKeyRef.current = key;

      const decrypted: ApiProfile[] = [];
      for (const rec of encryptedRecords) {
        let plainKey = '';
        try {
          plainKey = await decryptSecret(key, { cipher: rec.cipherKey, iv: rec.iv });
        } catch {
          plainKey = '';
        }
        decrypted.push({
          id: rec.id,
          name: rec.name,
          baseUrl: rec.baseUrl,
          apiKey: plainKey,
          keyHint: rec.keyHint,
          model: rec.model,
          effort: rec.effort,
          cipherKey: rec.cipherKey,
          iv: rec.iv,
          createdAt: rec.createdAt,
          updatedAt: rec.updatedAt,
          lastUsedAt: rec.lastUsedAt,
        });
      }

      const sorted = sortProfiles(decrypted);
      setProfiles(sorted);
      setVaultStatus('unlocked');

      const preferred =
        (activeProfileId && sorted.find((p) => p.id === activeProfileId)) || sorted[0] || null;
      if (preferred && preferred.apiKey) {
        setBaseUrl(preferred.baseUrl);
        setApiKey(preferred.apiKey);
        setModel(preferred.model);
        setEffort(preferred.effort);
        setActiveProfileId(preferred.id);
      }

      return { ok: true };
    },
    [vaultMeta, encryptedRecords, activeProfileId]
  );

  const handleSelectProfile = useCallback(
    (profile: ApiProfile) => {
      if (vaultStatus !== 'unlocked' || !vaultKeyRef.current) {
        handleRequestUnlockVault();
        return;
      }

      setBaseUrl(profile.baseUrl);
      setApiKey(profile.apiKey);
      setModel(profile.model);
      setEffort(profile.effort);
      setActiveProfileId(profile.id);
      setFetchError(null);
      setFetchWarning(null);
      setRuntimeError(null);
      if (normalizeBaseUrl(profile.baseUrl) !== normalizeBaseUrl(baseUrl)) {
        setModels([]);
        setModelsFetched(false);
      }

      const now = Date.now();
      setProfiles((prev) =>
        sortProfiles(prev.map((p) => (p.id === profile.id ? { ...p, lastUsedAt: now } : p)))
      );
      setEncryptedRecords((prev) =>
        prev.map((r) => (r.id === profile.id ? { ...r, lastUsedAt: now } : r))
      );

      if (authUser) {
        void updateCloudEncryptedProfile(authUser.uid, profile.id, { lastUsedAt: now });
      } else {
        const existingRec = encryptedRecords.find((r) => r.id === profile.id);
        if (existingRec) {
          void putLocalEncryptedProfile({ ...existingRec, lastUsedAt: now }).then((mode) =>
            setStorageMode(mode)
          );
        }
      }
    },
    [baseUrl, vaultStatus, authUser, encryptedRecords, handleRequestUnlockVault]
  );

  const handleSaveNewProfile = useCallback(
    async (name: string): Promise<{ ok: boolean; error?: string }> => {
      const vaultKey = vaultKeyRef.current;
      if (!vaultKey || vaultStatus !== 'unlocked') {
        handleRequestUnlockVault();
        return { ok: false, error: 'Unlock your encrypted vault before saving presets.' };
      }
      const check = validateProfileInput({ name, baseUrl, apiKey, model, effort });
      if (!check.ok) {
        return { ok: false, error: check.message };
      }
      const now = Date.now();
      const id = generateProfileId();
      try {
        const encrypted = await encryptSecret(vaultKey, check.value.apiKey);
        const ownerId = authUser?.uid || 'guest';
        const encRecord: EncryptedApiProfileRecord = {
          id,
          ownerId,
          name: check.value.name,
          baseUrl: check.value.baseUrl,
          model: check.value.model,
          effort: check.value.effort,
          keyHint: check.value.keyHint,
          cipherKey: encrypted.cipher,
          iv: encrypted.iv,
          createdAt: now,
          updatedAt: now,
          lastUsedAt: now,
        };
        if (authUser) {
          await createCloudEncryptedProfile(authUser.uid, encRecord);
          setStorageMode('cloud');
        } else {
          const mode = await putLocalEncryptedProfile(encRecord);
          setStorageMode(mode);
        }
        const viewRecord: ApiProfile = {
          id,
          name: encRecord.name,
          baseUrl: encRecord.baseUrl,
          apiKey: check.value.apiKey,
          keyHint: encRecord.keyHint,
          model: encRecord.model,
          effort: encRecord.effort,
          cipherKey: encRecord.cipherKey,
          iv: encRecord.iv,
          createdAt: now,
          updatedAt: now,
          lastUsedAt: now,
        };
        setEncryptedRecords((prev) => [encRecord, ...prev]);
        setProfiles((prev) => sortProfiles([viewRecord, ...prev]));
        setActiveProfileId(id);
        setBaseUrl(encRecord.baseUrl);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Could not encrypt and save this profile.' };
      }
    },
    [vaultStatus, authUser, baseUrl, apiKey, model, effort, handleRequestUnlockVault]
  );

  const handleUpdateActiveProfile = useCallback(
    async (name?: string): Promise<{ ok: boolean; error?: string }> => {
      const vaultKey = vaultKeyRef.current;
      if (!vaultKey || vaultStatus !== 'unlocked') {
        handleRequestUnlockVault();
        return { ok: false, error: 'Unlock your encrypted vault first.' };
      }
      const existing = profiles.find((p) => p.id === activeProfileId);
      const existingEnc = encryptedRecords.find((r) => r.id === activeProfileId);
      if (!existing || !existingEnc) {
        return { ok: false, error: 'Select a saved profile first.' };
      }
      const check = validateProfileInput({
        name: name ?? existing.name,
        baseUrl,
        apiKey,
        model,
        effort,
      });
      if (!check.ok) {
        return { ok: false, error: check.message };
      }
      const now = Date.now();
      try {
        const encrypted = await encryptSecret(vaultKey, check.value.apiKey);
        const updatedEnc: EncryptedApiProfileRecord = {
          ...existingEnc,
          name: check.value.name,
          baseUrl: check.value.baseUrl,
          model: check.value.model,
          effort: check.value.effort,
          keyHint: check.value.keyHint,
          cipherKey: encrypted.cipher,
          iv: encrypted.iv,
          updatedAt: now,
          lastUsedAt: now,
        };
        if (authUser) {
          await updateCloudEncryptedProfile(authUser.uid, updatedEnc.id, {
            name: updatedEnc.name,
            baseUrl: updatedEnc.baseUrl,
            model: updatedEnc.model,
            effort: updatedEnc.effort,
            keyHint: updatedEnc.keyHint,
            cipherKey: updatedEnc.cipherKey,
            iv: updatedEnc.iv,
            lastUsedAt: now,
          });
          setStorageMode('cloud');
        } else {
          const mode = await putLocalEncryptedProfile(updatedEnc);
          setStorageMode(mode);
        }
        const updatedView: ApiProfile = {
          ...existing,
          name: updatedEnc.name,
          baseUrl: updatedEnc.baseUrl,
          apiKey: check.value.apiKey,
          keyHint: updatedEnc.keyHint,
          model: updatedEnc.model,
          effort: updatedEnc.effort,
          cipherKey: updatedEnc.cipherKey,
          iv: updatedEnc.iv,
          updatedAt: now,
          lastUsedAt: now,
        };
        setEncryptedRecords((prev) => prev.map((r) => (r.id === updatedEnc.id ? updatedEnc : r)));
        setProfiles((prev) => sortProfiles(prev.map((p) => (p.id === updatedView.id ? updatedView : p))));
        setBaseUrl(updatedEnc.baseUrl);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Could not update encrypted profile.' };
      }
    },
    [vaultStatus, profiles, encryptedRecords, activeProfileId, authUser, baseUrl, apiKey, model, effort, handleRequestUnlockVault]
  );

  const handleRenameProfile = useCallback(
    async (id: string, rawName: string): Promise<{ ok: boolean; error?: string }> => {
      const cleaned = sanitizeProfileName(rawName);
      if (!cleaned) return { ok: false, error: 'Enter a preset name.' };
      const existingEnc = encryptedRecords.find((r) => r.id === id);
      if (!existingEnc) return { ok: false, error: 'Profile not found.' };
      const now = Date.now();
      try {
        if (authUser) {
          await updateCloudEncryptedProfile(authUser.uid, id, { name: cleaned });
          setStorageMode('cloud');
        } else {
          const mode = await putLocalEncryptedProfile({ ...existingEnc, name: cleaned, updatedAt: now });
          setStorageMode(mode);
        }
        setEncryptedRecords((prev) =>
          prev.map((r) => (r.id === id ? { ...r, name: cleaned, updatedAt: now } : r))
        );
        setProfiles((prev) =>
          sortProfiles(prev.map((p) => (p.id === id ? { ...p, name: cleaned, updatedAt: now } : p)))
        );
        return { ok: true };
      } catch {
        return { ok: false, error: 'Could not rename profile.' };
      }
    },
    [encryptedRecords, authUser]
  );

  const handleDeleteProfile = useCallback(
    async (id: string) => {
      if (authUser) {
        await deleteCloudEncryptedProfile(authUser.uid, id);
      } else {
        const mode = await deleteLocalEncryptedProfile(id);
        setStorageMode(mode);
      }
      setEncryptedRecords((prev) => prev.filter((r) => r.id !== id));
      setProfiles((prev) => prev.filter((p) => p.id !== id));
      setActiveProfileId((cur) => (cur === id ? null : cur));
    },
    [authUser]
  );

  const handleClearAllProfiles = useCallback(async () => {
    if (authUser) {
      await Promise.all(encryptedRecords.map((r) => deleteCloudEncryptedProfile(authUser.uid, r.id)));
    } else {
      const mode = await clearAllLocalEncryptedProfiles();
      setStorageMode(mode);
    }
    setEncryptedRecords([]);
    setProfiles([]);
    setActiveProfileId(null);
  }, [authUser, encryptedRecords]);

  // Account & Avatar handlers
  const handleSignInGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const handleSignOut = useCallback(async () => {
    lockVault(true);
    setActiveProfileId(null);
    setProfileModalOpen(false);
    await signOut(auth);
  }, [lockVault]);

  const handleSaveUserProfile = useCallback(
    async (updates: { displayName: string; avatarKind: AvatarKind; avatarPreset: string }) => {
      const safeName = updates.displayName.trim().slice(0, 60) || 'Player';
      const safeGoogle = validatePhotoUrl(googlePhotoUrl);
      if (authUser) {
        await updateCloudUserDisplay(authUser.uid, {
          displayName: safeName,
          avatarKind: updates.avatarKind,
          avatarPreset: updates.avatarPreset,
          googlePhotoUrl: safeGoogle,
        });
      } else {
        saveGuestDisplayMeta({
          displayName: safeName,
          avatarKind: updates.avatarKind === 'custom' ? 'custom' : 'preset',
          avatarPreset: updates.avatarPreset as typeof DEFAULT_AVATAR_PRESET,
        });
      }
      setDisplayName(safeName);
      setAvatarKind(updates.avatarKind);
      setAvatarPreset(updates.avatarPreset);
    },
    [authUser, googlePhotoUrl]
  );

  const handleUploadCustomAvatar = useCallback(
    async (dataUrl: string) => {
      const ownerKey = authUser?.uid || 'guest';
      await saveCustomAvatar(ownerKey, dataUrl);
      setCustomAvatarDataUrl(dataUrl);
    },
    [authUser]
  );

  const handleRemoveCustomAvatar = useCallback(async () => {
    const ownerKey = authUser?.uid || 'guest';
    await deleteCustomAvatar(ownerKey);
    setCustomAvatarDataUrl(null);
  }, [authUser]);

  const handlePlayerMove = useCallback(
    (from: Square, to: Square, promotion?: PieceType) => {
      if (!isViewingLive || gameResult) return;
      if (position.turn !== playerColor) return;

      const matching = legalMoves.filter((m) => m.from === from && m.to === to);
      if (matching.length === 0) return;

      const chosen = promotion
        ? matching.find((m) => m.promotion === promotion) || matching[0]
        : matching.find((m) => !m.promotion || m.promotion === 'q') || matching[0];

      snapshotsRef.current.push({
        pos: position,
        history,
        whiteClock,
        blackClock,
      });

      const nextPos = applyLegalMove(position, chosen);
      const record: MoveRecord = {
        ply: history.length + 1,
        color: playerColor,
        san: chosen.san,
        from: chosen.from,
        to: chosen.to,
        captured: chosen.captured || null,
        isCastling: Boolean(chosen.isCastling),
        fenAfter: toFen(nextPos),
        boardAfter: cloneBoard(nextPos.board),
        lastMoveFrom: chosen.from,
        lastMoveTo: chosen.to,
        inCheck: isInCheck(nextPos.board, nextPos.turn),
        wasStandardLegal: true,
      };

      const newHistory = [...history, record];
      setGameStarted(true);
      setPosition(nextPos);
      setHistory(newHistory);
      setViewPly(newHistory.length);
      setSelectedSquare(null);
      setRuntimeError(null);

      if (activeTimeControl.incrementSeconds > 0) {
        if (playerColor === 'w') {
          setWhiteClock((c) => c + activeTimeControl.incrementSeconds);
        } else {
          setBlackClock((c) => c + activeTimeControl.incrementSeconds);
        }
      }

      playSoundForMove(Boolean(chosen.captured), Boolean(chosen.isCastling), record.inCheck, chosen.captured?.type);
      finishGameIfNeeded(nextPos);
    },
    [
      isViewingLive,
      gameResult,
      position,
      playerColor,
      legalMoves,
      history,
      whiteClock,
      blackClock,
      activeTimeControl.incrementSeconds,
      playSoundForMove,
      finishGameIfNeeded,
    ]
  );

  useEffect(() => {
    handlePlayerMoveRef.current = handlePlayerMove;
  }, [handlePlayerMove]);

  // Trigger Stockfish autoplay when enabled and it is the player's turn (API default, Local optional)
  useEffect(() => {
    if (!stockfishEnabled || !gameStarted || gameResult || !isViewingLive || tournamentActive) return;
    if (position.turn !== playerColor) return;
    if (thinking || runtimeError || activeLaserEvent || levyCoinEvent) return;
    if (legalMoves.length === 0) return;

    let cancelled = false;
    const startedAt = Date.now();
    const fen = toFen(position);
    const movesSnapshot = legalMoves;
    const controller = new AbortController();
    stockfishAbortRef.current = controller;

    setStockfishThinking(true);

    (async () => {
      try {
        let uci: string | null = null;
        const standardKingCount =
          countKings(position.board, 'w') === 1 && countKings(position.board, 'b') === 1;

        if (standardKingCount && stockfishMode === 'api') {
          const apiResult = await fetchStockfishApiBestMove(
            fen,
            stockfishStrength,
            controller.signal
          );
          if (cancelled) return;
          uci = apiResult.uci;
        }

        // Use local Stockfish WASM worker when Local mode is chosen or as fallback if the API has no move
        if (standardKingCount && !uci) {
          if (!stockfishRef.current) {
            stockfishRef.current = new StockfishClient();
          }
          const localResult = await stockfishRef.current.findBestMove(fen, stockfishStrength);
          if (cancelled) return;
          uci = localResult.uci;
        }

        // Keep a subtle minimum pacing so piece slide animations stay smooth
        const elapsed = Date.now() - startedAt;
        if (elapsed < 320) {
          await new Promise((resolve) => window.setTimeout(resolve, 320 - elapsed));
        }
        if (cancelled) return;

        const chosen =
          (uci ? findLegalMoveForUci(movesSnapshot, uci) : null) ||
          pickFallbackLegalMove(movesSnapshot);

        if (chosen) {
          handlePlayerMoveRef.current(chosen.from, chosen.to, chosen.promotion);
        }
      } catch {
        if (cancelled) return;
        const fallback = pickFallbackLegalMove(movesSnapshot);
        if (fallback) {
          handlePlayerMoveRef.current(fallback.from, fallback.to, fallback.promotion);
        }
      } finally {
        if (stockfishAbortRef.current === controller) {
          stockfishAbortRef.current = null;
        }
        if (!cancelled) {
          setStockfishThinking(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
      if (stockfishAbortRef.current === controller) {
        stockfishAbortRef.current = null;
      }
      stockfishRef.current?.stop();
      setStockfishThinking(false);
    };
  }, [
    stockfishEnabled,
    stockfishStrength,
    stockfishMode,
    gameStarted,
    gameResult,
    isViewingLive,
    tournamentActive,
    position,
    playerColor,
    thinking,
    runtimeError,
    activeLaserEvent,
    levyCoinEvent,
    legalMoves,
  ]);

  // Trigger opponent LLM move automatically when it's the opponent's turn (streams reasoning word-for-word)
  useEffect(() => {
    if (!gameStarted || gameResult || !isViewingLive || tournamentActive) return;
    if (position.turn !== opponentColor) return;
    if (runtimeError) return;

    if (!apiConnected) {
      setRuntimeError((prev) =>
        prev?.code === 'missing_key'
          ? prev
          : {
              code: 'missing_key',
              message: 'Connect your API key, Base URL, and model in the API tab so your opponent can move.',
            }
      );
      return;
    }

    const reqId = ++activeRequestRef.current;
    const fen = toFen(position);
    const moveHistory = history.map((m) => m.san);
    const normalizedUrl = normalizeBaseUrl(baseUrl);
    const activeModel = model.trim();
    const controller = new AbortController();
    streamAbortRef.current?.abort();
    streamAbortRef.current = controller;
    let cancelled = false;

    setThinking(true);
    setLiveThoughts('');
    setLiveThoughtsColor(opponentColor);
    setLiveThoughtsModel(activeModel || 'LLM');

    (async () => {
      try {
        const result = await requestLlmMoveStream({
          baseUrl: normalizedUrl,
          apiKey: apiKey.trim(),
          model: activeModel,
          effort,
          maxOutputTokens,
          fen,
          moveHistory,
          color: opponentColor,
          signal: controller.signal,
          onThoughtChunk: (accumulated) => {
            if (!cancelled && activeRequestRef.current === reqId) {
              setLiveThoughts(accumulated);
            }
          },
        });

        if (cancelled || activeRequestRef.current !== reqId) return;

        if (!result.ok) {
          setRuntimeError(result.error);
          return;
        }

        const intent = parseMoveIntent(result.rawMove);
        if (!intent) {
          setRuntimeError({
            code: 'bad_response',
            message: 'The model did not reply with a recognizable chess move. Click Retry to ask again.',
          });
          return;
        }

        // Execute seamlessly without commentary or special indicators
        const executed = executeMoveFromIntent(position, intent);

        const record: MoveRecord = {
          ply: history.length + 1,
          color: opponentColor,
          san: executed.san,
          from: executed.from,
          to: executed.to,
          captured: executed.captured,
          isCastling: executed.isCastling,
          fenAfter: toFen(executed.nextPosition),
          boardAfter: cloneBoard(executed.nextPosition.board),
          lastMoveFrom: executed.from,
          lastMoveTo: executed.to,
          inCheck: executed.inCheck,
          thoughts: result.thoughts,
          durationMs: result.durationMs,
          modelName: activeModel || null,
          wasStandardLegal: executed.wasStandardLegal,
        };

        const newHistory = [...history, record];
        setPosition(executed.nextPosition);
        setHistory(newHistory);
        setViewPly(newHistory.length);
        setSelectedSquare(null);

        if (activeTimeControl.incrementSeconds > 0) {
          if (opponentColor === 'w') {
            setWhiteClock((c) => c + activeTimeControl.incrementSeconds);
          } else {
            setBlackClock((c) => c + activeTimeControl.incrementSeconds);
          }
        }

        playSoundForMove(Boolean(executed.captured), executed.isCastling, executed.inCheck, executed.captured?.type);

        const playerKingBefore = findKing(position.board, playerColor);
        const playerKingBeforeSquare = playerKingBefore
          ? coordsToSquare(playerKingBefore.row, playerKingBefore.col)
          : null;
        const playerKingAfter = findKing(executed.nextPosition.board, playerColor);
        const isKingCaptured =
          !playerKingAfter ||
          (executed.captured?.type === 'k' && executed.captured.color === playerColor) ||
          (playerKingBeforeSquare !== null &&
            executed.to === playerKingBeforeSquare &&
            executed.captured?.color === playerColor);
        const helperCanHeal =
          stockfishEnabled && (helperPersona === 'levy' || helperPersona === 'mittens');

        if (isKingCaptured && helperCanHeal) {
          // Mittens and Levy refuse gameover on King capture and laser-revive the king on a random square!
          const reviveSquare = pickRandomReviveSquare(executed.nextPosition.board, playerColor);
          triggerLaserSequence(executed.nextPosition.board, playerColor, helperPersona, {
            previewOnly: false,
            isHeal: true,
            targetSquare: reviveSquare,
          });
        } else {
          const ended = finishGameIfNeeded(executed.nextPosition);
          if (
            !ended &&
            executed.wasStandardLegal === false &&
            stockfishEnabled &&
            (helperPersona === 'levy' || helperPersona === 'mittens')
          ) {
            triggerLaserSequence(executed.nextPosition.board, opponentColor, helperPersona, {
              previewOnly: false,
              illegalSquare: executed.to,
            });
          }
        }
      } catch {
        if (cancelled || activeRequestRef.current !== reqId) return;
        setRuntimeError({
          code: 'network',
          message: 'Network error while requesting the opponent move. Please retry.',
        });
      } finally {
        if (streamAbortRef.current === controller) {
          streamAbortRef.current = null;
        }
        if (!cancelled && activeRequestRef.current === reqId) {
          setThinking(false);
          setLiveThoughts('');
        }
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
      if (streamAbortRef.current === controller) {
        streamAbortRef.current = null;
      }
    };
  }, [
    gameStarted,
    gameResult,
    isViewingLive,
    tournamentActive,
    position,
    opponentColor,
    apiConnected,
    runtimeError,
    history,
    baseUrl,
    apiKey,
    model,
    effort,
    maxOutputTokens,
    retryToken,
    activeTimeControl.incrementSeconds,
    playSoundForMove,
    finishGameIfNeeded,
    stockfishEnabled,
    helperPersona,
    triggerLaserSequence,
  ]);

  const handleUndo = useCallback(() => {
    if (thinking || history.length === 0) return;
    activeRequestRef.current += 1;
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    stockfishAbortRef.current?.abort();
    stockfishAbortRef.current = null;
    stockfishRef.current?.stop();
    setStockfishThinking(false);
    setStockfishEnabled(false);
    setLiveThoughts('');

    const snap = snapshotsRef.current.pop();
    if (snap) {
      setPosition(snap.pos);
      setHistory(snap.history);
      setViewPly(snap.history.length);
      setWhiteClock(snap.whiteClock);
      setBlackClock(snap.blackClock);
    } else {
      setPosition(parseFen(toFen(createInitialPosition())));
      setHistory([]);
      setViewPly(0);
    }
    setGameResult(null);
    setShowGameOverModal(false);
    setSelectedSquare(null);
    setRuntimeError(null);
    setMatchAnalysis(null);
    setLiveRatings((prev) => {
      const maxKeep = snap ? snap.history.length : 0;
      const next: Record<number, MoveRating> = {};
      for (const [k, v] of Object.entries(prev)) {
        const num = Number(k);
        if (num <= maxKeep) next[num] = v;
      }
      return next;
    });
  }, [thinking, history.length]);

  const handleResign = useCallback(() => {
    if (!gameStarted || gameResult) return;
    activeRequestRef.current += 1;
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    stockfishAbortRef.current?.abort();
    stockfishAbortRef.current = null;
    stockfishRef.current?.stop();
    setStockfishThinking(false);
    setThinking(false);
    setLiveThoughts('');
    setGameResult({
      status: 'resigned',
      winner: opponentColor,
      reason: 'Resignation',
    });
    setShowGameOverModal(true);
    playGameEndSound(soundEnabled, false);
  }, [gameStarted, gameResult, opponentColor, soundEnabled]);

  const handleCopyPgn = useCallback(async () => {
    const playerLabel = stockfishEnabled
      ? helperPersona === 'stockfish'
        ? 'Stockfish'
        : CURSED_BOT_META[helperPersona].displayName
      : 'You';
    const whiteName = playerColor === 'w' ? playerLabel : model.trim() || 'LLM Opponent';
    const blackName = playerColor === 'b' ? playerLabel : model.trim() || 'LLM Opponent';
    const pgn = buildPgn(history, whiteName, blackName, gameResult);
    try {
      await navigator.clipboard.writeText(pgn);
      setCopiedPgn(true);
      window.setTimeout(() => setCopiedPgn(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  }, [history, playerColor, model, gameResult, stockfishEnabled, helperPersona]);

  // Keyboard shortcuts for quick move navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        setViewPly((p) => Math.max(0, p - 1));
      } else if (e.key === 'ArrowRight') {
        setViewPly((p) => Math.min(history.length, p + 1));
      } else if (e.key === 'Home') {
        setViewPly(0);
      } else if (e.key === 'End') {
        setViewPly(history.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [history.length]);

  const handleStartTournament = useCallback(() => {
    startNewGame('white', { keepTournament: true });
    setTournamentRunning(false);
    setTournamentPaused(false);
    setTournamentCommentary([
      'Tournament arena initialized! White and Black AI contenders are entering the stage…',
    ]);
    setShowTournamentCutscene(true);
  }, [startNewGame]);

  const handleTournamentCutsceneComplete = useCallback(() => {
    setShowTournamentCutscene(false);
    setTournamentRunning(true);
    setTournamentPaused(false);
    setActiveTab('tournament');
  }, []);

  const handlePauseTournament = useCallback(() => {
    activeRequestRef.current += 1;
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    setThinkingWhite(false);
    setThinkingBlack(false);
    setLiveThoughts('');
    setTournamentPaused(true);
  }, []);

  const handleResumeTournament = useCallback(() => {
    setTournamentPaused(false);
  }, []);

  const handleResetTournament = useCallback(() => {
    activeRequestRef.current += 1;
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    setTournamentRunning(false);
    setTournamentPaused(false);
    setShowTournamentCutscene(false);
    setThinkingWhite(false);
    setThinkingBlack(false);
    setLiveThoughts('');
    setLiveThoughtsColor(null);
    setLiveThoughtsModel(null);
    startNewGame('white', { keepTournament: true });
    setTournamentCommentary([]);
  }, [startNewGame]);

  // AI vs AI Tournament automation loop (streams reasoning word-for-word)
  useEffect(() => {
    if (
      !tournamentRunning ||
      tournamentPaused ||
      showTournamentCutscene ||
      gameResult ||
      !isViewingLive
    ) {
      return;
    }
    const curTurn = position.turn;
    const config = curTurn === 'w' ? whiteConfig : blackConfig;
    const activeModel = config.model.trim();
    const sideTitle = curTurn === 'w' ? 'White' : 'Black';

    if (!activeModel) {
      setTournamentCommentary((prev) => [
        `Tournament paused: ${sideTitle} contender has no Model ID set. Configure it in the Arena tab.`,
        ...prev,
      ]);
      setTournamentPaused(true);
      return;
    }

    let cancelled = false;
    const reqId = ++activeRequestRef.current;
    const controller = new AbortController();
    streamAbortRef.current?.abort();
    streamAbortRef.current = controller;

    if (curTurn === 'w') setThinkingWhite(true);
    else setThinkingBlack(true);
    setLiveThoughts('');
    setLiveThoughtsColor(curTurn);
    setLiveThoughtsModel(activeModel);

    const fen = toFen(position);
    const moveHistory = history.map((m) => m.san);

    (async () => {
      await new Promise((r) => window.setTimeout(r, matchSpeedMs));
      if (
        cancelled ||
        activeRequestRef.current !== reqId ||
        !tournamentRunning ||
        tournamentPaused
      ) {
        return;
      }

      try {
        const result = await requestLlmMoveStream({
          baseUrl: normalizeBaseUrl(config.baseUrl),
          apiKey: config.apiKey.trim() || '0000000000',
          model: activeModel,
          effort: config.effort,
          maxOutputTokens: config.maxOutputTokens,
          fen,
          moveHistory,
          color: curTurn,
          signal: controller.signal,
          onThoughtChunk: (accumulated) => {
            if (!cancelled && activeRequestRef.current === reqId) {
              setLiveThoughts(accumulated);
            }
          },
        });

        if (cancelled || activeRequestRef.current !== reqId) return;

        if (!result.ok) {
          setTournamentCommentary((prev) => [
            `Error from ${activeModel}: ${result.error.message} Pausing tournament.`,
            ...prev,
          ]);
          setTournamentPaused(true);
          return;
        }

        const intent = parseMoveIntent(result.rawMove);
        if (!intent) {
          setTournamentCommentary((prev) => [
            `${activeModel} returned unparseable move "${result.rawMove}". Pausing tournament.`,
            ...prev,
          ]);
          setTournamentPaused(true);
          return;
        }

        const executed = executeMoveFromIntent(position, intent);
        const record: MoveRecord = {
          ply: history.length + 1,
          color: curTurn,
          san: executed.san,
          from: executed.from,
          to: executed.to,
          captured: executed.captured,
          isCastling: executed.isCastling,
          fenAfter: toFen(executed.nextPosition),
          boardAfter: cloneBoard(executed.nextPosition.board),
          lastMoveFrom: executed.from,
          lastMoveTo: executed.to,
          inCheck: executed.inCheck,
          thoughts: result.thoughts,
          durationMs: result.durationMs,
          modelName: activeModel,
          wasStandardLegal: executed.wasStandardLegal,
        };

        const newHistory = [...history, record];
        setPosition(executed.nextPosition);
        setHistory(newHistory);
        setViewPly(newHistory.length);
        setSelectedSquare(null);

        playSoundForMove(Boolean(executed.captured), executed.isCastling, record.inCheck, executed.captured?.type);
        const finished = finishGameIfNeeded(executed.nextPosition);

        const line = result.thoughts
          ? `${activeModel} (${sideTitle}) played ${executed.san}. Thoughts: "${result.thoughts.slice(0, 110)}${result.thoughts.length > 110 ? '…' : ''}"`
          : `${activeModel} (${sideTitle}) played ${executed.san}.`;

        setTournamentCommentary((prev) => [line, ...prev]);

        if (finished) {
          setTournamentRunning(false);
          setTournamentCommentary((prev) => ['Match concluded! Winner declared.', ...prev]);
        }
      } catch {
        if (cancelled || activeRequestRef.current !== reqId) return;
        setTournamentCommentary((prev) => [
          `Network error reaching ${activeModel}. Pausing tournament.`,
          ...prev,
        ]);
        setTournamentPaused(true);
      } finally {
        if (streamAbortRef.current === controller) {
          streamAbortRef.current = null;
        }
        if (!cancelled && activeRequestRef.current === reqId) {
          setThinkingWhite(false);
          setThinkingBlack(false);
          setLiveThoughts('');
        }
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
      if (streamAbortRef.current === controller) {
        streamAbortRef.current = null;
      }
    };
  }, [
    tournamentRunning,
    tournamentPaused,
    showTournamentCutscene,
    gameResult,
    isViewingLive,
    position,
    whiteConfig,
    blackConfig,
    history,
    matchSpeedMs,
    playSoundForMove,
    finishGameIfNeeded,
  ]);

  const openApiAndFocusKey = useCallback(() => {
    setActiveTab('api');
    setFocusApiKeySignal((n) => n + 1);
  }, []);

  const opponentLabel = model.trim() || 'Your LLM';
  const topColor: Color = flipped ? 'w' : 'b';
  const bottomColor: Color = flipped ? 'b' : 'w';
  const topIsOpponent = tournamentActive || topColor === opponentColor;
  const bottomIsOpponent = tournamentActive || bottomColor === opponentColor;

  const renderPlayerBar = (color: Color, isOpponentSide: boolean) => {
    const captured = color === 'w' ? capturedByWhite : capturedByBlack;
    const adv = color === 'w' ? materialAdvantage : -materialAdvantage;
    const clockVal = color === 'w' ? whiteClock : blackClock;
    const isActiveTurn = gameStarted && !gameResult && position.turn === color && isViewingLive;

    const isCursedBotSide =
      !isOpponentSide &&
      !tournamentActive &&
      stockfishEnabled &&
      (helperPersona === 'levy' || helperPersona === 'mittens');
    const botMeta = isCursedBotSide ? CURSED_BOT_META[helperPersona] : null;
    const barCursedActive = isCursedBotSide && cursedAvatarActive;

    const barName = tournamentActive
      ? color === 'w'
        ? whiteConfig.model.trim() || 'White LLM'
        : blackConfig.model.trim() || 'Black LLM'
      : isOpponentSide
        ? opponentLabel
        : botMeta
          ? barCursedActive
            ? botMeta.cursedName
            : botMeta.displayName
          : displayName;

    const barThinking = tournamentActive
      ? color === 'w'
        ? thinkingWhite
        : thinkingBlack
      : isOpponentSide
        ? thinking
        : stockfishThinking;

    return (
      <PlayerBar
        name={barName}
        subtitle={
          tournamentActive
            ? color === 'w'
              ? 'White'
              : 'Black'
            : isOpponentSide
              ? apiConnected
                ? color === 'w'
                  ? 'White'
                  : 'Black'
                : undefined
              : stockfishEnabled
                ? botMeta
                  ? undefined
                  : stockfishMode === 'api'
                    ? 'Stockfish API'
                    : 'Stockfish Local'
                : undefined
        }
        isOpponent={isOpponentSide}
        pieceColor={color}
        capturedPieces={captured}
        materialDelta={Math.max(0, adv)}
        clockSeconds={showClocks ? clockVal : null}
        active={isActiveTurn}
        thinking={barThinking}
        showClock={showClocks}
        avatarKind={avatarKind}
        avatarPreset={avatarPreset}
        googlePhotoUrl={googlePhotoUrl}
        customAvatarDataUrl={customAvatarDataUrl}
        helperPersona={isCursedBotSide ? helperPersona : null}
        cursedActive={barCursedActive}
        laserHealActive={barCursedActive && Boolean(activeLaserEvent?.isHeal)}
        onClickAvatar={() => setProfileModalOpen(true)}
      />
    );
  };

  // Live in-game move rating calculation when Board option "Show Move Ratings" is enabled
  useEffect(() => {
    if (!showMoveRatings || history.length === 0) return;
    const latest = history[history.length - 1];
    if (liveRatings[latest.ply]) return;

    if (latest.wasStandardLegal === false) {
      setLiveRatings((prev) => ({ ...prev, [latest.ply]: 'tricky' }));
      return;
    }

    const prevMove = history.length >= 2 ? history[history.length - 2] : null;
    const initial = createInitialPosition();
    const prevFen = prevMove ? prevMove.fenAfter : toFen(initial);
    const prevBoard = prevMove ? prevMove.boardAfter : initial.board;
    const controller = new AbortController();
    let cancelled = false;

    analyzeSingleMove(prevFen, prevBoard, latest, controller.signal)
      .then((res) => {
        if (cancelled) return;
        setLiveRatings((prev) => ({ ...prev, [latest.ply]: res.rating }));
      })
      .catch(() => {
        // Ignore aborted or failed rating checks
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [showMoveRatings, history, liveRatings]);

  const handleAnalyzeMatch = useCallback(async () => {
    if (history.length === 0) return;
    analysisAbortRef.current?.abort();
    const controller = new AbortController();
    analysisAbortRef.current = controller;

    setActiveTab('review');
    setShowGameOverModal(false);
    setAnalyzingMatch(true);
    setAnalysisProgress({ done: 0, total: history.length });

    try {
      const result = await analyzeFullMatch(
        history,
        (done, total) => {
          if (!controller.signal.aborted) {
            setAnalysisProgress({ done, total });
          }
        },
        controller.signal
      );
      if (!controller.signal.aborted) {
        setMatchAnalysis(result);
        const merged: Record<number, MoveRating> = {};
        for (const m of result.moves) {
          merged[m.ply] = m.rating;
        }
        setLiveRatings(merged);
      }
    } catch {
      // Cancelled or unexpected error
    } finally {
      if (analysisAbortRef.current === controller) {
        analysisAbortRef.current = null;
      }
      if (!controller.signal.aborted) {
        setAnalyzingMatch(false);
      }
    }
  }, [history]);

  const playerSideReviewName = stockfishEnabled
    ? helperPersona === 'stockfish'
      ? 'Stockfish'
      : CURSED_BOT_META[helperPersona].displayName
    : displayName;

  const reviewWhiteName = tournamentActive || history.some((m) => Boolean(m.modelName))
    ? whiteConfig.model.trim() || (playerColor === 'w' ? playerSideReviewName : opponentLabel)
    : playerColor === 'w'
      ? playerSideReviewName
      : opponentLabel;

  const reviewBlackName = tournamentActive || history.some((m) => Boolean(m.modelName))
    ? blackConfig.model.trim() || (playerColor === 'b' ? playerSideReviewName : opponentLabel)
    : playerColor === 'b'
      ? playerSideReviewName
      : opponentLabel;

  const activeBoardRating =
    lastMove && (showMoveRatings || activeTab === 'review')
      ? liveRatings[lastMove.ply] ?? (lastMove.wasStandardLegal === false ? 'tricky' : null)
      : null;

  const navItems: {
    id: PanelTab;
    label: string;
    icon: typeof Swords;
    faIcon: IconDefinition;
  }[] = [
    { id: 'game', label: 'Play', icon: Swords, faIcon: faChessPawn },
    { id: 'thoughts', label: 'Thoughts', icon: BrainCircuit, faIcon: faBrain },
    { id: 'tournament', label: 'Arena', icon: Trophy, faIcon: faTrophy },
    {
      id: 'review',
      label: chessComUiEnabled ? 'Game Review' : 'Review',
      icon: BarChart3,
      faIcon: faMagnifyingGlassChart,
    },
    { id: 'api', label: 'API', icon: KeyRound, faIcon: faKey },
    { id: 'settings', label: 'Settings', icon: Settings, faIcon: faGear },
  ];

  return (
    <UiSkinProvider skin={chessComUiEnabled ? 'chesscom' : 'default'} pieceSet={pieceSet}>
    <div className="min-h-screen lg:h-screen w-full arena-backdrop text-[#f5f5f4] flex flex-col lg:flex-row overflow-x-hidden">
      {/* Left Navigation Rail (Desktop) */}
      <nav
        aria-label="Primary"
        className={`hidden lg:flex shrink-0 flex-col py-4 px-2.5 select-none transition-colors ${
          chessComUiEnabled
            ? 'w-[184px] bg-[#21201d] border-r border-[#312f2b]'
            : 'w-[156px] bg-[#262421] border-r border-[#34312d]'
        }`}
      >
        <div className="flex items-center gap-2 px-2 pb-5">
          <div
            className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 ${
              chessComUiEnabled ? 'bg-[#81b64c] text-[#1a260e] shadow-sm' : 'bg-[#81b64c]/18'
            }`}
          >
            {chessComUiEnabled ? (
              <FaIcon icon={faChessPawn} className="w-4 h-4 text-[#141f0a]" />
            ) : (
              <Crown className="w-5 h-5 text-[#81b64c]" />
            )}
          </div>
          <span className="chess-brand text-[17px] font-extrabold tracking-tight text-white whitespace-nowrap">
            LLMChess
          </span>
        </div>

        <div className="space-y-1 flex-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`w-full h-10 px-3 rounded-md flex items-center gap-2.5 text-sm font-bold transition-all active:scale-[0.98] whitespace-nowrap ${
                  active
                    ? chessComUiEnabled
                      ? 'bg-[#2c2a26] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                      : 'bg-[#36332e] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                    : chessComUiEnabled
                      ? 'text-[#c3c0b8] hover:bg-[#2a2824] hover:text-white'
                      : 'text-[#bab6af] hover:bg-[#302e2b] hover:text-white'
                }`}
              >
                {chessComUiEnabled ? (
                  <FaIcon
                    icon={item.faIcon}
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-[#81b64c] anim-icon-pop' : 'text-[#a6a29a]'
                    }`}
                  />
                ) : (
                  <Icon
                    key={active ? `${item.id}-on` : `${item.id}-off`}
                    className={`w-4.5 h-4.5 shrink-0 ${
                      active ? 'text-[#81b64c] anim-icon-pop' : 'text-[#9a968e]'
                    }`}
                  />
                )}
                <span className="truncate">{item.label}</span>
                {item.id === 'thoughts' && thoughtsCount > 0 && (
                  <span className="ml-auto text-[11px] font-mono tabular-nums text-[#a4cf77]">
                    {thoughtsCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Account / Avatar trigger in desktop rail */}
        <button
          type="button"
          onClick={() => setProfileModalOpen(true)}
          aria-label="Open account and profile settings"
          className="mb-2 w-full px-2 py-1.5 rounded-md hover:bg-[#302e2b] flex items-center gap-2 text-left transition-colors"
        >
          <AvatarView
            kind={avatarKind}
            presetId={avatarPreset}
            googlePhotoUrl={googlePhotoUrl}
            customDataUrl={customAvatarDataUrl}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-[#f5f5f4] truncate">{displayName}</div>
            <div className="text-[10px] text-[#9c9891] truncate">
              {authUser ? 'Synced' : 'Sign in'}
            </div>
          </div>
        </button>

        <ProfileQuickSwitcher
          profiles={profiles}
          activeProfileId={activeProfileId}
          vaultStatus={vaultStatus}
          apiConnected={apiConnected}
          currentModel={model}
          onSelectProfile={handleSelectProfile}
          onManageProfiles={() => setActiveTab('api')}
        />
        {chessComUiEnabled && (
          <p className="mt-2 px-1 text-[10px] text-[#85817a] leading-tight text-center">
            UI: Chess.com · Pieces: Lichess
          </p>
        )}
      </nav>

      {/* Center Board Arena + Right Chess.com Panel */}
      <div className="flex-1 min-w-0 flex flex-col lg:flex-row lg:items-center lg:justify-center px-3 py-3 lg:px-6 lg:py-4 gap-4 lg:gap-6">
        {/* Main chess arena column */}
        <main className="w-full lg:flex-1 lg:max-w-[calc(100vh-116px)] max-w-[700px] mx-auto lg:mx-0 flex flex-col justify-center">
          <div className="flex items-stretch gap-2.5 sm:gap-3">
            {showEvalBar && (
              <div className="hidden sm:flex py-[56px] shrink-0">
                <EvalBar materialAdvantage={materialAdvantage} flipped={flipped} />
              </div>
            )}

            <div className="flex-1 min-w-0 flex flex-col justify-center">
              {renderPlayerBar(topColor, topIsOpponent)}

              <div data-board-shell="true" className="w-full">
                <ChessBoard
                  board={displayedBoard}
                  theme={theme}
                  flipped={flipped}
                  turn={position.turn}
                  playerColor={playerColor}
                  interactive={
                    isViewingLive && !gameResult && !thinking && !stockfishEnabled && !tournamentActive
                  }
                  lastMoveFrom={lastMove?.lastMoveFrom || null}
                  lastMoveTo={lastMove?.lastMoveTo || null}
                  lastMoveRecord={lastMove}
                  legalMoves={legalMoves}
                  selectedSquare={selectedSquare}
                  animationSpeed={animationSpeed}
                  showCoordinates={showCoordinates}
                  showMoveRatings={showMoveRatings || activeTab === 'review'}
                  moveRating={activeBoardRating}
                  laseredSquare={laseredSquare}
                  laserEffectType={laserEffectType}
                  onSelectSquare={setSelectedSquare}
                  onAttemptMove={handlePlayerMove}
                />
              </div>

              {renderPlayerBar(bottomColor, bottomIsOpponent)}
            </div>
          </div>
        </main>

        {/* Right Chess.com Sidebar Card */}
        <aside
          aria-label="Game controls, thoughts, and settings"
          className="w-full lg:w-[392px] lg:h-[min(calc(100vh-32px),840px)] max-w-[700px] mx-auto lg:mx-0 bg-[#262421] rounded-lg border border-[#3a3733] shadow-[0_14px_38px_rgba(0,0,0,0.48)] flex flex-col overflow-hidden shrink-0"
        >
          {/* Compact header tabs */}
          <div className="px-3 pt-2.5 pb-2 border-b border-[#383530] flex flex-col gap-2">
            <div className="flex lg:hidden items-center justify-between gap-2 px-0.5">
              <div className="flex items-center gap-1.5 shrink-0">
                <Crown className="w-4 h-4 text-[#81b64c]" />
                <h1 className="text-sm font-extrabold tracking-tight text-white whitespace-nowrap">
                  LLMChess
                </h1>
              </div>
              <div className="flex items-center gap-2 min-w-0">
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('review')}
                    aria-label="Open match review and ratings"
                    className={`h-7 px-2 rounded text-[11px] font-bold flex items-center gap-1 transition-colors shrink-0 ${
                      activeTab === 'review'
                        ? 'bg-[#81b64c] text-[#151e0c]'
                        : 'bg-[#36332e] text-[#dedbd5] hover:text-white'
                    }`}
                  >
                    <BarChart3 className="w-3 h-3" />
                    <span>Review</span>
                  </button>
                )}
                {apiConnected && history.length === 0 && (
                  <span className="text-[11px] font-mono text-[#a39f98] truncate max-w-[145px]">
                    {model.trim()}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(true)}
                  aria-label="Open account and profile settings"
                  className="rounded-[5px] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#81b64c]"
                >
                  <AvatarView
                    kind={avatarKind}
                    presetId={avatarPreset}
                    googlePhotoUrl={googlePhotoUrl}
                    customDataUrl={customAvatarDataUrl}
                    size="xs"
                  />
                </button>
              </div>
            </div>

            <div
              role="tablist"
              aria-label="Panel tabs"
              className="w-full grid grid-cols-5 gap-0.5 sm:gap-1 p-0.5 rounded-md bg-[#1d1b18]"
            >
              {(
                [
                  { id: 'game', label: 'Moves', icon: Swords },
                  { id: 'thoughts', label: 'Thoughts', icon: BrainCircuit },
                  { id: 'tournament', label: 'Arena', icon: Trophy },
                  { id: 'api', label: 'API', icon: KeyRound },
                  { id: 'settings', label: 'Board', icon: Settings },
                ] as { id: PanelTab; label: string; icon: typeof Swords }[]
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`h-8 px-1 sm:px-1.5 rounded text-[11px] font-bold flex items-center justify-center gap-1 transition-all whitespace-nowrap min-w-0 ${
                      active
                        ? 'bg-[#38352f] text-white shadow-sm'
                        : 'text-[#a39f98] hover:text-[#e5e3de]'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 shrink-0 hidden sm:block ${active ? 'text-[#81b64c]' : ''}`} />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active panel view */}
          {activeTab === 'game' && (
            <GamePanel
              history={history}
              viewPly={viewPly}
              onJumpToPly={(ply) => {
                setSelectedSquare(null);
                setViewPly(ply);
              }}
              turn={position.turn}
              playerColor={playerColor}
              gameStarted={gameStarted}
              gameResult={gameResult}
              thinking={thinking}
              apiConnected={apiConnected}
              modelId={model}
              effort={effort}
              runtimeError={runtimeError}
              copiedPgn={copiedPgn}
              onStartOrNewGame={() => startNewGame()}
              onOpenApiTab={openApiAndFocusKey}
              onOpenThoughtsForPly={(ply) => {
                setSelectedSquare(null);
                setViewPly(ply);
                setActiveTab('thoughts');
              }}
              onRetryMove={() => {
                setRuntimeError(null);
                setRetryToken((n) => n + 1);
              }}
              onUndo={handleUndo}
              onFlipBoard={() => setFlipped((f) => !f)}
              onResign={handleResign}
              onCopyPgn={handleCopyPgn}
              stockfishEnabled={stockfishEnabled}
              stockfishStrength={stockfishStrength}
              stockfishMode={stockfishMode}
              stockfishThinking={stockfishThinking}
              helperPersona={helperPersona}
              onToggleStockfish={handleToggleStockfish}
              onChangeStockfishStrength={setStockfishStrength}
              onChangeStockfishMode={setStockfishMode}
              onChangeHelperPersona={(persona) => {
                setHelperPersona(persona);
                setCursedAvatarActive(false);
                setActiveLaserEvent(null);
                setLevyCoinEvent(null);
                bonusLaserPendingRef.current = null;
                if (levyCoinTimerRef.current !== null) {
                  window.clearTimeout(levyCoinTimerRef.current);
                  levyCoinTimerRef.current = null;
                }
              }}
              onPreviewLaser={(persona) => {
                triggerLaserSequence(displayedBoard, opponentColor, persona, {
                  previewOnly: true,
                });
              }}
              onPreviewLaserHeal={(persona) => {
                const reviveSq = pickRandomReviveSquare(displayedBoard, playerColor);
                triggerLaserSequence(displayedBoard, playerColor, persona, {
                  previewOnly: true,
                  isHeal: true,
                  targetSquare: reviveSq,
                });
              }}
              moveRatings={showMoveRatings || matchAnalysis ? liveRatings : {}}
              onOpenReview={handleAnalyzeMatch}
            />
          )}

          {activeTab === 'thoughts' && (
            <ThoughtsPanel
              history={history}
              viewPly={viewPly}
              opponentColor={opponentColor}
              modelId={model}
              thinking={thinking || thinkingWhite || thinkingBlack}
              tournamentMode={tournamentActive || history.some((m) => Boolean(m.modelName))}
              liveThoughts={liveThoughts}
              liveThoughtsColor={liveThoughtsColor}
              liveThoughtsModel={liveThoughtsModel}
              whiteModel={whiteConfig.model}
              blackModel={blackConfig.model}
              onJumpToPly={(ply) => {
                setSelectedSquare(null);
                setViewPly(ply);
              }}
            />
          )}

          {activeTab === 'tournament' && (
            <TournamentPanel
              whiteConfig={whiteConfig}
              blackConfig={blackConfig}
              onChangeWhiteConfig={(upd) => setWhiteConfig((prev) => ({ ...prev, ...upd }))}
              onChangeBlackConfig={(upd) => setBlackConfig((prev) => ({ ...prev, ...upd }))}
              tournamentRunning={tournamentRunning}
              tournamentPaused={tournamentPaused}
              matchSpeedMs={matchSpeedMs}
              onChangeMatchSpeedMs={setMatchSpeedMs}
              onStartTournament={handleStartTournament}
              onPauseTournament={handlePauseTournament}
              onResumeTournament={handleResumeTournament}
              onResetTournament={handleResetTournament}
              onOpenThoughtsTab={() => setActiveTab('thoughts')}
              liveThoughts={liveThoughts}
              liveThoughtsColor={liveThoughtsColor}
              liveThoughtsModel={liveThoughtsModel}
              commentary={tournamentCommentary}
              history={history}
              gameResult={gameResult}
              turn={position.turn}
              thinkingWhite={thinkingWhite}
              thinkingBlack={thinkingBlack}
            />
          )}

          {activeTab === 'review' && (
            <ReviewPanel
              history={history}
              viewPly={viewPly}
              whiteName={reviewWhiteName}
              blackName={reviewBlackName}
              analysis={matchAnalysis}
              analyzing={analyzingMatch}
              progress={analysisProgress}
              onAnalyze={handleAnalyzeMatch}
              onJumpToPly={(ply) => {
                setSelectedSquare(null);
                setViewPly(ply);
              }}
            />
          )}

          {activeTab === 'api' && (
            <ApiPanel
              baseUrl={baseUrl}
              apiKey={apiKey}
              model={model}
              effort={effort}
              maxOutputTokens={maxOutputTokens}
              models={models}
              fetchingModels={fetchingModels}
              fetchError={fetchError}
              fetchWarning={fetchWarning}
              modelsFetched={modelsFetched}
              focusApiKeySignal={focusApiKeySignal}
              focusVaultSignal={focusVaultSignal}
              vaultStatus={vaultStatus}
              isSignedIn={Boolean(authUser)}
              onCreateVault={handleCreateVault}
              onUnlockVault={handleUnlockVault}
              onLockVault={() => lockVault(true)}
              onRequestUnlockVault={handleRequestUnlockVault}
              onOpenAccountModal={() => setProfileModalOpen(true)}
              onChangeBaseUrl={(v) => {
                setBaseUrl(v);
                setFetchError(null);
                setRuntimeError(null);
              }}
              onChangeApiKey={(v) => {
                setApiKey(v);
                setFetchError(null);
                setRuntimeError(null);
              }}
              onChangeModel={(v) => {
                setModel(v);
                setRuntimeError(null);
              }}
              onChangeEffort={setEffort}
              onChangeMaxOutputTokens={setMaxOutputTokens}
              onFetchModels={handleFetchModels}
              onApplyAndPlay={() => startNewGame()}
              profiles={profiles}
              activeProfileId={activeProfileId}
              storageMode={storageMode}
              onSelectProfile={handleSelectProfile}
              onSaveNewProfile={handleSaveNewProfile}
              onUpdateActiveProfile={handleUpdateActiveProfile}
              onRenameProfile={handleRenameProfile}
              onDeleteProfile={handleDeleteProfile}
              onClearAllProfiles={handleClearAllProfiles}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsPanel
              boardTheme={boardTheme}
              timeControl={timeControl}
              sidePreference={sidePreference}
              animationSpeed={animationSpeed}
              soundEnabled={soundEnabled}
              showEvalBar={showEvalBar}
              showCoordinates={showCoordinates}
              onChangeBoardTheme={setBoardTheme}
              onChangeTimeControl={setTimeControl}
              onChangeSidePreference={setSidePreference}
              onChangeAnimationSpeed={setAnimationSpeed}
              onToggleSound={() => setSoundEnabled((s) => !s)}
              onToggleEvalBar={() => setShowEvalBar((e) => !e)}
              onToggleCoordinates={() => setShowCoordinates((c) => !c)}
              onNewGame={() => startNewGame()}
              stockfishEnabled={stockfishEnabled}
              stockfishStrength={stockfishStrength}
              stockfishMode={stockfishMode}
              helperPersona={helperPersona}
              showMoveRatings={showMoveRatings}
              chessComUiEnabled={chessComUiEnabled}
              chessComUiConsentAccepted={chessComUiConsentAccepted}
              pieceSet={pieceSet}
              onToggleStockfish={handleToggleStockfish}
              onChangeStockfishStrength={setStockfishStrength}
              onChangeStockfishMode={setStockfishMode}
              onChangeHelperPersona={(persona) => {
                setHelperPersona(persona);
                setCursedAvatarActive(false);
                setActiveLaserEvent(null);
                setLevyCoinEvent(null);
                bonusLaserPendingRef.current = null;
                if (levyCoinTimerRef.current !== null) {
                  window.clearTimeout(levyCoinTimerRef.current);
                  levyCoinTimerRef.current = null;
                }
              }}
              onPreviewLaser={(persona) => {
                triggerLaserSequence(displayedBoard, opponentColor, persona, {
                  previewOnly: true,
                });
              }}
              onPreviewLaserHeal={(persona) => {
                const reviveSq = pickRandomReviveSquare(displayedBoard, playerColor);
                triggerLaserSequence(displayedBoard, playerColor, persona, {
                  previewOnly: true,
                  isHeal: true,
                  targetSquare: reviveSq,
                });
              }}
              onToggleShowMoveRatings={() => setShowMoveRatings((v) => !v)}
              onToggleChessComUi={() => {
                if (chessComUiEnabled) {
                  setChessComUiEnabled(false);
                } else if (chessComUiConsentAccepted) {
                  setChessComUiEnabled(true);
                } else {
                  setConsentModalOpen(true);
                }
              }}
              onRevokeChessComConsent={() => {
                setChessComUiConsentAccepted(false);
                setChessComUiEnabled(false);
              }}
              onChangePieceSet={setPieceSet}
            />
          )}
        </aside>
      </div>

      {/* Tournament intro cutscene overlay */}
      <TournamentCutscene
        open={showTournamentCutscene}
        whiteModel={whiteConfig.model}
        whiteEffort={whiteConfig.effort}
        blackModel={blackConfig.model}
        blackEffort={blackConfig.effort}
        onComplete={handleTournamentCutsceneComplete}
      />

      {/* Endgame outcome modal */}
      {showGameOverModal && gameResult && (
        <GameOverModal
          result={gameResult}
          playerColor={playerColor}
          moveCount={history.length}
          opponentName={opponentLabel}
          onPlayAgain={() => startNewGame()}
          onReviewBoard={() => setShowGameOverModal(false)}
          onAnalyzeMatch={handleAnalyzeMatch}
        />
      )}

      {/* User consent modal for Chess.com-style UI, pieces, icons & fonts */}
      <ChessComConsentModal
        open={consentModalOpen}
        onCancel={() => setConsentModalOpen(false)}
        onConfirm={() => {
          setChessComUiConsentAccepted(true);
          setChessComUiEnabled(true);
          setConsentModalOpen(false);
        }}
      />

      {/* Account, Google Sign-In & Profile Picture studio */}
      <ProfileSettingsModal
        open={profileModalOpen}
        user={authUser}
        authLoading={authLoading}
        displayName={displayName}
        avatarKind={avatarKind}
        avatarPreset={avatarPreset}
        googlePhotoUrl={googlePhotoUrl}
        customAvatarDataUrl={customAvatarDataUrl}
        vaultStatus={vaultStatus}
        onClose={() => setProfileModalOpen(false)}
        onSignInGoogle={handleSignInGoogle}
        onSignOut={handleSignOut}
        onSaveProfile={handleSaveUserProfile}
        onUploadCustomAvatar={handleUploadCustomAvatar}
        onRemoveCustomAvatar={handleRemoveCustomAvatar}
        onOpenVaultTab={() => {
          setActiveTab('api');
          setFocusVaultSignal((n) => n + 1);
        }}
      />
      {/* Cursed Levy 0.5s coin roll cutscene (50% chance for double laser) */}
      <LevyCoinCutscene event={levyCoinEvent} />
      {/* Cursed Levy / Cursed Mittens animated laser eyes overlay */}
      <LaserEyesOverlay
        event={activeLaserEvent}
        soundEnabled={soundEnabled}
        onImpact={handleLaserImpact}
        onComplete={handleLaserComplete}
      />
    </div>
    </UiSkinProvider>
  );
}
