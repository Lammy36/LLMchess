import { Cpu, Sparkles, Volume2, VolumeX, Zap } from 'lucide-react';
import type {
  AnimationSpeed,
  BoardThemeId,
  HelperPersona,
  PieceSetId,
  SidePreference,
  StockfishMode,
  StockfishStrengthId,
  TimeControlId,
} from '../game/types';
import { ANIMATION_SPEEDS, BOARD_THEMES, TIME_CONTROLS } from '../game/validation';
import { CURSED_BOT_META } from '../utils/laserTarget';
import { STOCKFISH_PRESETS } from '../utils/stockfishEngine';

interface SettingsPanelProps {
  boardTheme: BoardThemeId;
  timeControl: TimeControlId;
  sidePreference: SidePreference;
  animationSpeed: AnimationSpeed;
  soundEnabled: boolean;
  showEvalBar: boolean;
  showCoordinates: boolean;
  onChangeBoardTheme: (theme: BoardThemeId) => void;
  onChangeTimeControl: (tc: TimeControlId) => void;
  onChangeSidePreference: (side: SidePreference) => void;
  onChangeAnimationSpeed: (speed: AnimationSpeed) => void;
  onToggleSound: () => void;
  onToggleEvalBar: () => void;
  onToggleCoordinates: () => void;
  onNewGame: () => void;
  stockfishEnabled: boolean;
  stockfishStrength: StockfishStrengthId;
  stockfishMode: StockfishMode;
  helperPersona: HelperPersona;
  showMoveRatings: boolean;
  chessComUiEnabled: boolean;
  chessComUiConsentAccepted: boolean;
  pieceSet: PieceSetId;
  onToggleStockfish: () => void;
  onChangeStockfishStrength: (strength: StockfishStrengthId) => void;
  onChangeStockfishMode: (mode: StockfishMode) => void;
  onChangeHelperPersona: (persona: HelperPersona) => void;
  onPreviewLaser: (persona: Exclude<HelperPersona, 'stockfish'>) => void;
  onPreviewLaserHeal?: (persona: Exclude<HelperPersona, 'stockfish'>) => void;
  onToggleShowMoveRatings: () => void;
  onToggleChessComUi: () => void;
  onRevokeChessComConsent: () => void;
  onChangePieceSet: (pieceSet: PieceSetId) => void;
}

const PIECE_SET_OPTIONS: { id: PieceSetId; label: string; license: string }[] = [
  { id: 'maestro', label: 'Maestro', license: 'Lichess · CC BY-NC-SA 4.0' },
  { id: 'cburnett', label: 'Cburnett', license: 'Lichess · GPLv2+' },
  { id: 'chessnut', label: 'Chessnut', license: 'Lichess · Apache 2.0' },
  { id: 'merida', label: 'Merida', license: 'Lichess · GPLv2+' },
  { id: 'staunty', label: 'Staunty', license: 'Lichess · CC BY-NC-SA 4.0' },
];

