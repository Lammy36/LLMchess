import { BrainCircuit, Pause, Play, Radio, RotateCcw, Trophy, Zap } from 'lucide-react';
import type { Color, GameResult, MoveRecord, ReasoningEffort } from '../game/types';
import { EFFORT_OPTIONS } from '../game/validation';
import { ModelLogoAvatar } from './ModelLogoAvatar';

export interface AiModelConfig {
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  effort: ReasoningEffort;
  maxOutputTokens: number | null;
}

interface TournamentPanelProps {
  whiteConfig: AiModelConfig;
  blackConfig: AiModelConfig;
  onChangeWhiteConfig: (updates: Partial<AiModelConfig>) => void;
  onChangeBlackConfig: (updates: Partial<AiModelConfig>) => void;
  tournamentRunning: boolean;
  tournamentPaused: boolean;
  matchSpeedMs: number;
  onChangeMatchSpeedMs: (ms: number) => void;
  onStartTournament: () => void;
  onPauseTournament: () => void;
  onResumeTournament: () => void;
  onResetTournament: () => void;
  onOpenThoughtsTab: () => void;
  liveThoughts: string;
  liveThoughtsColor: Color | null;
  liveThoughtsModel: string | null;
  commentary: string[];
  history: MoveRecord[];
  gameResult: GameResult | null;
  turn: Color;
  thinkingWhite: boolean;
  thinkingBlack: boolean;
}

interface EffortSliderProps {
  id: string;
  label: string;
  value: ReasoningEffort;
  onChange: (next: ReasoningEffort) => void;
}

