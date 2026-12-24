import type { GamePreferences } from '../game/types';
import { normalizeMaxOutputTokens } from '../game/validation';

const PREFS_KEY = 'gambit_arena_prefs_v1';

export const DEFAULT_PREFERENCES: GamePreferences = {
  baseUrl: 'https://api.apillmfree.com/v1',
  model: '',
  effort: 'auto',
  boardTheme: 'green',
  timeControl: '10+0',
  sidePreference: 'white',
  soundEnabled: true,
  animationSpeed: 'normal',
  showEvalBar: true,
  showCoordinates: true,
  activeProfileId: null,
  stockfishEnabled: false,
  stockfishStrength: 'master',
  stockfishMode: 'api',
  helperPersona: 'stockfish',
  maxOutputTokens: null,
  showMoveRatings: false,
  chessComUiEnabled: false,
  chessComUiConsentAccepted: false,
  pieceSet: 'maestro',
};

export function loadPreferences(): GamePreferences {
  if (typeof window === 'undefined') return DEFAULT_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<GamePreferences>;
    const consentAccepted =
      typeof parsed.chessComUiConsentAccepted === 'boolean'
        ? parsed.chessComUiConsentAccepted
        : false;
    return {
      baseUrl: typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim() ? parsed.baseUrl : DEFAULT_PREFERENCES.baseUrl,
      model: typeof parsed.model === 'string' ? parsed.model : DEFAULT_PREFERENCES.model,
      effort:
        parsed.effort && ['auto', 'none', 'low', 'medium', 'high', 'xhigh', 'max'].includes(parsed.effort)
          ? parsed.effort
          : DEFAULT_PREFERENCES.effort,
      boardTheme:
        parsed.boardTheme && ['green', 'walnut', 'slate', 'navy', 'coral'].includes(parsed.boardTheme)
          ? parsed.boardTheme
          : DEFAULT_PREFERENCES.boardTheme,
      timeControl:
        parsed.timeControl && ['untimed', '10+0', '5+0', '3+2', '1+0'].includes(parsed.timeControl)
          ? parsed.timeControl
          : DEFAULT_PREFERENCES.timeControl,
      sidePreference:
        parsed.sidePreference && ['white', 'black', 'random'].includes(parsed.sidePreference)
          ? parsed.sidePreference
          : DEFAULT_PREFERENCES.sidePreference,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : DEFAULT_PREFERENCES.soundEnabled,
      animationSpeed:
        parsed.animationSpeed && ['fast', 'normal', 'slow', 'off'].includes(parsed.animationSpeed)
          ? parsed.animationSpeed
          : DEFAULT_PREFERENCES.animationSpeed,
      showEvalBar: typeof parsed.showEvalBar === 'boolean' ? parsed.showEvalBar : DEFAULT_PREFERENCES.showEvalBar,
      showCoordinates: typeof parsed.showCoordinates === 'boolean' ? parsed.showCoordinates : DEFAULT_PREFERENCES.showCoordinates,
      activeProfileId:
        typeof parsed.activeProfileId === 'string' && parsed.activeProfileId.trim()
          ? parsed.activeProfileId.trim().slice(0, 100)
          : null,
      stockfishEnabled: typeof parsed.stockfishEnabled === 'boolean' ? parsed.stockfishEnabled : false,
      stockfishStrength:
        parsed.stockfishStrength && ['club', 'strong', 'master', 'max'].includes(parsed.stockfishStrength)
          ? parsed.stockfishStrength
          : 'master',
      stockfishMode:
        parsed.stockfishMode === 'local' || parsed.stockfishMode === 'api'
          ? parsed.stockfishMode
          : 'api',
      helperPersona:
        parsed.helperPersona === 'levy' ||
        parsed.helperPersona === 'mittens' ||
        parsed.helperPersona === 'stockfish'
          ? parsed.helperPersona
          : 'stockfish',
      maxOutputTokens: normalizeMaxOutputTokens(parsed.maxOutputTokens),
      showMoveRatings: typeof parsed.showMoveRatings === 'boolean' ? parsed.showMoveRatings : false,
      chessComUiConsentAccepted: consentAccepted,
      chessComUiEnabled:
        consentAccepted && typeof parsed.chessComUiEnabled === 'boolean'
          ? parsed.chessComUiEnabled
          : false,
      pieceSet:
        parsed.pieceSet &&
        ['maestro', 'cburnett', 'chessnut', 'merida', 'staunty'].includes(parsed.pieceSet)
          ? parsed.pieceSet
          : 'maestro',
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: GamePreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}
