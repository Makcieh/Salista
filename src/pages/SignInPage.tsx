import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { BackButton } from '../components/BackButton';
import { BrandPill } from '../components/BrandPill';
import { MobileShell } from '../components/MobileShell';
import { useSalista } from '../store/SalistaContext';

export function SignInPage() {
  const navigate = useNavigate();
  const { signIn, signInDemo, state } = useSalista();
  const [email, setEmail] = useState(state.user.email || 'maya.chen@cinema.io');
  const [password, setPassword] = useState('cinema-2026');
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

  const handleSocial = async () => {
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
          {/* Top Bar */}
          <header className="flex items-center justify-between">
            <BackButton to="/" />
            <BrandPill size="sm" />
            <div className="w-10" aria-hidden />
          </header>

          {/* Copy */}
          <div className="mt-8">
            <h1 className="font-display text-[30px] leading-[36px] tracking-[-0.25px] text-[#F1F5F9]">
              Sign in
            </h1>
            <p className="mt-2 text-[14px] leading-[20px] text-[#94A3B8]">
              Pick up your watch photo diary and TV episode progress.
            </p>
          </div>

          {/* Form */}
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
                  placeholder="maya.chen@cinema.io"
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

          {/* Divider */}
          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-[#334155]/70" />
            <span className="text-xs font-medium text-[#94A3B8]">
              or continue with
            </span>
            <div className="h-px flex-1 bg-[#334155]/70" />
          </div>

          {/* Social Pills */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleSocial}
              className="flex items-center justify-center gap-2 rounded-full bg-[#1B2026] border border-[#334155] py-3 text-sm font-semibold text-[#F1F5F9] hover:bg-[#252A31] transition active:scale-[0.98]"
            >
              <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden>
                <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
              </svg>
              Apple
            </button>
            <button
              type="button"
              onClick={handleSocial}
              className="flex items-center justify-center gap-2 rounded-full bg-[#1B2026] border border-[#334155] py-3 text-sm font-semibold text-[#F1F5F9] hover:bg-[#252A31] transition active:scale-[0.98]"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden>
                <path
                  fill="#EA4335"
                  d="M12 5.04c1.64 0 3.12.56 4.28 1.67l3.2-3.2C17.52 1.69 14.96.6 12 .6 7.36.6 3.35 3.26 1.41 7.13l3.73 2.89C6.02 7.15 8.76 5.04 12 5.04z"
                />
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.71 2.88c2.16-2 3.71-4.95 3.71-8.7z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.14 14.02c-.23-.69-.36-1.43-.36-2.2s.13-1.51.36-2.2L1.41 6.73C.51 8.52 0 10.52 0 12.62s.51 4.1 1.41 5.89l3.73-2.89z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.71-2.88c-1.08.72-2.45 1.16-4.22 1.16-3.24 0-5.98-2.11-6.86-4.98l-3.73 2.89C3.35 21.15 7.36 24 12 24z"
                />
              </svg>
              Google
            </button>
          </div>
        </div>

        {/* Footer */}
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
