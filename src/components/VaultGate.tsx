import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Lock,
  LockOpen,
  ShieldCheck,
} from 'lucide-react';
import type { VaultStatus } from '../game/types';
import { evaluatePassphraseStrength } from '../utils/cryptoVault';

interface VaultGateProps {
  status: VaultStatus;
  isSignedIn: boolean;
  hasSavedProfiles: boolean;
  focusVaultSignal: number;
  onCreateVault: (passphrase: string) => Promise<{ ok: boolean; error?: string }>;
  onUnlockVault: (passphrase: string) => Promise<{ ok: boolean; error?: string }>;
  onLockVault: () => void;
  onOpenAccountModal: () => void;
}

export function VaultGate({
  status,
  isSignedIn,
  hasSavedProfiles,
  focusVaultSignal,
  onCreateVault,
  onUnlockVault,
  onLockVault,
  onOpenAccountModal,
}: VaultGateProps) {
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (focusVaultSignal > 0 && status !== 'unlocked') {
      inputRef.current?.focus();
    }
  }, [focusVaultSignal, status]);

  const strength = evaluatePassphraseStrength(passphrase);

  if (status === 'unlocked') {
    return (
      <div className="rounded-md bg-[#232b1e] border border-[#4c6932] px-3 py-2.5 flex items-center justify-between gap-2 anim-row-enter">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="w-4 h-4 text-[#9fd26b] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#e7f7d3] flex items-center gap-1.5">
              <span>Vault Unlocked</span>
              <span className="text-[10px] font-mono text-[#a7d47a] font-medium">AES-256-GCM</span>
            </div>
            <div className="text-[10px] text-[#a8b89b] flex items-center gap-1 truncate">
              {isSignedIn ? (
                <>
                  <Cloud className="w-3 h-3 shrink-0" />
                  <span>Encrypted sync active · auto-locks 15m idle</span>
                </>
              ) : (
                <>
                  <HardDrive className="w-3 h-3 shrink-0" />
                  <span>Encrypted locally · sign in to sync</span>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onLockVault}
          className="h-7 px-2.5 rounded bg-[#334029] hover:bg-[#415235] text-[#e7f7d3] text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors"
        >
          <Lock className="w-3 h-3" />
          Lock
        </button>
      </div>
    );
  }

  const isSetup = status === 'uninitialized';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (isSetup) {
      if (!strength.valid) {
        setErrorMsg('Use at least 8 characters for your vault passphrase.');
        return;
      }
      if (passphrase !== confirmPassphrase) {
        setErrorMsg('Passphrases do not match.');
        return;
      }
      setSubmitting(true);
      const res = await onCreateVault(passphrase);
      setSubmitting(false);
      if (!res.ok) {
        setErrorMsg(res.error || 'Could not initialize encrypted vault.');
        return;
      }
    } else {
      if (!passphrase) {
        setErrorMsg('Enter your vault passphrase to unlock saved keys.');
        return;
      }
      setSubmitting(true);
      const res = await onUnlockVault(passphrase);
      setSubmitting(false);
      if (!res.ok) {
        setErrorMsg(res.error || 'Incorrect passphrase. Please try again.');
        inputRef.current?.select();
        return;
      }
    }
    setPassphrase('');
    setConfirmPassphrase('');
  };

  const strengthColor =
    strength.score >= 4
      ? 'bg-[#81b64c]'
      : strength.score === 3
        ? 'bg-[#a8cc58]'
        : strength.score === 2
          ? 'bg-[#d9a441]'
          : strength.score === 1
            ? 'bg-[#cf5752]'
            : 'bg-[#3d3a35]';

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="rounded-md bg-[#1f1d1a] border border-[#45413b] p-3 space-y-2.5 anim-panel-enter"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <div className="w-7 h-7 rounded bg-[#35322d] text-[#d6d3cd] flex items-center justify-center shrink-0 mt-0.5">
            {isSetup ? <KeyRound className="w-3.5 h-3.5 text-[#a4cf77]" /> : <Lock className="w-3.5 h-3.5 text-[#e7cf7d]" />}
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-[#f5f5f4]">
              {isSetup ? 'Set up Encrypted Key Vault' : 'Encrypted Vault Locked'}
            </h3>
            <p className="text-[11px] text-[#9c9891] leading-snug mt-0.5">
              {isSetup
                ? 'Encrypt saved API keys with AES-256-GCM before storing them.'
                : hasSavedProfiles
                  ? 'Enter your passphrase to unlock and use your saved API presets.'
                  : 'Enter your passphrase to unlock your key vault.'}
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <div className="relative">
          <label htmlFor="vault-passphrase-input" className="sr-only">
            Vault passphrase
          </label>
          <input
            ref={inputRef}
            id="vault-passphrase-input"
            type={showPass ? 'text' : 'password'}
            value={passphrase}
            onChange={(e) => {
              setPassphrase(e.target.value);
              setErrorMsg(null);
            }}
            placeholder={isSetup ? 'Create passphrase (min 8 chars)' : 'Enter vault passphrase'}
            autoComplete={isSetup ? 'new-password' : 'current-password'}
            className="w-full h-8 pl-2.5 pr-9 rounded bg-[#2a2824] border border-[#47433d] text-xs text-[#f5f5f4] placeholder:text-[#7a7670] focus:border-[#81b64c]"
          />
          <button
            type="button"
            onClick={() => setShowPass((s) => !s)}
            aria-label={showPass ? 'Hide passphrase' : 'Show passphrase'}
            className="absolute right-1 top-1 w-6 h-6 rounded text-[#9c9891] hover:text-white flex items-center justify-center"
          >
            {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        </div>

        {isSetup && (
          <>
            <div className="flex items-center gap-2">
              <div className="flex-1 flex gap-1 h-1">
                {[1, 2, 3, 4].map((seg) => (
                  <span
                    key={seg}
                    className={`flex-1 rounded-full transition-colors ${
                      strength.score >= seg ? strengthColor : 'bg-[#383530]'
                    }`}
                  />
                ))}
              </div>
              <span className="text-[10px] font-medium text-[#b5b2ac] whitespace-nowrap">
                {strength.label}
              </span>
            </div>

            <label htmlFor="vault-confirm-input" className="sr-only">
              Confirm vault passphrase
            </label>
            <input
              id="vault-confirm-input"
              type={showPass ? 'text' : 'password'}
              value={confirmPassphrase}
              onChange={(e) => {
                setConfirmPassphrase(e.target.value);
                setErrorMsg(null);
              }}
              placeholder="Confirm passphrase"
              autoComplete="new-password"
              className="w-full h-8 px-2.5 rounded bg-[#2a2824] border border-[#47433d] text-xs text-[#f5f5f4] placeholder:text-[#7a7670] focus:border-[#81b64c]"
            />

            <p className="text-[10px] text-[#9e9a93] leading-snug">
              Your passphrase never leaves this device. If forgotten, saved encrypted keys cannot be recovered.
            </p>
          </>
        )}
      </div>

      {errorMsg && (
        <div role="alert" className="flex items-start gap-1.5 text-[11px] text-[#f28a86]">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 pt-0.5">
        {!isSignedIn ? (
          <button
            type="button"
            onClick={onOpenAccountModal}
            className="text-[11px] font-semibold text-[#a4cf77] hover:text-white underline underline-offset-2 whitespace-nowrap"
          >
            Sign in for cloud sync
          </button>
        ) : (
          <span className="text-[10px] text-[#9c9891] flex items-center gap-1 truncate">
            <CheckCircle2 className="w-3 h-3 text-[#81b64c] shrink-0" />
            Synced to account
          </span>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="h-8 px-3 rounded bg-[#81b64c] hover:bg-[#93c75c] disabled:opacity-60 text-[#141f0a] text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <LockOpen className="w-3.5 h-3.5" />
          {submitting ? (isSetup ? 'Encrypting…' : 'Unlocking…') : isSetup ? 'Create Vault' : 'Unlock'}
        </button>
      </div>
    </form>
  );
}
