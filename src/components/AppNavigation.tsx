import { Fragment, useRef } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BookmarkPlus, Camera, ChevronRight, Compass, Film, House, LibraryBig,
  Plus, Search, TvMinimalPlay, X,
} from 'lucide-react';
import { useSalista } from '../store/SalistaContext';
import { MediaImage } from './MediaImage';

const destinations = [
  { to: '/home', label: 'Home', icon: House },
  { to: '/search', label: 'Discover', icon: Compass },
  { to: '/tracker', label: 'Tracker', icon: TvMinimalPlay },
  { to: '/library', label: 'Library', icon: LibraryBig },
];

const actions = [
  { label: 'Log a movie', icon: Film, to: '/add-movie', feature: 'log movies' },
  { label: 'Track a series or anime', icon: TvMinimalPlay, to: '/search?track=1' },
  { label: 'Add to watchlist', icon: BookmarkPlus, to: '/watchlist?add=1', feature: 'build your watchlist' },
  { label: 'Capture a watch memory', icon: Camera, to: '/add-movie?photo=1', feature: 'save watch photos' },
];

export function AppNavigation({ home }: { home: boolean }) {
  const { state: { user }, isGuest, loadingAccount, requireAccount } = useSalista();
  const menu = useRef<HTMLDialogElement>(null);
  const navigate = useNavigate();

  const trigger = (compact: boolean) => (
    <button
      type="button"
      className={`app-add ui-primary ${compact ? 'ui-icon' : 'ui-button'}`}
      aria-label="Quick add"
      aria-haspopup="dialog"
      onClick={() => menu.current?.showModal()}
    >
      <Plus size={compact ? 26 : 18} strokeWidth={2.6} />
      {!compact && 'Quick add'}
    </button>
  );

  return (
    <header className={`app-nav ${home ? 'app-nav-home' : ''}`}>
      <Link className="app-brand" to="/home">
        <img src="/salista-logo.png" alt="Salista" />
      </Link>
      <nav aria-label="Primary navigation" className="app-nav-links">
        {destinations.map(({ to, label, icon: Icon }, index) => (
          <Fragment key={to}>
            {index === 2 && trigger(true)}
            <NavLink className="app-destination" to={to}>
              {({ isActive }) => (
                <>
                  <Icon size={22} strokeWidth={isActive ? 2.3 : 1.9}
                    fill={isActive && to === '/home' ? 'currentColor' : 'none'} />
                  {label}
                </>
              )}
            </NavLink>
          </Fragment>
        ))}
      </nav>
      <div className="app-account">
        {trigger(false)}
        <Link className="ui-icon app-search" to="/search" aria-label="Search titles"><Search size={21} /></Link>
        {loadingAccount ? (
          <span aria-hidden className="skeleton size-11 rounded-full" />
        ) : isGuest ? (
          <Link className="ui-button app-signin" to="/signin">Sign in</Link>
        ) : (
          <Link className="ui-icon app-profile" to="/profile" aria-label="View profile">
            {user.avatarUrl
              ? <MediaImage src={user.avatarUrl} alt={user.name} className="size-full object-cover" />
              : user.name.trim().charAt(0).toUpperCase()}
          </Link>
        )}
      </div>
      <dialog
        ref={menu}
        aria-labelledby="quick-heading"
        className="add-menu animate-sheet-up"
        onClick={(event) => {
          if (event.target === event.currentTarget) menu.current?.close();
        }}
      >
        <header>
          <h2 className="ui-heading" id="quick-heading">Quick add</h2>
          <button className="ui-icon" aria-label="Close" onClick={() => menu.current?.close()}><X size={20} /></button>
        </header>
        {actions.map(({ to, label, icon: Icon, feature }) => (
          <button key={to} className="add-option" onClick={() => {
            menu.current?.close();
            if (!feature || requireAccount(feature)) navigate(to);
          }}>
            <span><Icon size={22} /></span>
            {label}
            <ChevronRight size={18} />
          </button>
        ))}
      </dialog>
    </header>
  );
}
