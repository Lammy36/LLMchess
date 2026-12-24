import { useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Database,
  Lock,
  Pencil,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { ApiProfile, ReasoningEffort, VaultStatus } from '../game/types';
import type { ProfileStorageMode } from '../utils/profileDb';
import {
  deriveProfileName,
  extractHostLabel,
  isProfileDirty,
} from '../utils/profileLogic';

interface ProfilePresetsProps {
  profiles: ApiProfile[];
  activeProfileId: string | null;
  storageMode: ProfileStorageMode;
  vaultStatus: VaultStatus;
  baseUrl: string;
  apiKey: string;
  model: string;
  effort: ReasoningEffort;
  onSelectProfile: (profile: ApiProfile) => void;
  onRequestUnlockVault: () => void;
  onSaveNewProfile: (name: string) => Promise<{ ok: boolean; error?: string }>;
  onUpdateActiveProfile: (name?: string) => Promise<{ ok: boolean; error?: string }>;
  onRenameProfile: (id: string, name: string) => Promise<{ ok: boolean; error?: string }>;
  onDeleteProfile: (id: string) => Promise<void>;
  onClearAllProfiles: () => Promise<void>;
}

export function ProfilePresets({
  profiles,
  activeProfileId,
  storageMode,
  vaultStatus,
  baseUrl,
  apiKey,
  model,
  effort,
  onSelectProfile,
  onRequestUnlockVault,
  onSaveNewProfile,
  onUpdateActiveProfile,
  onRenameProfile,
  onDeleteProfile,
  onClearAllProfiles,
}: ProfilePresetsProps) {
  const [mode, setMode] = useState<'idle' | 'new' | 'rename'>('idle');
  const [draftName, setDraftName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const vaultUnlocked = vaultStatus === 'unlocked';
  const activeProfile = profiles.find((p) => p.id === activeProfileId) || null;
  const dirty = vaultUnlocked && isProfileDirty(activeProfile, { baseUrl, apiKey, model, effort });
  const canSave = Boolean(apiKey.trim() && baseUrl.trim());

  const showTempFeedback = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((cur) => (cur === msg ? null : cur));
    }, 2200);
  };

  const openSaveNew = () => {
    if (!vaultUnlocked) {
      onRequestUnlockVault();
      setErrorMsg(
        vaultStatus === 'uninitialized'
          ? 'Create your encrypted vault above first to save keys.'
          : 'Unlock your vault above to save encrypted presets.'
      );
      return;
    }
    setErrorMsg(null);
    setRenamingId(null);
    setDraftName(deriveProfileName(baseUrl, model));
    setMode('new');
  };

  const openRename = (profile: ApiProfile) => {
    setErrorMsg(null);
    setRenamingId(profile.id);
    setDraftName(profile.name);
    setMode('rename');
  };

  const closeForm = () => {
    setMode('idle');
    setRenamingId(null);
    setErrorMsg(null);
  };

  const handleSubmitNew = async () => {
    setErrorMsg(null);
    const result = await onSaveNewProfile(draftName);
    if (!result.ok) {
      setErrorMsg(result.error || 'Could not save encrypted profile.');
      return;
    }
    setMode('idle');
    showTempFeedback(storageMode === 'cloud' ? 'Encrypted & synced to account' : 'Encrypted & saved locally');
  };

  const handleSubmitRename = async () => {
    if (!renamingId) return;
    setErrorMsg(null);
    const result = await onRenameProfile(renamingId, draftName);
    if (!result.ok) {
      setErrorMsg(result.error || 'Could not rename profile.');
      return;
    }
    setMode('idle');
    setRenamingId(null);
    showTempFeedback('Profile renamed');
  };

  const handleUpdateActive = async () => {
    setErrorMsg(null);
    const result = await onUpdateActiveProfile();
    if (!result.ok) {
      setErrorMsg(result.error || 'Could not update profile.');
      return;
    }
    showTempFeedback(`Updated "${activeProfile?.name || 'profile'}"`);
  };

  const storageLabel =
    storageMode === 'cloud'
      ? 'AES-256 encrypted · synced to your account'
      : storageMode === 'indexeddb'
        ? 'AES-256 encrypted · stored in browser vault'
        : 'Encrypted session fallback';

  return (
    <section aria-label="Saved LLM profiles" className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Database className="w-3.5 h-3.5 text-[#81b64c] shrink-0" />
          <h3 className="text-xs font-bold text-[#e5e3de] truncate">Saved Profiles</h3>
          {profiles.length > 0 && (
            <span className="text-[11px] font-mono tabular-nums text-[#8f8b84] shrink-0">
              {profiles.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {dirty && activeProfile && mode === 'idle' && (
            <button
              type="button"
              onClick={() => void handleUpdateActive()}
              className="h-7 px-2 rounded bg-[#81b64c]/20 hover:bg-[#81b64c]/30 text-[#b4e085] text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap"
            >
              <Save className="w-3 h-3" />
              Update
            </button>
          )}

          {mode === 'idle' && (
            <button
              type="button"
              onClick={openSaveNew}
              disabled={!canSave && vaultUnlocked}
              title={
                !vaultUnlocked
                  ? 'Unlock or create your vault to save encrypted presets'
                  : canSave
                    ? 'Encrypt and save current settings as a preset'
                    : 'Enter a Base URL and API key first'
              }
              className="h-7 px-2 rounded bg-[#34312d] hover:bg-[#43403a] disabled:opacity-40 text-[#e5e3de] text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-[#9fd26b]" />
              Save preset
            </button>
          )}
        </div>
      </div>

      {/* Inline save / rename form */}
      {mode !== 'idle' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (mode === 'new') void handleSubmitNew();
            else void handleSubmitRename();
          }}
          className="p-2.5 rounded-md bg-[#1f1d1a] border border-[#45413b] space-y-2 anim-dropdown-enter"
        >
          <label htmlFor="profile-name-input" className="block text-[11px] font-semibold text-[#cfcbc4]">
            {mode === 'new' ? 'Preset name' : 'Rename preset'}
          </label>
          <input
            id="profile-name-input"
            type="text"
            value={draftName}
            maxLength={48}
            autoFocus
            onChange={(e) => {
              setDraftName(e.target.value);
              setErrorMsg(null);
            }}
            placeholder="e.g. OpenRouter R1"
            className="w-full h-8 px-2.5 rounded bg-[#2a2824] border border-[#47433d] text-xs text-[#f5f5f4] placeholder:text-[#7a7670] focus:border-[#81b64c]"
          />
          {errorMsg && (
            <p role="alert" className="text-[11px] text-[#f28a86]">
              {errorMsg}
            </p>
          )}
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={closeForm}
              className="h-7 px-2.5 rounded text-[11px] font-semibold text-[#b5b2ac] hover:text-white hover:bg-[#34312d] transition-colors flex items-center gap-1"
            >
              <X className="w-3 h-3" />
              Cancel
            </button>
            <button
              type="submit"
              className="h-7 px-3 rounded bg-[#81b64c] hover:bg-[#93c75c] text-[#141f0a] text-[11px] font-bold transition-colors"
            >
              {mode === 'new' ? 'Encrypt & Save' : 'Rename'}
            </button>
          </div>
        </form>
      )}

      {mode === 'idle' && errorMsg && (
        <p role="alert" className="text-[11px] text-[#f28a86] anim-row-enter">
          {errorMsg}
        </p>
      )}

      {/* Feedback message */}
      {feedback && (
        <div role="status" className="flex items-center gap-1.5 text-[11px] text-[#a4cf77] anim-row-enter">
          <Check className="w-3 h-3 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Profile preset list */}
      {profiles.length === 0 ? (
        <p className="text-[11px] text-[#8f8b84] leading-relaxed bg-[#211f1c] rounded-md px-3 py-2.5 border border-[#34312d]">
          Save API keys, endpoints, and models as AES-256 encrypted presets to switch opponents in one click.
        </p>
      ) : (
        <div className="space-y-1.5 max-h-[168px] overflow-y-auto chess-scroll pr-0.5">
          {profiles.map((profile) => {
            const isActive = profile.id === activeProfileId;
            const host = extractHostLabel(profile.baseUrl);
            const maskedKey = profile.keyHint || '••••';
            return (
              <div
                key={profile.id}
                className={`group flex items-center gap-1.5 rounded-md px-2 py-2 border transition-all anim-row-enter ${
                  isActive && vaultUnlocked
                    ? 'bg-[#31382a] border-[#5f8539]'
                    : 'bg-[#211f1c] border-[#34312d] hover:bg-[#2c2925] hover:border-[#47433c]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (!vaultUnlocked) {
                      onRequestUnlockVault();
                      return;
                    }
                    onSelectProfile(profile);
                    showTempFeedback(`Switched to "${profile.name}"`);
                  }}
                  aria-pressed={isActive}
                  aria-label={`Switch to profile ${profile.name}`}
                  className="flex-1 min-w-0 text-left flex items-start gap-2"
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      !vaultUnlocked
                        ? 'bg-[#3c3627] text-[#e7cf7d]'
                        : isActive
                          ? 'bg-[#81b64c] text-[#141e0a]'
                          : 'bg-[#35322d] text-transparent group-hover:bg-[#423f39]'
                    }`}
                  >
                    {!vaultUnlocked ? (
                      <Lock className="w-2.5 h-2.5" />
                    ) : (
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold text-[#f5f5f4] truncate">
                        {profile.name}
                      </span>
                      {!vaultUnlocked && (
                        <span className="text-[10px] font-medium text-[#e7cf7d] shrink-0">
                          Locked
                        </span>
                      )}
                      {isActive && dirty && (
                        <span className="text-[10px] font-medium text-[#e7cf7d] shrink-0">
                          Modified
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[11px] text-[#9c9891] font-mono min-w-0">
                      <span className="truncate min-w-0">
                        {host}
                        {profile.model ? ` · ${profile.model}` : ''}
                      </span>
                      <span className="shrink-0 text-[#85817a]" aria-hidden="true">·</span>
                      <span className="shrink-0 text-[#b0aca5]">{maskedKey}</span>
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openRename(profile)}
                    title="Rename preset"
                    aria-label={`Rename profile ${profile.name}`}
                    className="w-6 h-6 rounded text-[#8f8b84] hover:text-white hover:bg-[#3f3c36] flex items-center justify-center transition-colors"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteProfile(profile.id)}
                    title="Delete preset"
                    aria-label={`Delete profile ${profile.name}`}
                    className="w-6 h-6 rounded text-[#8f8b84] hover:text-[#ff9c98] hover:bg-[#4a2b29] flex items-center justify-center transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Privacy & storage footer */}
      <div className="flex items-center justify-between gap-2 text-[11px] text-[#8f8b84]">
        <span className="truncate">{storageLabel}</span>

        {profiles.length > 0 && (
          confirmClearAll ? (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  await onClearAllProfiles();
                  setConfirmClearAll(false);
                  showTempFeedback('All encrypted profiles cleared');
                }}
                className="font-bold text-[#ff9c98] hover:text-white"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="text-[#a6a29b] hover:text-white"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="text-[#9e9a93] hover:text-[#ff9c98] transition-colors whitespace-nowrap shrink-0"
            >
              Clear all
            </button>
          )
        )}
      </div>
    </section>
  );
}