function EffortSlider({ id, label, value, onChange }: EffortSliderProps) {
  const index = Math.max(
    0,
    EFFORT_OPTIONS.findIndex((o) => o.id === value)
  );
  const current = EFFORT_OPTIONS[index] || EFFORT_OPTIONS[0];
  const progressPct = EFFORT_OPTIONS.length > 1 ? (index / (EFFORT_OPTIONS.length - 1)) * 100 : 0;

  return (
    <div className="pt-1.5 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[10px] uppercase font-bold text-[#9c9891]">
          {label} Effort
        </label>
        <span className="text-[11px] font-mono font-bold text-[#b3de84]">
          {current.label}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={EFFORT_OPTIONS.length - 1}
        step={1}
        value={index}
        onChange={(e) => {
          const nextIdx = Number(e.target.value);
          const opt = EFFORT_OPTIONS[nextIdx];
          if (opt) onChange(opt.id);
        }}
        aria-valuetext={`${current.label} (${current.description})`}
        className="effort-slider"
        style={{
          background: `linear-gradient(to right, #81b64c 0%, #81b64c ${progressPct}%, #302d28 ${progressPct}%, #302d28 100%)`,
        }}
      />
      <div className="flex items-center justify-between gap-0.5">
        {EFFORT_OPTIONS.map((opt) => {
          const active = opt.id === current.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              title={opt.description}
              className={`text-[9px] font-mono px-0.5 py-0.5 rounded transition-colors ${
                active ? 'text-[#c9eba4] font-bold' : 'text-[#848078] hover:text-[#d4d1cb]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TournamentPanel({
  whiteConfig,
  blackConfig,
  onChangeWhiteConfig,
  onChangeBlackConfig,
  tournamentRunning,
  tournamentPaused,
  matchSpeedMs,
  onChangeMatchSpeedMs,
  onStartTournament,
  onPauseTournament,
  onResumeTournament,
  onResetTournament,
  onOpenThoughtsTab,
  liveThoughts,
  liveThoughtsColor,
  liveThoughtsModel,
  commentary,
  history,
  gameResult,
  turn,
  thinkingWhite,
  thinkingBlack,
}: TournamentPanelProps) {
  const anyThinking = thinkingWhite || thinkingBlack;

  return (
    <div className="flex flex-col flex-1 min-h-0 anim-panel-enter">
      <div className="flex-1 overflow-y-auto chess-scroll px-4 py-3.5 space-y-4">
        {/* Tournament Header */}
        <div className="p-3 rounded-lg bg-[#2f2d29] border border-[#3e3b37] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-[#81b64c]/20 flex items-center justify-center text-[#81b64c] shrink-0">
              <Trophy className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-xs font-extrabold text-white">AI vs AI Arena Tournament</h2>
              <p className="text-[11px] text-[#a6a29b]">Autonomous model battle with live commentary</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {tournamentRunning && !tournamentPaused ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#a4cf77] px-2 py-0.5 rounded bg-[#27381c]">
                <Radio className="w-3 h-3 text-[#a4cf77]" />
                Live
              </span>
            ) : tournamentPaused ? (
              <span className="text-[11px] font-bold text-[#f2dfa8] px-2 py-0.5 rounded bg-[#3d3322]">
                Paused
              </span>
            ) : (
              <span className="text-[11px] font-medium text-[#9c9891]">Ready</span>
            )}
          </div>
        </div>

        {/* Match Controls */}
        <div className="grid grid-cols-2 gap-2">
          {!tournamentRunning ? (
            <button
              type="button"
              onClick={onStartTournament}
              className="h-9 rounded-md chess-btn-primary text-xs font-bold flex items-center justify-center gap-2"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Start Tournament
            </button>
          ) : tournamentPaused ? (
            <button
              type="button"
              onClick={onResumeTournament}
              className="h-9 rounded-md chess-btn-primary text-xs font-bold flex items-center justify-center gap-2"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Resume Match
            </button>
          ) : (
            <button
              type="button"
              onClick={onPauseTournament}
              className="h-9 rounded-md bg-[#4d4223] hover:bg-[#5e512a] text-[#fbeec2] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <Pause className="w-3.5 h-3.5" />
              Pause Match
            </button>
          )}

          <button
            type="button"
            onClick={onResetTournament}
            className="h-9 rounded-md chess-btn-secondary text-xs font-bold flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Match
          </button>
        </div>

        {/* Live thoughts quick preview & jump button */}
        <div className="p-2.5 rounded-lg bg-[#1f261a] border border-[#3e5728] space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-[#c9eba4]">
              <BrainCircuit className="w-3.5 h-3.5 text-[#a4cf77] shrink-0" />
              {anyThinking
                ? `${liveThoughtsColor === 'w' ? 'White' : 'Black'} · ${liveThoughtsModel || 'Thinking'}`
                : 'Live LLM Thoughts'}
            </span>
            <button
              type="button"
              onClick={onOpenThoughtsTab}
              className="text-[11px] font-semibold text-[#a4cf77] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Open Thoughts →
            </button>
          </div>
          {anyThinking && (
            <p className="font-mono text-[11px] leading-snug text-[#d9e9c8] line-clamp-2 break-words">
              {liveThoughts || 'Waiting for reasoning stream…'}
              <span className="streaming-caret" aria-hidden="true" />
            </p>
          )}
        </div>

        {/* Speed Selector */}
        <div className="flex items-center justify-between text-xs text-[#b5b2ac] px-1">
          <span className="font-semibold text-[#e5e3de]">Turn Pacing</span>
          <div className="flex items-center gap-1">
            {[
              { label: 'Fast (1s)', ms: 1000 },
              { label: 'Normal (2.5s)', ms: 2500 },
              { label: 'Relaxed (4s)', ms: 4000 },
            ].map((spd) => {
              const active = matchSpeedMs === spd.ms;
              return (
                <button
                  key={spd.ms}
                  type="button"
                  onClick={() => onChangeMatchSpeedMs(spd.ms)}
                  className={`px-2 py-1 rounded text-[11px] font-semibold transition-all ${
                    active ? 'bg-[#81b64c] text-[#151e0c]' : 'bg-[#302e2b] hover:bg-[#3c3934] text-[#a6a29b]'
                  }`}
                >
                  {spd.label}
                </button>
              );
            })}
          </div>
        </div>

        <hr className="border-[#383530]" />

        {/* White Model Config */}
        <section className="space-y-2.5 p-3 rounded-lg bg-[#211f1c] border border-[#383530]">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold text-[#f5f5f4] flex items-center gap-2">
              <ModelLogoAvatar name={whiteConfig.model} size="xs" />
              <span className="w-2.5 h-2.5 rounded-full bg-white border border-[#403d38] inline-block shrink-0" />
              White Contender
            </h3>
            <span className="text-[11px] font-mono text-[#a4cf77]">
              {thinkingWhite ? 'Thinking…' : turn === 'w' && tournamentRunning && !gameResult ? 'Turn' : ''}
            </span>
          </div>
          <div className="space-y-2">
            <div>
              <label htmlFor="white-model-input" className="block text-[10px] uppercase font-bold text-[#9c9891] mb-1">
                Model ID / Name
              </label>
              <input
                id="white-model-input"
                type="text"
                value={whiteConfig.model}
                onChange={(e) => onChangeWhiteConfig({ model: e.target.value })}
                placeholder="e.g. gpt-4o, llama-3-70b"
                className="w-full h-8 px-2.5 rounded bg-[#181614] border border-[#3e3b37] text-xs font-mono text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="white-base-url-input" className="block text-[10px] uppercase font-bold text-[#9c9891] mb-1">
                  Base URL
                </label>
                <input
                  id="white-base-url-input"
                  type="text"
                  value={whiteConfig.baseUrl}
                  onChange={(e) => onChangeWhiteConfig({ baseUrl: e.target.value })}
                  className="w-full h-8 px-2.5 rounded bg-[#181614] border border-[#3e3b37] text-xs font-mono text-white"
                />
              </div>
              <div>
                <label htmlFor="white-api-key-input" className="block text-[10px] uppercase font-bold text-[#9c9891] mb-1">
                  API Key
                </label>
                <input
                  id="white-api-key-input"
                  type="password"
                  value={whiteConfig.apiKey}
                  onChange={(e) => onChangeWhiteConfig({ apiKey: e.target.value })}
                  placeholder="0000000000 or sk-..."
                  className="w-full h-8 px-2.5 rounded bg-[#181614] border border-[#3e3b37] text-xs font-mono text-white"
                />
              </div>
            </div>
            <EffortSlider
              id="white-effort-slider"
              label="White"
              value={whiteConfig.effort}
              onChange={(effort) => onChangeWhiteConfig({ effort })}
            />
          </div>
        </section>

        {/* Black Model Config */}
        <section className="space-y-2.5 p-3 rounded-lg bg-[#211f1c] border border-[#383530]">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold text-[#f5f5f4] flex items-center gap-2">
              <ModelLogoAvatar name={blackConfig.model} size="xs" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#3d3a35] border border-[#555] inline-block shrink-0" />
              Black Contender
            </h3>
            <span className="text-[11px] font-mono text-[#a4cf77]">
              {thinkingBlack ? 'Thinking…' : turn === 'b' && tournamentRunning && !gameResult ? 'Turn' : ''}
            </span>
          </div>
          <div className="space-y-2">
            <div>
              <label htmlFor="black-model-input" className="block text-[10px] uppercase font-bold text-[#9c9891] mb-1">
                Model ID / Name
              </label>
              <input
                id="black-model-input"
                type="text"
                value={blackConfig.model}
                onChange={(e) => onChangeBlackConfig({ model: e.target.value })}
                placeholder="e.g. claude-3.5-sonnet, deepseek-chat"
                className="w-full h-8 px-2.5 rounded bg-[#181614] border border-[#3e3b37] text-xs font-mono text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="black-base-url-input" className="block text-[10px] uppercase font-bold text-[#9c9891] mb-1">
                  Base URL
                </label>
                <input
                  id="black-base-url-input"
                  type="text"
                  value={blackConfig.baseUrl}
                  onChange={(e) => onChangeBlackConfig({ baseUrl: e.target.value })}
                  className="w-full h-8 px-2.5 rounded bg-[#181614] border border-[#3e3b37] text-xs font-mono text-white"
                />
              </div>
              <div>
                <label htmlFor="black-api-key-input" className="block text-[10px] uppercase font-bold text-[#9c9891] mb-1">
                  API Key
                </label>
                <input
                  id="black-api-key-input"
                  type="password"
                  value={blackConfig.apiKey}
                  onChange={(e) => onChangeBlackConfig({ apiKey: e.target.value })}
                  placeholder="0000000000 or sk-..."
                  className="w-full h-8 px-2.5 rounded bg-[#181614] border border-[#3e3b37] text-xs font-mono text-white"
                />
              </div>
            </div>
            <EffortSlider
              id="black-effort-slider"
              label="Black"
              value={blackConfig.effort}
              onChange={(effort) => onChangeBlackConfig({ effort })}
            />
          </div>
        </section>

        <hr className="border-[#383530]" />

        {/* Live Broadcast Commentary Feed */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-[#e5e3de] flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-[#81b64c]" />
              Live Spectator Commentary
            </h3>
            <span className="text-[10px] font-mono text-[#9c9891]">{history.length} plies played</span>
          </div>
          <div className="p-3 rounded-md bg-[#1b1917] border border-[#36332e] max-h-48 overflow-y-auto chess-scroll space-y-2 text-xs font-sans text-[#d4d1cb]">
            {commentary.length === 0 ? (
              <p className="text-[#8f8b84] italic">
                Start the AI tournament to hear live broadcast commentary and analysis of every move and thought trace...
              </p>
            ) : (
              commentary.map((line, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2 pb-2 border-b border-[#2b2824] last:border-b-0 last:pb-0 anim-row-enter"
                >
                  <span className="text-[10px] font-mono text-[#81b64c] shrink-0 mt-0.5 tabular-nums">
                    #{commentary.length - idx}
                  </span>
                  <p className="leading-relaxed">{line}</p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
