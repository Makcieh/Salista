import { Link } from 'react-router-dom';
import { Lock, ArrowRight } from 'lucide-react';

interface GuestBannerProps {
  message?: string;
}

export function GuestBanner({
  message = 'Guest preview — sign up free to save movies, watch photos & episode progress.',
}: GuestBannerProps) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#3B2E1F]/70 border border-[#F59E0B]/40 px-3.5 py-2.5">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F59E0B]/20 text-[#FFC174]">
          <Lock className="h-3.5 w-3.5" />
        </span>
        <p className="text-[11px] leading-[15px] text-[#F6E2D3]">{message}</p>
      </div>
      <Link
        to="/signup"
        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F59E0B] px-3 py-1.5 text-[11px] font-semibold text-[#2A1700] hover:bg-[#FFC174] transition"
      >
        Sign Up
        <ArrowRight className="h-3 w-3" />
      </Link>
    </div>
  );
}
