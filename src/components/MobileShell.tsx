import type { ReactNode } from 'react';
import { AppNavigation } from './AppNavigation';

interface MobileShellProps {
  children: ReactNode;
  showNav?: boolean;
  home?: boolean;
  wide?: boolean;
  className?: string;
}

export function MobileShell({
  children,
  showNav = false,
  home = false,
  wide = false,
  className = '',
}: MobileShellProps) {
  if (showNav) {
    return (
      <div className="app-shell">
        <AppNavigation home={home} />
        <main className={`app-content ${home || wide ? 'app-content-wide' : ''}`}>{children}</main>
      </div>
    );
  }
  return (
    <div className="min-h-dvh w-full bg-[#0F141A] sm:bg-[#070B0F] flex justify-center sm:py-4 sm:px-4">
      <div
        className={`relative w-full sm:max-w-[412px] min-h-dvh sm:min-h-[844px] sm:rounded-[32px] sm:border sm:border-[#334155]/60 sm:shadow-[0_24px_80px_rgba(0,0,0,0.75)] bg-[#0F141A] text-[#F1F5F9] overflow-x-hidden flex flex-col pt-[env(safe-area-inset-top)] ${className}`}
      >
        <main className="flex-1 flex flex-col">{children}</main>
      </div>
    </div>
  );
}
