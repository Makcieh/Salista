import { NavLink } from 'react-router-dom';
import { Home, Search, Tv, Images } from 'lucide-react';

const NAV_ITEMS = [
  { to: '/home', label: 'Home', icon: Home },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/tracker', label: 'Series & Anime', icon: Tv },
  { to: '/library', label: 'Library', icon: Images },
];

export function BottomNav() {
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-40px)] max-w-[360px]"
    >
      <div className="flex h-14 items-center justify-around rounded-full bg-[#1B2026]/92 backdrop-blur-md border border-[#334155]/65 px-4 shadow-[0_14px_40px_rgba(0,0,0,0.65)]">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            aria-label={label}
            title={label}
            className={({ isActive }) =>
              `relative flex h-10 w-12 items-center justify-center rounded-full transition-all duration-150 ease-out active:scale-90 ${
                isActive
                  ? 'text-white'
                  : 'text-[#64748B] hover:text-[#CBD5E1]'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  className="h-[22px] w-[22px]"
                  strokeWidth={isActive ? 2.4 : 1.85}
                  fill={isActive && to === '/home' ? 'currentColor' : 'none'}
                />
                {isActive && (
                  <span className="absolute -bottom-0.5 h-1 w-1 rounded-full bg-[#F59E0B]" />
                )}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