export function SettingsPanel({
  boardTheme,
  timeControl,
  sidePreference,
  animationSpeed,
  soundEnabled,
  showEvalBar,
  showCoordinates,
  onChangeBoardTheme,
  onChangeTimeControl,
  onChangeSidePreference,
  onChangeAnimationSpeed,
  onToggleSound,
  onToggleEvalBar,
  onToggleCoordinates,
  onNewGame,
  stockfishEnabled,
  stockfishStrength,
  stockfishMode,
  helperPersona,
  showMoveRatings,
  chessComUiEnabled,
  chessComUiConsentAccepted,
  pieceSet,
  onToggleStockfish,
  onChangeStockfishStrength,
  onChangeStockfishMode,
  onChangeHelperPersona,
  onPreviewLaser,
  onPreviewLaserHeal,
  onToggleShowMoveRatings,
  onToggleChessComUi,
  onRevokeChessComConsent,
  onChangePieceSet,
}: SettingsPanelProps) {
  const activeCursedMeta = helperPersona === 'stockfish' ? null : CURSED_BOT_META[helperPersona];
  return (
    <div className="flex flex-col flex-1 min-h-0 anim-panel-enter">
      <div className="flex-1 overflow-y-auto chess-scroll px-4 py-4 space-y-5">
        {/* Board Themes */}
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold text-[#e5e3de]">Board Theme</h2>
          <div className="grid grid-cols-5 gap-2">
            {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => {
              const t = BOARD_THEMES[id];
              const active = boardTheme === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeBoardTheme(id)}
                  aria-label={`${t.name} theme`}
                  aria-pressed={active}
                  title={t.name}
                  className="flex flex-col items-center gap-1.5 group"
                >
                  <div
                    className={`w-full aspect-square rounded-[5px] overflow-hidden grid grid-cols-2 grid-rows-2 transition-transform duration-150 ${
                      active
                        ? 'ring-2 ring-[#81b64c] ring-offset-2 ring-offset-[#262421] scale-105'
                        : 'opacity-85 group-hover:opacity-100 group-hover:scale-105'
                    }`}
                  >
                    <span style={{ backgroundColor: t.light }} />
                    <span style={{ backgroundColor: t.dark }} />
                    <span style={{ backgroundColor: t.dark }} />
                    <span style={{ backgroundColor: t.light }} />
                  </div>
                  <span className="text-[10px] font-medium text-[#b5b2ac] truncate w-full text-center">
                    {t.name.split(' ')[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <hr className="border-[#383530]" />

        {/* Match defaults */}
        <section className="space-y-3">
          <div>
            <span className="block text-xs font-bold text-[#e5e3de] mb-1.5">Play As</span>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-md bg-[#1e1c1a] border border-[#3a3732]">
              {(
                [
                  { id: 'white', label: 'White' },
                  { id: 'black', label: 'Black' },
                  { id: 'random', label: 'Random' },
                ] as { id: SidePreference; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={sidePreference === opt.id}
                  onClick={() => onChangeSidePreference(opt.id)}
                  className={`h-8 rounded text-xs font-semibold transition-all whitespace-nowrap ${
                    sidePreference === opt.id
                      ? 'bg-[#46433e] text-white shadow-sm'
                      : 'text-[#b5b2ac] hover:bg-[#2f2d29] hover:text-[#f5f5f4]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="settings-time-control" className="block text-xs font-bold text-[#e5e3de] mb-1.5">
              Time Control
            </label>
            <select
              id="settings-time-control"
              value={timeControl}
              onChange={(e) => onChangeTimeControl(e.target.value as TimeControlId)}
              className="w-full h-9 px-2.5 rounded-md bg-[#1e1c1a] border border-[#403d38] text-sm text-[#f5f5f4]"
            >
              {TIME_CONTROLS.map((tc) => (
                <option key={tc.id} value={tc.id}>
                  {tc.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={onToggleStockfish}
              aria-pressed={stockfishEnabled}
              className="w-full h-10 px-3 rounded-md bg-[#201e1b] hover:bg-[#2f2c28] border border-[#36332e] flex items-center justify-between text-xs font-semibold text-[#e5e3de] transition-colors"
            >
              <span className="flex items-center gap-2 min-w-0">
                {activeCursedMeta ? (
                  <img
                    src={activeCursedMeta.normalAvatar}
                    alt=""
                    aria-hidden="true"
                    className="w-5 h-5 rounded-[3px] object-cover shrink-0 bg-[#1c1a17]"
                  />
                ) : (
                  <Cpu className={`w-4 h-4 shrink-0 ${stockfishEnabled ? 'text-[#9fd26b]' : 'text-[#9c9891]'}`} />
                )}
                <span className="truncate">
                  {activeCursedMeta
                    ? `${activeCursedMeta.displayName} Plays For You`
                    : 'Stockfish Plays For You'}
                </span>
              </span>
              <span className={stockfishEnabled ? 'text-[#9fd26b] shrink-0' : 'text-[#8f8b84] shrink-0'}>
                {stockfishEnabled ? 'On' : 'Off'}
              </span>
            </button>

            {stockfishEnabled && (
              <div className="space-y-2 anim-row-enter">
                <div
                  role="group"
                  aria-label="Bot persona"
                  className="grid grid-cols-3 gap-1.5"
                >
                  <button
                    type="button"
                    aria-pressed={helperPersona === 'stockfish'}
                    onClick={() => onChangeHelperPersona('stockfish')}
                    className={`p-2 rounded-md border flex flex-col items-center gap-1 transition-all ${
                      helperPersona === 'stockfish'
                        ? 'bg-[#313829] border-[#81b64c] text-white'
                        : 'bg-[#1b1917] border-[#34312d] text-[#a39f98] hover:border-[#4e4a43] hover:text-white'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-[4px] bg-[#2a2723] flex items-center justify-center">
                      <Cpu className="w-4 h-4 text-[#9fd26b]" />
                    </div>
                    <span className="text-[10px] font-bold truncate w-full text-center">
                      Stockfish
                    </span>
                  </button>

                  {(['levy', 'mittens'] as const).map((id) => {
                    const meta = CURSED_BOT_META[id];
                    const active = helperPersona === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChangeHelperPersona(id)}
                        className={`p-2 rounded-md border flex flex-col items-center gap-1 transition-all ${
                          active
                            ? 'bg-[#361b1b] border-red-500 text-white shadow-[0_0_12px_rgba(239,68,68,0.28)]'
                            : 'bg-[#1b1917] border-[#34312d] text-[#a39f98] hover:border-[#4e4a43] hover:text-white'
                        }`}
                      >
                        <img
                          src={active ? meta.cursedAvatar : meta.normalAvatar}
                          alt=""
                          aria-hidden="true"
                          draggable={false}
                          className={`w-8 h-8 rounded-[4px] object-cover bg-[#2a2723] ${
                            active
                              ? id === 'mittens'
                                ? 'mittens-cursed-filter'
                                : 'levy-cursed-filter'
                              : ''
                          }`}
                        />
                        <span className="text-[10px] font-bold truncate w-full text-center">
                          {meta.displayName}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {activeCursedMeta && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onPreviewLaser(activeCursedMeta.id)}
                      className="h-8 px-2.5 rounded-md bg-red-600/90 hover:bg-red-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Zap className="w-3.5 h-3.5 shrink-0" />
                      <span>Preview Laser</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onPreviewLaserHeal?.(activeCursedMeta.id)}
                      className="h-8 px-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-amber-950 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-sm"
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-900" />
                      <span>Preview Heal</span>
                    </button>
                  </div>
                )}

                <div
                  role="group"
                  aria-label="Stockfish engine mode"
                  className="grid grid-cols-2 gap-1.5 p-1 rounded-md bg-[#1e1c1a] border border-[#3a3732]"
                >
                  <button
                    type="button"
                    aria-pressed={stockfishMode === 'api'}
                    title="Use public Stockfish API (falls back to local if unavailable)"
                    onClick={() => onChangeStockfishMode('api')}
                    className={`h-8 rounded text-xs font-semibold transition-all whitespace-nowrap ${
                      stockfishMode === 'api'
                        ? 'bg-[#46433e] text-white shadow-sm'
                        : 'text-[#b5b2ac] hover:bg-[#2f2d29] hover:text-[#f5f5f4]'
                    }`}
                  >
                    API
                  </button>
                  <button
                    type="button"
                    aria-pressed={stockfishMode === 'local'}
                    title="Run Stockfish 19 WASM locally in your browser"
                    onClick={() => onChangeStockfishMode('local')}
                    className={`h-8 rounded text-xs font-semibold transition-all whitespace-nowrap ${
                      stockfishMode === 'local'
                        ? 'bg-[#46433e] text-white shadow-sm'
                        : 'text-[#b5b2ac] hover:bg-[#2f2d29] hover:text-[#f5f5f4]'
                    }`}
                  >
                    Local
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-1.5 p-1 rounded-md bg-[#1e1c1a] border border-[#3a3732]">
                  {STOCKFISH_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={stockfishStrength === preset.id}
                      title={preset.description}
                      onClick={() => onChangeStockfishStrength(preset.id)}
                      className={`h-8 rounded text-xs font-semibold transition-all whitespace-nowrap ${
                        stockfishStrength === preset.id
                          ? 'bg-[#81b64c] text-[#151e0c]'
                          : 'text-[#b5b2ac] hover:bg-[#2f2d29] hover:text-[#f5f5f4]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        <hr className="border-[#383530]" />

        {/* Animations & display */}
        <section className="space-y-3">
          <div>
            <span className="block text-xs font-bold text-[#e5e3de] mb-1.5">Piece Animation</span>
            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-md bg-[#1e1c1a] border border-[#3a3732]">
              {ANIMATION_SPEEDS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={animationSpeed === opt.id}
                  onClick={() => onChangeAnimationSpeed(opt.id)}
                  className={`h-8 rounded text-xs font-semibold transition-all whitespace-nowrap ${
                    animationSpeed === opt.id
                      ? 'bg-[#81b64c] text-[#151e0c]'
                      : 'text-[#b5b2ac] hover:bg-[#2f2d29] hover:text-[#f5f5f4]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={soundEnabled}
              className="w-full h-10 px-3 rounded-md bg-[#201e1b] hover:bg-[#2f2c28] border border-[#36332e] flex items-center justify-between text-xs font-semibold text-[#e5e3de] transition-colors"
            >
              <span className="flex items-center gap-2">
                {soundEnabled ? <Volume2 className="w-4 h-4 text-[#9fd26b]" /> : <VolumeX className="w-4 h-4 text-[#9c9891]" />}
                Sound Effects
              </span>
              <span className={soundEnabled ? 'text-[#9fd26b]' : 'text-[#8f8b84]'}>
                {soundEnabled ? 'On' : 'Off'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleEvalBar}
              aria-pressed={showEvalBar}
              className="w-full h-10 px-3 rounded-md bg-[#201e1b] hover:bg-[#2f2c28] border border-[#36332e] flex items-center justify-between text-xs font-semibold text-[#e5e3de] transition-colors"
            >
              <span>Material Bar</span>
              <span className={showEvalBar ? 'text-[#9fd26b]' : 'text-[#8f8b84]'}>
                {showEvalBar ? 'Shown' : 'Hidden'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleCoordinates}
              aria-pressed={showCoordinates}
              className="w-full h-10 px-3 rounded-md bg-[#201e1b] hover:bg-[#2f2c28] border border-[#36332e] flex items-center justify-between text-xs font-semibold text-[#e5e3de] transition-colors"
            >
              <span>Board Coordinates</span>
              <span className={showCoordinates ? 'text-[#9fd26b]' : 'text-[#8f8b84]'}>
                {showCoordinates ? 'Shown' : 'Hidden'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleShowMoveRatings}
              aria-pressed={showMoveRatings}
              className="w-full h-10 px-3 rounded-md bg-[#201e1b] hover:bg-[#2f2c28] border border-[#36332e] flex items-center justify-between text-xs font-semibold text-[#e5e3de] transition-colors"
            >
              <span>Show Move Ratings on Board</span>
              <span className={showMoveRatings ? 'text-[#9fd26b]' : 'text-[#8f8b84]'}>
                {showMoveRatings ? 'On' : 'Off'}
              </span>
            </button>

            <div className="pt-1 space-y-2">
              <button
                type="button"
                onClick={onToggleChessComUi}
                aria-pressed={chessComUiEnabled}
                className="w-full min-h-[42px] px-3 py-2 rounded-md bg-[#201e1b] hover:bg-[#2f2c28] border border-[#36332e] flex items-center justify-between gap-2 text-xs font-semibold text-[#e5e3de] transition-colors text-left"
              >
                <span className="truncate">Chess.com UI + Lichess Pieces &amp; Icons</span>
                <span className={chessComUiEnabled ? 'text-[#9fd26b] shrink-0' : 'text-[#8f8b84] shrink-0'}>
                  {chessComUiEnabled ? 'On' : 'Off'}
                </span>
              </button>

              {chessComUiEnabled && (
                <div className="space-y-1.5 anim-row-enter">
                  <span className="block text-[11px] font-bold text-[#c9c5bd]">
                    Piece Set (from Lichess Open-Source SVGs)
                  </span>
                  <div className="grid grid-cols-5 gap-1.5">
                    {PIECE_SET_OPTIONS.map((opt) => {
                      const active = pieceSet === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangePieceSet(opt.id)}
                          aria-pressed={active}
                          title={`${opt.label} (${opt.license})`}
                          className={`p-1.5 rounded-md border flex flex-col items-center gap-1 transition-all ${
                            active
                              ? 'bg-[#313829] border-[#81b64c] text-white'
                              : 'bg-[#1b1917] border-[#34312d] text-[#a39f98] hover:border-[#4e4a43] hover:text-white'
                          }`}
                        >
                          <img
                            src={`/pieces/${opt.id}/wN.svg`}
                            alt=""
                            aria-hidden="true"
                            draggable={false}
                            className="w-6 h-6 object-contain"
                          />
                          <span className="text-[10px] font-semibold truncate w-full text-center">
                            {opt.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex items-start justify-between gap-2 px-0.5 text-[11px] text-[#949088] leading-snug">
                <span>
                  Credits: Chess.com (UI, menu &amp; Game Review layout), Lichess (official piece
                  SVGs), FontAwesome (icons).
                </span>
                {chessComUiConsentAccepted && (
                  <button
                    type="button"
                    onClick={onRevokeChessComConsent}
                    className="text-[#c9c5bd] hover:text-white underline underline-offset-2 whitespace-nowrap shrink-0"
                  >
                    Revoke
                  </button>
                )}
              </div>
            </div>
          </div>

          <p className="text-[11px] text-[#949088] leading-relaxed">
            Right-click a square to highlight it, or right-drag between squares to draw arrows. Hold Shift for red or Alt for amber.
          </p>
        </section>
      </div>

      <div className="px-4 pb-4 pt-3 border-t border-[#383530]">
        <button
          type="button"
          onClick={onNewGame}
          className="w-full h-11 rounded-md chess-btn-primary font-extrabold text-sm tracking-tight whitespace-nowrap"
        >
          Start New Game
        </button>
      </div>
    </div>
  );
}
