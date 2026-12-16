import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { BackButton } from '../components/BackButton';
import { BrandPill } from '../components/BrandPill';
import { MobileShell } from '../components/MobileShell';
import { useSalista } from '../store/SalistaContext';

export function SignUpPage() {
  const navigate = useNavigate();
  const { signUp, signInDemo } = useSalista();
  const [name, setName] = useState('Maya Chen');
  const [email, setEmail] = useState('maya.chen@cinema.io');
  const [password, setPassword] = useState('cinema-2026');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res = await signUp(name, email, password);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Could not create account.');
      return;
    }
    navigate('/home');
  };

  return (
    <MobileShell>
      <div className="animate-salista-enter flex-1 flex flex-col justify-between px-5 pt-5 pb-8">
        <div>
          <header className="flex items-center justify-between">
            <BackButton to="/signin" />
            <BrandPill size="sm" />
            <div className="w-10" aria-hidden />
          </header>

          <div className="mt-8">
            <h1 className="font-display text-[30px] leading-[36px] tracking-[-0.25px] text-[#F1F5F9]">
              Create account
            </h1>
            <p className="mt-2 text-[14px] leading-[20px] text-[#94A3B8]">
              Start your movie watch photo diary and episode progress.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <div>
              <label
                htmlFor="signup-name"
                className="block text-xs font-semibold text-[#CBD5E1] mb-1.5"
              >
                Full name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#94A3B8]" />
                <input
                  id="signup-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Maya Chen"
                  className="w-full rounded-xl bg-[#171C22] border border-[#334155] pl-10 pr-4 py-3 text-sm text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#F59E0B] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/25 transition"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="signup-email"
                className="block text-xs font-semibold text-[#CBD5E1] mb-1.5"
              >
                Email address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#94A3B8]" />
                <input
                  id="signup-email"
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
              <label
                htmlFor="signup-password"
                className="block text-xs font-semibold text-[#CBD5E1] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#94A3B8]" />
                <input
                  id="signup-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a password"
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
              {submitting ? 'Creating account...' : 'Create Account'}
            </button>
          </form>

          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-[#334155]/70" />
            <span className="text-xs font-medium text-[#94A3B8]">
              or continue with
            </span>
            <div className="h-px flex-1 bg-[#334155]/70" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={async () => {
                await signInDemo();
                navigate('/home');
              }}
              className="flex items-center justify-center gap-2 rounded-full bg-[#1B2026] border border-[#334155] py-3 text-sm font-semibold text-[#F1F5F9] hover:bg-[#252A31] transition"
            >
              Apple
            </button>
            <button
              type="button"
              onClick={async () => {
                await signInDemo();
                navigate('/home');
              }}
              className="flex items-center justify-center gap-2 rounded-full bg-[#1B2026] border border-[#334155] py-3 text-sm font-semibold text-[#F1F5F9] hover:bg-[#252A31] transition"
            >
              Google
            </button>
          </div>
        </div>

        <p className="mt-8 text-center text-sm text-[#94A3B8]">
          Already have an account?{' '}
          <Link
            to="/signin"
            className="font-semibold text-[#FFC174] hover:text-[#F59E0B] transition"
          >
            Sign in
          </Link>
        </p>
      </div>
    </MobileShell>
  );
}
