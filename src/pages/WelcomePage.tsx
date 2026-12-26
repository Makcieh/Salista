import { Link, Navigate, useNavigate } from 'react-router-dom';
import { MediaImage } from '../components/MediaImage';
import { ArrowRight, CirclePlay, Compass } from 'lucide-react';
import '../styles/welcome.css';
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
    <main className="welcome">
        <div className="welcome-art" aria-hidden="true">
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

        </div>
        <section className="welcome-copy animate-sheet-up">
          <img src="/salista-logo.png" alt="Salista" />
          <h1>Your cinema <span>diary</span> starts here</h1>
          <p>Rate movies, save photos from movie nights and track episodes across series and anime.</p>
          <div className="welcome-actions">
            <button className="ui-button ui-primary" onClick={() => navigate('/signup')}>
              Get Started <ArrowRight size={19} />
            </button>
            <button className="ui-button" onClick={() => navigate('/signin')}>Sign In</button>
          </div>
          <div className="welcome-links">
            <Link to="/onboarding" state={{ from: 'welcome' }} className="ui-link">
              <CirclePlay size={18} /> Take a tour
            </Link>
            <button onClick={() => navigate('/home')} className="ui-link">
              <Compass size={18} /> Explore as guest
            </button>
          </div>
        </section>
    </main>
  );
}
