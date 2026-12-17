import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MediaImage } from '../components/MediaImage';
import { MobileShell } from '../components/MobileShell';
import { salistaApi } from '../lib/api';

export function WelcomePage() {
  const navigate = useNavigate();
  const [posters, setPosters] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    void salistaApi.getTrendingCatalog().then((res) => {
      if (!active || !res.ok || !res.data?.results) return;
      const urls = res.data.results
        .map((item) => item.posterUrl)
        .filter(Boolean)
        .slice(0, 9);
      setPosters(urls);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleGetStarted = () => {
    navigate('/signup');
  };

  const columns = [0, 1, 2].map((colIdx) =>
    [0, 1, 2].map((rowIdx) => posters[colIdx * 3 + rowIdx] || ''),
  );

  return (
    <MobileShell>
      <div className="relative flex-1 flex flex-col justify-between overflow-hidden bg-[#0A0F14]">
        {/* Tilted 3-Column Live Poster Mosaic */}
        <div className="relative h-[460px] w-full overflow-hidden">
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
                      alt={`Trending poster ${colIdx}-${idx}`}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0A0F14]/25 via-[#0F141A]/55 to-[#0F141A]" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#0F141A] via-[#0F141A]/95 to-transparent" />
        </div>

        {/* Centered Dark Rounded Bottom Sheet */}
        <section className="animate-sheet-up relative z-10 -mt-12 flex-1 rounded-t-[24px] border-t border-[#334155]/70 bg-[#171C22]/96 px-6 pt-5 pb-8 text-center flex flex-col justify-between">
          <div className="flex flex-col items-center">
            <img
              src="/salista-logo.png"
              alt="Salista"
              className="h-11 w-auto object-contain select-none drop-shadow-[0_8px_20px_rgba(0,0,0,0.45)]"
            />

            <h1 className="mt-4 font-display text-[30px] leading-[36px] tracking-[-0.25px] text-[#F1F5F9]">
              Your Cinema Memories Start Right Here
            </h1>

            <p className="mt-3 max-w-[310px] text-[14px] leading-[21px] text-[#94A3B8]">
              Rate movies with a watch-time photo and spot plot vs. filler episodes in every series and anime.
            </p>
          </div>

          <div className="mt-7 space-y-3">
            <button
              type="button"
              onClick={handleGetStarted}
              className="w-full rounded-full bg-[#F59E0B] px-6 py-3.5 text-[15px] font-semibold text-[#2A1700] shadow-[0_8px_24px_rgba(245,158,11,0.3)] transition-all duration-120 ease-out hover:bg-[#FFC174] active:scale-[0.98]"
            >
              Get Started
            </button>

            <button
              type="button"
              onClick={() => navigate('/signin')}
              className="w-full rounded-full bg-[#1B2026] border border-[#334155] px-6 py-3.5 text-[15px] font-semibold text-[#F1F5F9] transition-all duration-120 ease-out hover:bg-[#252A31] active:scale-[0.98]"
            >
              Sign In
            </button>
          </div>
        </section>
      </div>
    </MobileShell>
  );
}
