import { useEffect, useRef, useState } from 'react';
import { Check, ChevronsUpDown, Lock, Settings2 } from 'lucide-react';
import type { ApiProfile, VaultStatus } from '../game/types';

interface ProfileQuickSwitcherProps {
  profiles: ApiProfile[];
  activeProfileId: string | null;
  vaultStatus: VaultStatus;
  apiConnected: boolean;
  currentModel: string;
  onSelectProfile: (profile: ApiProfile) => void;
  onManageProfiles: () => void;
}

/**
 * Compact desktop rail switcher for encrypted saved LLM profiles.
 */
export function ProfileQuickSwitcher({
  profiles,
  activeProfileId,
  vaultStatus,
  apiConnected,
  currentModel,
  onSelectProfile,
  onManageProfiles,
}: ProfileQuickSwitcherProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const activeProfile = profiles.find((p) => p.id === activeProfileId) || null;
  const locked = vaultStatus !== 'unlocked';
  const primaryLabel = activeProfile
    ? activeProfile.name
    : apiConnected
      ? currentModel.trim()
      : 'No model set';
  const secondaryLabel = activeProfile
    ? locked
      ? 'Vault locked'
      : activeProfile.model || 'No model'
    : apiConnected
      ? 'Key in session'
      : 'Bring your own key';

  if (profiles.length === 0) {
    return (
      <div className="px-2 pt-2.5 border-t border-[#34312d] text-[11px] text-[#8f8b84] leading-snug">
        <div className="font-semibold text-[#c5c1ba] truncate">{primaryLabel}</div>
        <div className="mt-0.5 truncate">{secondaryLabel}</div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative pt-2.5 border-t border-[#34312d]">
      {open && (
        <div
          role="menu"
          aria-label="Quick switch profile"
          className="absolute bottom-full left-0 mb-2 w-[236px] rounded-lg bg-[#23211e] border border-[#45413b] shadow-[0_14px_34px_rgba(0,0,0,0.65)] overflow-hidden z-50 anim-dropdown-enter"
        >
          <div className="px-3 py-2 border-b border-[#34312d] flex items-center justify-between text-[11px] font-bold text-[#bdb9b2]">
            <span>Switch profile</span>
            {locked && (
              <span className="flex items-center gap-1 text-[#e7cf7d] font-medium">
                <Lock className="w-3 h-3" />
                Locked
              </span>
            )}
          </div>
          <div className="max-h-[220px] overflow-y-auto chess-scroll p-1 space-y-0.5">
            {profiles.map((p) => {
              const active = p.id === activeProfileId;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onSelectProfile(p);
                    setOpen(false);
                  }}
                  className={`w-full px-2.5 py-2 rounded-md text-left flex items-start gap-2 transition-colors ${
                    active ? 'bg-[#36402c] text-white' : 'text-[#d6d3cd] hover:bg-[#312e2a]'
                  }`}
                >
                  <Check
                    className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                      active ? 'text-[#9fd26b]' : 'opacity-0'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold truncate">{p.name}</div>
                    <div className="flex items-center gap-1 text-[10px] text-[#9e9a93] font-mono min-w-0">
                      <span className="truncate min-w-0">{p.model || 'No model'}</span>
                      <span className="shrink-0" aria-hidden="true">·</span>
                      <span className="shrink-0 text-[#b5b1a9]">{p.keyHint || '••••'}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onManageProfiles();
            }}
            className="w-full px-3 py-2 border-t border-[#34312d] text-[11px] font-semibold text-[#a4cf77] hover:bg-[#2f2d29] flex items-center gap-1.5 transition-colors"
          >
            <Settings2 className="w-3.5 h-3.5" />
            Manage profiles…
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="w-full px-2 py-1.5 rounded-md hover:bg-[#302e2b] text-left flex items-center justify-between gap-1.5 transition-colors"
      >
        <div className="min-w-0">
          <div className="text-[11px] font-bold text-[#dedbd5] truncate flex items-center gap-1">
            {locked && <Lock className="w-3 h-3 text-[#e7cf7d] shrink-0" />}
            <span className="truncate">{primaryLabel}</span>
          </div>
          <div className="text-[10px] text-[#8f8b84] truncate font-mono">{secondaryLabel}</div>
        </div>
        <ChevronsUpDown className="w-3.5 h-3.5 text-[#8f8b84] shrink-0" />
      </button>
    </div>
  );
}
