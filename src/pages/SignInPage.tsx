import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { BackButton } from '../components/BackButton';
import { BrandPill } from '../components/BrandPill';
import { MobileShell } from '../components/MobileShell';
import { useSalista } from '../store/SalistaContext';

export function SignInPage() {
  const navigate = useNavigate();
  const { signIn, signInDemo } = useSalista();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res = await signIn(email, password);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Could not sign in.');
      return;
    }
    navigate('/home');
  };

  const handleGuest = async () => {
    setError(null);
    setSubmitting(true);
    await signInDemo();
    setSubmitting(false);
    navigate('/home');
  };

  return (
    <MobileShell>
      <div className="animate-salista-enter flex-1 flex flex-col justify-between px-5 pt-5 pb-8">
        <div>
          <header className="flex items-center justify-between">
            <BackButton to="/" />
            <BrandPill size="sm" />
            <div className="w-10" aria-hidden />
          </header>

          <div className="mt-8">
            <h1 className="font-display text-[30px] leading-[36px] tracking-[-0.25px] text-[#F1F5F9]">
              Sign in
            </h1>
            <p className="mt-2 text-[14px] leading-[20px] text-[#94A3B8]">
              Pick up your watch photo diary and TV episode progress.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <div>
              <label
                htmlFor="signin-email"
                className="block text-xs font-semibold text-[#CBD5E1] mb-1.5"
              >
                Email address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#94A3B8]" />
                <input
                  id="signin-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl bg-[#171C22] border border-[#334155] pl-10 pr-4 py-3 text-sm text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#F59E0B] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/25 transition"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="signin-password"
                  className="text-xs font-semibold text-[#CBD5E1]"
                >
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-semibold text-[#FFC174] hover:text-[#F59E0B] transition"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#94A3B8]" />
                <input
                  id="signin-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl bg-[#171C22] border border-[#334155] pl-10 pr-11 py-3 text-sm text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#F59E0B] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/25 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#94A3B8] hover:text-[#F1F5F9]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <p className="rounded-xl bg-[#93000A]/40 border border-[#FFB4AB]/40 px-3.5 py-2 text-xs text-[#FFB4AB]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 w-full rounded-full bg-[#F59E0B] py-3.5 text-[15px] font-semibold text-[#2A1700] shadow-[0_8px_24px_rgba(245,158,11,0.28)] transition-all duration-120 ease-out hover:bg-[#FFC174] active:scale-[0.98] disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-[#334155]/70" />
            <span className="text-xs font-medium text-[#94A3B8]">
              or explore first
            </span>
            <div className="h-px flex-1 bg-[#334155]/70" />
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={handleGuest}
            className="w-full rounded-full bg-[#1B2026] border border-[#334155] py-3 text-sm font-semibold text-[#F1F5F9] hover:bg-[#252A31] transition active:scale-[0.98] disabled:opacity-60"
          >
            Continue as Guest
          </button>
          <p className="mt-2 text-center text-[11px] text-[#94A3B8]">
            Browse &amp; preview Plot vs. Filler guides. Sign up to save ratings, photos &amp; lists.
          </p>
        </div>

        <p className="mt-8 text-center text-sm text-[#94A3B8]">
          New to Salista?{' '}
          <Link
            to="/signup"
            className="font-semibold text-[#FFC174] hover:text-[#F59E0B] transition"
          >
            Create account
          </Link>
        </p>
      </div>
    </MobileShell>
  );
}
