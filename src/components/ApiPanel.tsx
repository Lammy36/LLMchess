import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import type {
  ApiErrorState,
  ApiProfile,
  ModelOption,
  ReasoningEffort,
  VaultStatus,
} from '../game/types';
import {
  EFFORT_OPTIONS,
  MAX_OUTPUT_TOKENS_MAX,
  MAX_OUTPUT_TOKENS_MIN,
  MAX_OUTPUT_TOKENS_PRESETS,
  PROVIDER_PRESETS,
  validateMaxOutputTokens,
} from '../game/validation';
import type { ProfileStorageMode } from '../utils/profileDb';
import { ModelSelector } from './ModelSelector';
import { ProfilePresets } from './ProfilePresets';
import { VaultGate } from './VaultGate';

interface ApiPanelProps {
  baseUrl: string;
  apiKey: string;
  model: string;
  effort: ReasoningEffort;
  maxOutputTokens: number | null;
  models: ModelOption[];
  fetchingModels: boolean;
  fetchError: ApiErrorState | null;
  fetchWarning: string | null;
  modelsFetched: boolean;
  focusApiKeySignal: number;
  focusVaultSignal: number;
  vaultStatus: VaultStatus;
  isSignedIn: boolean;
  onCreateVault: (passphrase: string) => Promise<{ ok: boolean; error?: string }>;
  onUnlockVault: (passphrase: string) => Promise<{ ok: boolean; error?: string }>;
  onLockVault: () => void;
  onRequestUnlockVault: () => void;
  onOpenAccountModal: () => void;
  onChangeBaseUrl: (value: string) => void;
  onChangeApiKey: (value: string) => void;
  onChangeModel: (value: string) => void;
  onChangeEffort: (value: ReasoningEffort) => void;
  onChangeMaxOutputTokens: (value: number | null) => void;
  onFetchModels: () => void;
  onApplyAndPlay: () => void;
  profiles: ApiProfile[];
  activeProfileId: string | null;
  storageMode: ProfileStorageMode;
  onSelectProfile: (profile: ApiProfile) => void;
  onSaveNewProfile: (name: string) => Promise<{ ok: boolean; error?: string }>;
  onUpdateActiveProfile: (name?: string) => Promise<{ ok: boolean; error?: string }>;
  onRenameProfile: (id: string, name: string) => Promise<{ ok: boolean; error?: string }>;
  onDeleteProfile: (id: string) => Promise<void>;
  onClearAllProfiles: () => Promise<void>;
}

