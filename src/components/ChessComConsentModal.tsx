import { useEffect, useState } from 'react';
import { AlertTriangle, Check, ShieldAlert, X } from 'lucide-react';

interface ChessComConsentModalProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ChessComConsentModal({ open, onCancel, onConfirm }: ChessComConsentModalProps) {
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (open) {
      setChecked(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-[2px] anim-backdrop-fade"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="chesscom-consent-title"
        className="w-full max-w-[460px] rounded-xl bg-[#262421] border border-[#423e38] shadow-[0_24px_64px_rgba(0,0,0,0.75)] overflow-hidden anim-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#383530] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#f0b829]/15 border border-[#f0b829]/30 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5 text-[#f0b829]" />
            </div>
            <div className="min-w-0">
              <h2
                id="chesscom-consent-title"
                className="text-base font-extrabold text-white tracking-tight"
              >
                Enable Chess.com-Style Full UI?
              </h2>
              <p className="text-xs text-[#9c9891]">Copyright & User Responsibility Consent</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close consent dialog"
            className="w-8 h-8 rounded-md text-[#9c9891] hover:text-white hover:bg-[#34312d] flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4 text-xs text-[#d6d3cd] leading-relaxed">
          <p>
            Turning on this board option switches the interface across{' '}
            <strong className="text-white">
              Chess.com-style left menus, Game Review badges, Montserrat / Nunito Sans fonts, and
              official open-source Lichess SVG piece sets
            </strong>{' '}
            (Maestro, Cburnett, Chessnut, Merida, Staunty) paired with FontAwesome analysis icons.
            Full credit goes to <strong className="text-white">Chess.com</strong> for the UI layout
            and review design, and <strong className="text-white">Lichess</strong> &amp; FontAwesome
            for the source vector piece and icon assets.
          </p>

          <div className="p-3.5 rounded-lg bg-[#1d1b18] border border-[#4a3b22] space-y-2">
            <div className="flex items-center gap-2 text-[#f0b829] font-bold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Copyright & Legal Responsibility Notice</span>
            </div>
            <p className="text-[#c9c5bd]">
              By enabling this visual mode, you acknowledge and agree that{' '}
              <strong className="text-white">
                you take full and sole responsibility for any copyright, trademark, trade-dress, or
                intellectual property laws
              </strong>{' '}
              that may apply to your use, display, recording, or sharing of this interface. LLMChess is
              an independent project and is not affiliated with or endorsed by Chess.com.
            </p>
          </div>

          <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#201e1b] border border-[#383530] hover:border-[#4b4740] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="sr-only"
            />
            <span
              aria-hidden="true"
              className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border transition-colors shrink-0 ${
                checked
                  ? 'bg-[#81b64c] border-[#81b64c] text-[#141f0a]'
                  : 'bg-[#171614] border-[#57534b] text-transparent'
              }`}
            >
              <Check className="w-3 h-3 stroke-[3]" />
            </span>
            <span className="text-xs font-semibold text-[#e6e3dc]">
              I understand and accept full responsibility for complying with all applicable copyright
              and trademark laws.
            </span>
          </label>
        </div>

        <div className="px-5 py-3.5 bg-[#1e1c19] border-t border-[#383530] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="h-9 px-4 rounded-md chess-btn-secondary text-xs font-bold whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!checked}
            onClick={onConfirm}
            className="h-9 px-4 rounded-md chess-btn-primary text-xs font-extrabold whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
          >
            I Agree & Enable
          </button>
        </div>
      </div>
    </div>
  );
}
