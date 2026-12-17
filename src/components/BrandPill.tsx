interface BrandPillProps {
  size?: 'sm' | 'md';
}

export function BrandPill({ size = 'md' }: BrandPillProps) {
  return (
    <div
      className={`inline-flex items-center gap-2 rounded-full bg-[#1B2026]/95 border border-[#334155]/75 backdrop-blur-md ${
        size === 'sm' ? 'px-3 py-1' : 'px-3.5 py-1.5'
      }`}
    >
      <img
        src="/salista-mark.png"
        alt="Salista"
        className={size === 'sm' ? 'h-4 w-4 object-contain' : 'h-4.5 w-4.5 object-contain'}
      />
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
