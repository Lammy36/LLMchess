import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Loader2,
  LogIn,
  LogOut,
  Shield,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { VaultStatus } from '../game/types';
import {
  AVATAR_PRESETS,
  type AvatarKind,
  compressAvatarFile,
  validatePhotoUrl,
} from '../utils/avatarStore';
import { AvatarView } from './AvatarView';

interface ProfileSettingsModalProps {
  open: boolean;
  user: User | null;
  authLoading: boolean;
  displayName: string;
  avatarKind: AvatarKind;
  avatarPreset: string;
  googlePhotoUrl: string;
  customAvatarDataUrl: string | null;
  vaultStatus: VaultStatus;
  onClose: () => void;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveProfile: (updates: {
    displayName: string;
    avatarKind: AvatarKind;
    avatarPreset: string;
  }) => Promise<void>;
  onUploadCustomAvatar: (dataUrl: string) => Promise<void>;
  onRemoveCustomAvatar: () => Promise<void>;
  onOpenVaultTab: () => void;
}

export function ProfileSettingsModal({
  open,
  user,
  authLoading,
  displayName,
  avatarKind,
  avatarPreset,
  googlePhotoUrl,
  customAvatarDataUrl,
  vaultStatus,
  onClose,
  onSignInGoogle,
  onSignOut,
  onSaveProfile,
  onUploadCustomAvatar,
  onRemoveCustomAvatar,
  onOpenVaultTab,
}: ProfileSettingsModalProps) {
  const [draftName, setDraftName] = useState(displayName);
  const [draftKind, setDraftKind] = useState<AvatarKind>(avatarKind);
  const [draftPreset, setDraftPreset] = useState(avatarPreset);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraftName(displayName);
    setDraftKind(avatarKind);
    setDraftPreset(avatarPreset);
    setErrorMsg(null);
  }, [open, displayName, avatarKind, avatarPreset]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const hasValidGooglePhoto = Boolean(validatePhotoUrl(googlePhotoUrl));

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setUploading(true);
    try {
      const dataUrl = await compressAvatarFile(file);
      await onUploadCustomAvatar(dataUrl);
      setDraftKind('custom');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not process that photo.');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    const cleaned = draftName.trim();
    if (!cleaned) {
      setErrorMsg('Enter a display name.');
      return;
    }
    setErrorMsg(null);
    setSaving(true);
    try {
      await onSaveProfile({
        displayName: cleaned.slice(0, 60),
        avatarKind: draftKind,
        avatarPreset: draftPreset,
      });
      onClose();
    } catch {
      setErrorMsg('Could not save profile changes. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setAuthBusy(true);
    try {
      await onSignInGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user')) {
        setErrorMsg(null);
      } else if (msg.includes('popup-blocked')) {
        setErrorMsg('Pop-up was blocked by your browser. Allow pop-ups for this site and try again.');
      } else {
        setErrorMsg('Could not sign in with Google. Please try again.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4 anim-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[440px] rounded-xl bg-[#262421] border border-[#3e3b36] shadow-[0_24px_60px_rgba(0,0,0,0.65)] overflow-hidden anim-modal-enter">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#36332e] flex items-center justify-between">
          <h2 id="profile-modal-title" className="text-base font-extrabold text-white tracking-tight">
            Account &amp; Profile Picture
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile dialog"
            className="w-7 h-7 rounded-md text-[#9c9891] hover:text-white hover:bg-[#383530] flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[calc(100vh-140px)] overflow-y-auto chess-scroll">
          {/* Google Sign-In / Account row */}
          <section className="rounded-lg bg-[#1e1c1a] border border-[#383530] p-3.5 flex items-center justify-between gap-3">
            {user ? (
              <>
                <div className="flex items-center gap-3 min-w-0">
                  <AvatarView
                    kind={draftKind}
                    presetId={draftPreset}
                    googlePhotoUrl={googlePhotoUrl}
                    customDataUrl={customAvatarDataUrl}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#f5f5f4] truncate">
                      {user.displayName || draftName}
                    </div>
                    <div className="text-[11px] text-[#9c9891] truncate">{user.email}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="h-8 px-2.5 rounded-md bg-[#34312d] hover:bg-[#473130] text-[#d6d3cd] hover:text-[#ffb4b0] text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </>
            ) : (
              <div className="w-full flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#f5f5f4]">Sign in to sync your vault</div>
                  <div className="text-[11px] text-[#9c9891] leading-snug">
                    Keep encrypted API presets &amp; your profile across devices.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={authLoading || authBusy}
                  onClick={() => void handleGoogleSignIn()}
                  className="h-9 px-3.5 rounded-md chess-btn-primary disabled:opacity-60 text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                >
                  {authBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogIn className="w-3.5 h-3.5" />}
                  Sign in with Google
                </button>
              </div>
            )}
          </section>

          {/* Preview & Display Name */}
          <section className="flex items-center gap-4">
            <AvatarView
              kind={draftKind}
              presetId={draftPreset}
              googlePhotoUrl={googlePhotoUrl}
              customDataUrl={customAvatarDataUrl}
              size="lg"
              className="ring-2 ring-[#81b64c]/60"
            />
            <div className="flex-1 min-w-0">
              <label htmlFor="display-name-input" className="block text-xs font-bold text-[#e5e3de] mb-1.5">
                Display Name
              </label>
              <input
                id="display-name-input"
                type="text"
                maxLength={60}
                value={draftName}
                onChange={(e) => {
                  setDraftName(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="Your player name"
                className="w-full h-9 px-3 rounded-md bg-[#1e1c1a] border border-[#44403a] text-sm text-[#f5f5f4] placeholder:text-[#7a7670] focus:border-[#81b64c]"
              />
            </div>
          </section>

          {/* Profile Picture Picker */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#e5e3de]">Profile Picture</span>
              <div className="flex items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => void handleFileChange(e)}
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="h-7 px-2.5 rounded bg-[#34312d] hover:bg-[#43403a] text-[#e5e3de] text-[11px] font-semibold flex items-center gap-1 transition-colors"
                >
                  {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                  Upload photo
                </button>
                {customAvatarDataUrl && (
                  <button
                    type="button"
                    onClick={async () => {
                      await onRemoveCustomAvatar();
                      if (draftKind === 'custom') {
                        setDraftKind(hasValidGooglePhoto ? 'google' : 'preset');
                      }
                    }}
                    aria-label="Remove uploaded photo"
                    className="h-7 w-7 rounded bg-[#34312d] hover:bg-[#4a2b29] text-[#a6a29b] hover:text-[#ff9c98] flex items-center justify-center transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Source toggles if Google or custom photo exist */}
            {(hasValidGooglePhoto || customAvatarDataUrl) && (
              <div className="flex flex-wrap gap-2">
                {hasValidGooglePhoto && (
                  <button
                    type="button"
                    onClick={() => setDraftKind('google')}
                    className={`flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-md border text-xs font-semibold transition-all ${
                      draftKind === 'google'
                        ? 'bg-[#31382a] border-[#81b64c] text-white'
                        : 'bg-[#1e1c1a] border-[#383530] text-[#b5b2ac] hover:border-[#555049]'
                    }`}
                  >
                    <AvatarView kind="google" presetId={draftPreset} googlePhotoUrl={googlePhotoUrl} size="xs" />
                    Google photo
                  </button>
                )}
                {customAvatarDataUrl && (
                  <button
                    type="button"
                    onClick={() => setDraftKind('custom')}
                    className={`flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-md border text-xs font-semibold transition-all ${
                      draftKind === 'custom'
                        ? 'bg-[#31382a] border-[#81b64c] text-white'
                        : 'bg-[#1e1c1a] border-[#383530] text-[#b5b2ac] hover:border-[#555049]'
                    }`}
                  >
                    <AvatarView kind="custom" presetId={draftPreset} customDataUrl={customAvatarDataUrl} size="xs" />
                    Uploaded photo
                  </button>
                )}
              </div>
            )}

            {/* 8 curated chess emblem presets */}
            <div className="grid grid-cols-4 gap-2">
              {AVATAR_PRESETS.map((preset) => {
                const selected = draftKind === 'preset' && draftPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-label={preset.label}
                    aria-pressed={selected}
                    onClick={() => {
                      setDraftKind('preset');
                      setDraftPreset(preset.id);
                    }}
                    className={`relative p-1.5 rounded-lg border flex flex-col items-center gap-1 transition-all ${
                      selected
                        ? 'bg-[#31382a] border-[#81b64c] ring-1 ring-[#81b64c]/60'
                        : 'bg-[#1e1c1a] border-[#34312d] hover:border-[#57524b]'
                    }`}
                  >
                    <AvatarView kind="preset" presetId={preset.id} size="md" />
                    <span className="text-[10px] font-medium text-[#b8b4ad] truncate max-w-full">
                      {preset.label.split(' ')[1]}
                    </span>
                    {selected && (
                      <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#81b64c] text-[#141f0a] flex items-center justify-center">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] text-[#8f8b84]">
              Uploaded photos are cropped locally to 160px and kept only in this browser.
            </p>
          </section>

          {/* Vault security summary */}
          <section className="rounded-md bg-[#1e1c1a] border border-[#34312d] px-3 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Shield className="w-4 h-4 text-[#81b64c] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#e5e3de]">Key Vault Protection</div>
                <div className="text-[11px] text-[#9c9891] truncate">
                  {vaultStatus === 'unlocked'
                    ? 'Unlocked · AES-256-GCM active'
                    : vaultStatus === 'locked'
                      ? 'Locked · keys encrypted at rest'
                      : 'Not set up yet'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenVaultTab();
              }}
              className="text-[11px] font-bold text-[#a4cf77] hover:text-white whitespace-nowrap shrink-0"
            >
              Manage
            </button>
          </section>

          {errorMsg && (
            <div role="alert" className="flex items-start gap-2 rounded-md bg-[#3c2322] border border-[#7c3734] px-3 py-2 text-xs text-[#ffd7d5]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#f27873]" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#36332e] flex items-center justify-end gap-2 bg-[#22201d]">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 rounded-md text-xs font-semibold text-[#b8b4ad] hover:text-white hover:bg-[#34312d] transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="h-9 px-4 rounded-md chess-btn-primary disabled:opacity-60 text-xs font-bold"
          >
            {saving ? 'Saving…' : 'Save Profile'}
          </button>
        </div>
      </div>
    </div>
  );
}