export function ApiPanel({
  baseUrl,
  apiKey,
  model,
  effort,
  maxOutputTokens,
  models,
  fetchingModels,
  fetchError,
  fetchWarning,
  modelsFetched,
  focusApiKeySignal,
  focusVaultSignal,
  vaultStatus,
  isSignedIn,
  onCreateVault,
  onUnlockVault,
  onLockVault,
  onRequestUnlockVault,
  onOpenAccountModal,
  onChangeBaseUrl,
  onChangeApiKey,
  onChangeModel,
  onChangeEffort,
  onChangeMaxOutputTokens,
  onFetchModels,
  onApplyAndPlay,
  profiles,
  activeProfileId,
  storageMode,
  onSelectProfile,
  onSaveNewProfile,
  onUpdateActiveProfile,
  onRenameProfile,
  onDeleteProfile,
  onClearAllProfiles,
}: ApiPanelProps) {
  const [showKey, setShowKey] = useState(false);
  const [tokensDraft, setTokensDraft] = useState(maxOutputTokens === null ? '' : String(maxOutputTokens));
  const [tokensError, setTokensError] = useState<string | null>(null);
  const apiKeyRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTokensDraft(maxOutputTokens === null ? '' : String(maxOutputTokens));
    setTokensError(null);
  }, [maxOutputTokens]);

  useEffect(() => {
    if (focusApiKeySignal > 0) {
      apiKeyRef.current?.focus();
      apiKeyRef.current?.select();
    }
  }, [focusApiKeySignal]);

  useEffect(() => {
    if (
      fetchError &&
      (fetchError.code === 'auth' ||
        fetchError.code === 'forbidden' ||
        fetchError.code === 'missing_key')
    ) {
      apiKeyRef.current?.focus();
    }
  }, [fetchError]);

  const canPlay = Boolean(apiKey.trim() && baseUrl.trim() && model.trim());

  return (
    <div className="flex flex-col flex-1 min-h-0 anim-panel-enter">
      <div className="flex-1 overflow-y-auto chess-scroll px-4 py-3.5 space-y-4">
        {/* AES-256-GCM encrypted key vault gate */}
        <VaultGate
          status={vaultStatus}
          isSignedIn={isSignedIn}
          hasSavedProfiles={profiles.length > 0}
          focusVaultSignal={focusVaultSignal}
          onCreateVault={onCreateVault}
          onUnlockVault={onUnlockVault}
          onLockVault={onLockVault}
          onOpenAccountModal={onOpenAccountModal}
        />

        {/* Encrypted profile presets (synced to Firestore when signed in) */}
        <ProfilePresets
          profiles={profiles}
          activeProfileId={activeProfileId}
          storageMode={storageMode}
          vaultStatus={vaultStatus}
          baseUrl={baseUrl}
          apiKey={apiKey}
          model={model}
          effort={effort}
          onSelectProfile={onSelectProfile}
          onRequestUnlockVault={onRequestUnlockVault}
          onSaveNewProfile={onSaveNewProfile}
          onUpdateActiveProfile={onUpdateActiveProfile}
          onRenameProfile={onRenameProfile}
          onDeleteProfile={onDeleteProfile}
          onClearAllProfiles={onClearAllProfiles}
        />

        <hr className="border-[#383530]" />

        {/* Connection section */}
        <section className="space-y-3">
          <div>
            <label htmlFor="base-url-input" className="block text-xs font-bold text-[#e5e3de] mb-1.5">
              Base URL
            </label>
            <input
              id="base-url-input"
              type="url"
              value={baseUrl}
              onChange={(e) => onChangeBaseUrl(e.target.value)}
              placeholder="https://api.openai.com/v1"
              autoComplete="off"
              spellCheck={false}
              className="w-full h-9 px-3 rounded-md bg-[#1e1c1a] border border-[#403d38] text-sm text-[#f5f5f4] placeholder:text-[#73706a] font-mono transition-colors focus:border-[#81b64c]"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PROVIDER_PRESETS.map((preset) => {
                const active = baseUrl.replace(/\/+$/, '') === preset.baseUrl;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onChangeBaseUrl(preset.baseUrl)}
                    className={`px-2 py-1 text-[11px] font-semibold rounded transition-all whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#4b4741] text-white shadow-sm'
                        : 'bg-[#302e2b] text-[#b0aca5] hover:bg-[#3c3934] hover:text-[#f5f5f4]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="api-key-input" className="text-xs font-bold text-[#e5e3de]">
                API Key
              </label>
              <span className="text-[11px] text-[#9c9891]">Put any charater when base url is the default</span>
            </div>
            <div className="relative">
              <input
                ref={apiKeyRef}
                id="api-key-input"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => onChangeApiKey(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && baseUrl.trim() && apiKey.trim()) {
                    onFetchModels();
                  }
                }}
                placeholder="sk-..."
                autoComplete="off"
                spellCheck={false}
                className={`w-full h-9 pl-3 pr-10 rounded-md bg-[#1e1c1a] border text-sm text-[#f5f5f4] placeholder:text-[#73706a] font-mono transition-colors ${
                  fetchError &&
                  (fetchError.code === 'auth' ||
                    fetchError.code === 'forbidden' ||
                    fetchError.code === 'missing_key')
                    ? 'border-[#cf5752] focus-visible:outline-[#cf5752]'
                    : 'border-[#403d38]'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                className="absolute right-1.5 top-1.5 w-6 h-6 rounded text-[#9c9891] hover:text-[#f5f5f4] flex items-center justify-center transition-colors"
              >
                {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onFetchModels}
            disabled={fetchingModels}
            className="w-full h-9 rounded-md chess-btn-secondary disabled:opacity-60 text-xs font-bold flex items-center justify-center gap-2 whitespace-nowrap"
          >
            {fetchingModels ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Fetching models…
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                {modelsFetched ? 'Refresh Models' : 'Fetch Models'}
              </>
            )}
          </button>

          {/* Error / warning / connected feedback */}
          {fetchError && (
            <div
              role="alert"
              className="p-3 rounded-md bg-[#3c2322] border border-[#7c3734] text-[#ffd7d5] anim-pop-in"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-[#f27873] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs leading-relaxed font-medium">{fetchError.message}</p>
                  <button
                    type="button"
                    onClick={() => {
                      apiKeyRef.current?.focus();
                      apiKeyRef.current?.select();
                    }}
                    className="mt-1.5 text-[11px] font-semibold text-[#ffb3af] hover:text-white underline underline-offset-2"
                  >
                    Re-enter API key
                  </button>
                </div>
              </div>
            </div>
          )}

          {!fetchError && fetchWarning && (
            <div
              role="status"
              className="p-2.5 rounded-md bg-[#3a3322] border border-[#6e5d33] text-[#f2dfa8] text-xs leading-relaxed anim-row-enter"
            >
              {fetchWarning}
            </div>
          )}

          {!fetchError && modelsFetched && models.length > 0 && (
            <div role="status" className="flex items-center gap-1.5 text-xs text-[#a4cf77] anim-row-enter">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Loaded {models.length} models from endpoint</span>
            </div>
          )}
        </section>

        <hr className="border-[#383530]" />

        {/* Searchable Model Chooser & Reasoning Effort */}
        <section className="space-y-3.5">
          <div>
            <label htmlFor="model-select" className="block text-xs font-bold text-[#e5e3de] mb-1.5">
              Model
            </label>
            <ModelSelector
              models={models}
              value={model}
              onChange={onChangeModel}
              placeholder={modelsFetched ? 'Search fetched models…' : 'Fetch models or type model ID…'}
            />
          </div>

          <div>
            <span className="block text-xs font-bold text-[#e5e3de] mb-1.5" id="effort-label">
              Reasoning Effort
            </span>
            <div
              role="group"
              aria-labelledby="effort-label"
              className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 p-1 rounded-md bg-[#1e1c1a] border border-[#3a3732]"
            >
              {EFFORT_OPTIONS.map((opt) => {
                const active = effort === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    title={opt.description}
                    onClick={() => onChangeEffort(opt.id)}
                    className={`h-8 rounded text-xs font-semibold transition-all duration-100 whitespace-nowrap ${
                      active
                        ? 'bg-[#81b64c] text-[#151e0c] shadow-sm'
                        : 'text-[#b5b2ac] hover:bg-[#2f2d29] hover:text-[#f5f5f4]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] text-[#9c9891]">
              {EFFORT_OPTIONS.find((e) => e.id === effort)?.description}. Automatically skipped if the selected model does not accept it.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="max-output-tokens-input" className="text-xs font-bold text-[#e5e3de]">
                Max Output Tokens
              </label>
              <span className="text-[11px] text-[#9c9891] font-mono tabular-nums">
                {maxOutputTokens === null ? 'Auto' : maxOutputTokens.toLocaleString()}
              </span>
            </div>

            <div
              role="group"
              aria-label="Max output tokens presets"
              className="grid grid-cols-5 gap-1 p-1 rounded-md bg-[#1e1c1a] border border-[#3a3732]"
            >
              {MAX_OUTPUT_TOKENS_PRESETS.map((preset) => {
                const active = maxOutputTokens === preset.value;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    aria-pressed={active}
                    title={preset.description}
                    onClick={() => {
                      setTokensError(null);
                      setTokensDraft(preset.value === null ? '' : String(preset.value));
                      onChangeMaxOutputTokens(preset.value);
                    }}
                    className={`h-7 rounded text-[11px] font-semibold transition-all duration-100 whitespace-nowrap tabular-nums ${
                      active
                        ? 'bg-[#81b64c] text-[#151e0c] shadow-sm'
                        : 'text-[#b5b2ac] hover:bg-[#2f2d29] hover:text-[#f5f5f4]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-2 relative">
              <input
                id="max-output-tokens-input"
                type="number"
                inputMode="numeric"
                min={MAX_OUTPUT_TOKENS_MIN}
                max={MAX_OUTPUT_TOKENS_MAX}
                step={1}
                value={tokensDraft}
                onChange={(e) => {
                  const val = e.target.value;
                  setTokensDraft(val);
                  if (val.trim() === '') {
                    setTokensError(null);
                    onChangeMaxOutputTokens(null);
                    return;
                  }
                  const checked = validateMaxOutputTokens(val);
                  if (checked.ok) {
                    setTokensError(null);
                    onChangeMaxOutputTokens(checked.value);
                  } else {
                    setTokensError(checked.message);
                  }
                }}
                onBlur={() => {
                  if (tokensDraft.trim() === '') {
                    setTokensError(null);
                    onChangeMaxOutputTokens(null);
                    return;
                  }
                  const checked = validateMaxOutputTokens(tokensDraft);
                  if (!checked.ok) {
                    setTokensDraft(maxOutputTokens === null ? '' : String(maxOutputTokens));
                    setTokensError(null);
                  }
                }}
                placeholder="Custom (16–131,072) or blank for Auto"
                className={`w-full h-9 pl-3 pr-14 rounded-md bg-[#1e1c1a] border text-sm text-[#f5f5f4] placeholder:text-[#73706a] font-mono tabular-nums transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus:outline-none ${
                  tokensError
                    ? 'border-[#cf5752] focus:border-[#cf5752]'
                    : 'border-[#403d38] focus:border-[#81b64c]'
                }`}
              />
              {tokensDraft !== '' && (
                <button
                  type="button"
                  onClick={() => {
                    setTokensDraft('');
                    setTokensError(null);
                    onChangeMaxOutputTokens(null);
                  }}
                  className="absolute right-2 top-1.5 h-6 px-2 rounded text-[11px] font-semibold text-[#a6a29b] hover:text-white hover:bg-[#33302c] transition-colors"
                >
                  Auto
                </button>
              )}
            </div>

            {tokensError ? (
              <p role="alert" className="mt-1.5 text-[11px] text-[#f29b97]">
                {tokensError}
              </p>
            ) : (
              <p className="mt-1.5 text-[11px] text-[#9c9891]">
                Optional cap per move reply. Reasoning models count thinking tokens toward this limit.
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Footer primary action */}
      <div className="px-4 pb-4 pt-3 border-t border-[#383530]">
        <button
          type="button"
          onClick={onApplyAndPlay}
          disabled={!canPlay}
          className={`w-full h-11 rounded-md font-extrabold text-sm tracking-tight whitespace-nowrap ${
            canPlay
              ? 'chess-btn-primary'
              : 'bg-[#3b3d37] text-[#85887f] cursor-not-allowed'
          }`}
        >
          {canPlay ? 'Apply & Play' : 'Enter API Key & Model'}
        </button>
      </div>
    </div>
  );
}
