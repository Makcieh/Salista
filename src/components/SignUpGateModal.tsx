import { useNavigate } from 'react-router-dom';
import { Lock, Sparkles, X } from 'lucide-react';
import { useSalista } from '../store/SalistaContext';

export function SignUpGateModal() {
  const navigate = useNavigate();
  const { guestGateFeature, closeGuestGate } = useSalista();

  if (!guestGateFeature) return null;

  const goTo = (path: string) => {
    closeGuestGate();
    navigate(path);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign up required"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="animate-sheet-up relative w-full max-w-[372px] rounded-3xl bg-[#171C22] border border-[#334155] p-6 text-center shadow-2xl">
        <button
          type="button"
          onClick={closeGuestGate}
          aria-label="Close"
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-[#252A31] text-[#94A3B8] hover:text-white transition"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#3B2E1F] border border-[#F59E0B]/40 text-[#FFC174]">
          <Lock className="h-5 w-5" />
        </div>

        <h2 className="mt-4 font-display text-[22px] leading-tight text-[#F1F5F9]">
          Sign up to continue
        </h2>

        <p className="mt-2 text-[13px] leading-[20px] text-[#CBD5E1]">
          You’re browsing as a guest. Create a free Salista account to{' '}
          <span className="font-semibold text-[#FFC174]">{guestGateFeature}</span>{' '}
          and sync across web &amp; mobile.
        </p>

        <div className="mt-4 rounded-2xl bg-[#0F141A]/80 border border-[#334155]/60 p-3 text-left text-[11px] text-[#94A3B8] space-y-1.5">
          <p className="flex items-center gap-1.5 text-[#CBD5E1] font-medium">
            <Sparkles className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" />
            Free account unlocks:
          </p>
          <p>• Rate movies &amp; save watch-time photo memories</p>
          <p>• Track series, check off Canon/Filler episodes &amp; Watchlist</p>
          <p>• Customize your Watcher Profile &amp; AI episode analysis</p>
        </div>

        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            onClick={() => goTo('/signup')}
            className="w-full rounded-full bg-[#F59E0B] py-3 text-sm font-semibold text-[#2A1700] shadow-[0_8px_22px_rgba(245,158,11,0.28)] hover:bg-[#FFC174] transition active:scale-[0.98]"
          >
            Create Free Account
          </button>

          <button
            type="button"
            onClick={() => goTo('/signin')}
            className="w-full rounded-full bg-[#1B2026] border border-[#334155] py-3 text-sm font-semibold text-[#F1F5F9] hover:bg-[#252A31] transition active:scale-[0.98]"
          >
            Sign In
          </button>

          <button
            type="button"
            onClick={closeGuestGate}
            className="w-full py-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#CBD5E1] transition"
          >
            Continue browsing as Guest
          </button>
        </div>
      </div>
    </div>
  );
}
