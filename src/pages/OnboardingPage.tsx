import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Bookmark, BookmarkCheck, Check, Circle, Compass, Film, Tv } from 'lucide-react';
import { StarRating } from '../components/StarRating';
import { useSalista } from '../store/SalistaContext';

const steps = [
  {
    label: 'Discover', icon: Compass, title: 'Save a title for later',
    detail: 'Browse movies, TV shows and anime in Discover. Tap the bookmark on a featured title to add it to your watchlist.',
  },
  {
    label: 'Quick add', icon: Film, title: 'Remember movie night',
    detail: 'Use the + button to log a movie. Rate it to a tenth of a star, add a note or photo, then revisit it in Library.',
  },
  {
    label: 'Tracker', icon: Tv, title: 'Pick up where you left off',
    detail: 'Check off episodes in the guide. Home shows what’s next. Finishing a show creates a memory in Library.',
  },
];

// The tour is independent of the catalog and never writes to the user's diary.
function PracticeCard({ step }: { step: number }) {
  const [saved, setSaved] = useState(false);
  const [rating, setRating] = useState(4.3);
  const [finished, setFinished] = useState(false);
  return (
    <section className="tour-scene" data-scene={step} aria-label="Practice example">
      <div className="tour-card">
        <img src="/dusk.svg" alt="" className="tour-art" />
        <div className="tour-preview">
          <p className="tour-example">Interactive example</p>
          <h2>{step === 2 ? 'Northern Lights' : 'After Sundown'}</h2>
          {step === 0 && (
            <div className="tour-save">
              <p role="status">{saved ? 'On your watchlist' : 'Movie · 1h 48m'}</p>
              <button className="ui-icon" aria-pressed={saved} aria-label="Try the bookmark"
                onClick={() => setSaved(!saved)}>
                {saved ? <BookmarkCheck size={22} /> : <Bookmark size={22} />}
              </button>
            </div>
          )}
          {step === 1 && <StarRating value={rating} onChange={setRating} autoSave />}
          {step === 2 && (
            <>
              <div className="tour-progress" role="status">
                {finished ? 'Completed · Memory added' : '5 of 6 episodes watched'}
              </div>
              <progress aria-label="Example progress" max={6} value={finished ? 6 : 5} />
              <button className="tour-episode ui-button" aria-pressed={finished}
                onClick={() => setFinished(!finished)}>
                {finished ? <Check size={18} /> : <Circle size={17} />} Episode 6 · Finale
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

export function OnboardingPage() {
  const { state } = useLocation();
  const { isGuest } = useSalista();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const { label, icon: Icon, title, detail } = steps[step];
  const last = step === steps.length - 1;
  const profile = state?.from === 'profile';
  const exit = profile ? '/profile' : state?.from === 'welcome' ? '/' : '/home';
  const finish = profile ? '/profile' : isGuest ? '/signup' : '/home';

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') navigate(exit, { replace: true });
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [exit, navigate]);

  return (
    <main className="tour">
      <header>
        <img src="/salista-logo.png" alt="Salista" width="119" />
        <Link className="ui-link" to={exit} replace>{profile ? 'Close tour' : 'Skip tour'}</Link>
      </header>
      <div className="tour-body">
        <PracticeCard step={step} />
        <div className="tour-copy">
          <div aria-live="polite" aria-atomic="true">
            <div className="tour-steps" aria-hidden>
              {steps.map((item, index) => <span key={item.label} className={index <= step ? 'filled' : ''} />)}
            </div>
            <p className="feature-label"><Icon size={17} />{label} <span>{step + 1} / {steps.length}</span></p>
            <h1>{title}</h1>
            <p className="tour-detail">{detail}</p>
          </div>
          <div className="tour-actions">
            {step > 0 && (
              <button className="ui-icon" aria-label="Previous step" onClick={() => setStep(step - 1)}>
                <ArrowLeft size={20} />
              </button>
            )}
            <button className="ui-button ui-primary"
              onClick={() => last ? navigate(finish, { replace: true, state: { toured: true } }) : setStep(step + 1)}>
              {!last ? 'Next' : profile ? 'Back to profile' : isGuest ? 'Create account' : 'Open dashboard'}
              <ArrowRight size={18} />
            </button>
          </div>
          <p className="tour-note">
            {last && isGuest && !profile ? <Link className="ui-link" to="/home" replace>Explore as guest</Link>
              : 'Try the controls here. Your diary stays unchanged.'}
          </p>
        </div>
      </div>
    </main>
  );
}
