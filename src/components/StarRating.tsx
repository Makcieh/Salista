import { Star } from 'lucide-react';

interface StarRatingProps {
  value: number;
  onChange?: (rating: number) => void;
  size?: 'sm' | 'md' | 'lg';
  readOnly?: boolean;
}

export function StarRating({
  value,
  onChange,
  size = 'md',
  readOnly = false,
}: StarRatingProps) {
  const iconClass =
    size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-7 w-7' : 'h-5 w-5';

  return (
    <div className="inline-flex items-center gap-1.5" role="group" aria-label="Star rating">
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= Math.round(value);
        if (readOnly || !onChange) {
          return (
            <Star
              key={star}
              className={`${iconClass} ${
                filled
                  ? 'fill-[#F59E0B] text-[#F59E0B]'
                  : 'fill-transparent text-[#334155]'
              }`}
            />
          );
        }

        return (
          <button
            key={star}
            type="button"
            onClick={() => onChange(star)}
            aria-label={`Rate ${star} out of 5 stars`}
            className="p-0.5 rounded-full transition-transform duration-120 ease-out hover:scale-110 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFC174]"
          >
            <Star
              className={`${iconClass} transition-colors duration-120 ${
                filled
                  ? 'fill-[#F59E0B] text-[#F59E0B]'
                  : 'fill-transparent text-[#475569] hover:text-[#FFC174]'
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}
