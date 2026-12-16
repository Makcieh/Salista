import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Mail } from 'lucide-react';
import { BackButton } from '../components/BackButton';
import { BrandPill } from '../components/BrandPill';
import { MobileShell } from '../components/MobileShell';

import { salistaApi } from '../lib/api';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('maya.chen@cinema.io');
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await salistaApi.forgotPassword(email);
    setSent(true);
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
              Reset password
            </h1>
            <p className="mt-2 text-[14px] leading-[20px] text-[#94A3B8]">
              Enter your account email and we will send a password reset link.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <div>
              <label
                htmlFor="reset-email"
                className="block text-xs font-semibold text-[#CBD5E1] mb-1.5"
              >
                Email address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#94A3B8]" />
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setSent(false);
                  }}
                  placeholder="maya.chen@cinema.io"
                  className="w-full rounded-xl bg-[#171C22] border border-[#334155] pl-10 pr-4 py-3 text-sm text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#F59E0B] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/25 transition"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-full bg-[#F59E0B] py-3.5 text-[15px] font-semibold text-[#2A1700] shadow-[0_8px_24px_rgba(245,158,11,0.28)] transition-all duration-120 ease-out hover:bg-[#FFC174] active:scale-[0.98]"
            >
              Send Reset Link
            </button>
          </form>

          {sent && (
            <div className="mt-5 flex items-start gap-3 rounded-2xl bg-[#064E3B]/70 border border-[#10B981]/40 p-4 text-sm text-[#A7F3D0]">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#10B981] mt-0.5" />
              <div>
                <p className="font-semibold">Reset link sent</p>
                <p className="mt-0.5 text-xs text-[#A7F3D0]/85">
                  Check <span className="font-mono-tabular">{email}</span> for your password reset instructions.
                </p>
              </div>
            </div>
          )}
        </div>

        <p className="mt-8 text-center text-sm text-[#94A3B8]">
          Remembered it?{' '}
          <Link
            to="/signin"
            className="font-semibold text-[#FFC174] hover:text-[#F59E0B] transition"
          >
            Back to Sign in
          </Link>
        </p>
      </div>
    </MobileShell>
  );
}
