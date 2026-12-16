import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface BackButtonProps {
  to?: string;
  className?: string;
}

export function BackButton({ to, className = '' }: BackButtonProps) {
  const navigate = useNavigate();

  const handleClick = () => {
    if (to) {
      navigate(to);
    } else if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/home');
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label="Go back"
      className={`flex h-10 w-10 items-center justify-center rounded-full bg-[#171C22]/85 text-[#F1F5F9] border border-[#334155]/80 backdrop-blur-md transition-all duration-120 ease-out hover:bg-[#252A31] active:scale-95 ${className}`}
    >
      <ArrowLeft className="h-[18px] w-[18px]" />
    </button>
  );
}
