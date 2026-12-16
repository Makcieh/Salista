import { Clapperboard } from 'lucide-react';

interface BrandPillProps {
  size?: 'sm' | 'md';
}

export function BrandPill({ size = 'md' }: BrandPillProps) {
  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-full bg-[#1B2026]/95 border border-[#334155]/75 backdrop-blur-md ${
        size === 'sm' ? 'px-3 py-1' : 'px-3.5 py-1.5'
      }`}
    >
      <Clapperboard className="h-3.5 w-3.5 text-[#F59E0B] stroke-[2.2]" />
      <span
        className={`font-semibold tracking-tight text-[#F1F5F9] ${
          size === 'sm' ? 'text-xs' : 'text-[13px]'
        }`}
      >
        Salista
      </span>
    </div>
  );
}
