import { Link, Navigate, useNavigate } from 'react-router-dom';
import { MediaImage } from '../components/MediaImage';
import { MobileShell } from '../components/MobileShell';
import { useTrending } from '../lib/useTrending';
import { useSalista } from '../store/SalistaContext';

export function WelcomePage() {
  const navigate = useNavigate();
  const { loadingAccount, isGuest } = useSalista();
  const { items } = useTrending(!loadingAccount && isGuest);
  if (!isGuest) return <Navigate to="/home" replace />;

  const posters = items.map(item => item.posterUrl).filter(Boolean);
  const columns = !posters.length ? [] : [0, 1, 2].map((colIdx) =>
    [0, 1, 2].map((rowIdx) => posters[(colIdx * 3 + rowIdx) % posters.length]),
  );

  return (
    <MobileShell>
      <div className="relative flex-1 flex flex-col justify-between overflow-hidden bg-[#0A0F14]">
        {/* Tilted 3-Column Live Poster Mosaic */}
        <div className="relative min-h-[150px] flex-1 w-full overflow-hidden">
          {posters.length < 3 ? (
            <img src="/dusk.svg" alt="" className="absolute size-full object-cover" />
          ) : (
            <div className="absolute inset-0 -top-10 -left-6 -right-6 grid grid-cols-3 gap-3 -rotate-6 scale-110 opacity-90">
              {columns.map((col, colIdx) => (
                <div
                  key={colIdx}
                  className={`flex flex-col gap-3 ${
                    colIdx === 1 ? '-mt-8' : colIdx === 2 ? 'mt-4' : ''
                  }`}
                >
                  {col.map((src, idx) => (
                    <div
                      key={`${colIdx}-${idx}`}
                      className="relative aspect-[2/3] w-full overflow-hidden rounded-2xl border border-[#334155]/60 bg-[#171C22] shadow-xl"
                    >
                      <MediaImage
                        src={src}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0A0F14]/25 via-[#0F141A]/55 to-[#0F141A]" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#0F141A] via-[#0F141A]/95 to-transparent" />
        </div>

        {/* Centered Dark Rounded Bottom Sheet */}
        <section className="animate-sheet-up relative z-10 -mt-12 shrink-0 rounded-t-[24px] border-t border-[#334155]/70 bg-[#171C22]/96 px-6 pt-5 pb-[max(1rem,env(safe-area-inset-bottom))] text-center flex flex-col justify-between">
          <div className="flex flex-col items-center">
            <img
              src="/salista-logo.png"
              alt="Salista"
              className="h-11 w-auto object-contain select-none drop-shadow-[0_8px_20px_rgba(0,0,0,0.45)]"
            />

            <h1 className="mt-4 font-bold text-[clamp(1.55rem,7.5vw,1.9rem)] leading-[1.15] tracking-[-0.02em] text-balance text-[#F1F5F9]">
              Your cinema diary starts here
            </h1>

            <p className="mt-3 max-w-[310px] text-[14px] leading-[21px] text-[#94A3B8]">
              Rate movies, save photos from movie nights and track episodes across series and anime.
            </p>
          </div>

          <div className="mt-5 space-y-3">
            <button
              type="button"
              onClick={() => navigate('/signup')}
              className="ui-button ui-primary w-full min-h-12"
            >
              Get Started
            </button>

            <button
              type="button"
              onClick={() => navigate('/signin')}
              className="ui-button w-full min-h-12"
            >
              Sign In
            </button>
            <div className="flex flex-wrap items-center justify-center gap-x-5">
              <Link to="/onboarding" state={{ from: 'welcome' }} className="ui-link">Take a tour</Link>
              <button type="button" onClick={() => navigate('/home')} className="ui-link">
                Explore as guest
              </button>
            </div>
          </div>
        </section>
      </div>
    </MobileShell>
  );
}
