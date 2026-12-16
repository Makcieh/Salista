import { Zap, Coffee, Shuffle, RotateCcw } from 'lucide-react';
import type { EpisodeClassification } from '../types/media';

interface EpisodeBadgeProps {
  type: EpisodeClassification;
  compact?: boolean;
}

const BADGE_CONFIG: Record<
  EpisodeClassification,
  {
    label: string;
    bg: string;
    text: string;
    border: string;
    icon: typeof Zap;
  }
> = {
  canon: {
    label: 'Plot',
    bg: 'bg-[#064E3B]',
    text: 'text-[#A7F3D0]',
    border: 'border-[#10B981]/35',
    icon: Zap,
  },
  filler: {
    label: 'Filler',
    bg: 'bg-[#1E293B]',
    text: 'text-[#CBD5E1]',
    border: 'border-[#94A3B8]/30',
    icon: Coffee,
  },
  mixed: {
    label: 'Mixed',
    bg: 'bg-[#0C4A6E]',
    text: 'text-[#BAE6FD]',
    border: 'border-[#38BDF8]/35',
    icon: Shuffle,
  },
  recap: {
    label: 'Recap',
    bg: 'bg-[#831843]',
    text: 'text-[#FBCFE8]',
    border: 'border-[#F472B6]/35',
    icon: RotateCcw,
  },
};

export function EpisodeBadge({ type, compact = false }: EpisodeBadgeProps) {
  const cfg = BADGE_CONFIG[type];
  const Icon = cfg.icon;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-semibold ${cfg.bg} ${cfg.text} ${cfg.border} ${
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]'
      }`}
    >
      <Icon className={compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} />
      {cfg.label}
    </span>
  );
}
