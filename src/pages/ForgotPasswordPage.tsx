import { Link } from 'react-router-dom';
import { BackButton } from '../components/BackButton';
import { BrandPill } from '../components/BrandPill';
import { MobileShell } from '../components/MobileShell';

export function ForgotPasswordPage() {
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
              Password reset is currently unavailable. Please try again later.
            </p>
          </div>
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
