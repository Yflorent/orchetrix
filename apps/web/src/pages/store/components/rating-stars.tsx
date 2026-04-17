interface RatingStarsProps {
  rating: number | null;
  count?: number;
  size?: "sm" | "md";
}

export function RatingStars({ rating, count, size = "sm" }: RatingStarsProps) {
  if (rating === null) {
    return <span className="text-xs text-[var(--color-text-tertiary)]">Pas encore noté</span>;
  }

  const full = Math.floor(rating);
  const hasHalf = rating - full >= 0.25 && rating - full < 0.75;
  const empty = 5 - full - (hasHalf ? 1 : 0);
  const starSize = size === "sm" ? 12 : 16;

  return (
    <div className="flex items-center gap-1">
      <div className="flex">
        {Array.from({ length: full }).map((_, i) => (
          <svg key={`f${i}`} width={starSize} height={starSize} viewBox="0 0 16 16" fill="currentColor" className="text-amber-400">
            <path d="M8 1.5l1.85 3.75L14 5.92l-3 2.93.71 4.13L8 10.92l-3.71 2.06.71-4.13-3-2.93 4.15-.67z" />
          </svg>
        ))}
        {hasHalf && (
          <svg width={starSize} height={starSize} viewBox="0 0 16 16" className="text-amber-400">
            <defs>
              <linearGradient id="half-star">
                <stop offset="50%" stopColor="currentColor" />
                <stop offset="50%" stopColor="transparent" />
              </linearGradient>
            </defs>
            <path d="M8 1.5l1.85 3.75L14 5.92l-3 2.93.71 4.13L8 10.92l-3.71 2.06.71-4.13-3-2.93 4.15-.67z" fill="url(#half-star)" stroke="currentColor" strokeWidth="0.5" />
          </svg>
        )}
        {Array.from({ length: empty }).map((_, i) => (
          <svg key={`e${i}`} width={starSize} height={starSize} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="0.8" className="text-amber-400/40">
            <path d="M8 1.5l1.85 3.75L14 5.92l-3 2.93.71 4.13L8 10.92l-3.71 2.06.71-4.13-3-2.93 4.15-.67z" />
          </svg>
        ))}
      </div>
      <span className={`font-medium ${size === "sm" ? "text-xs" : "text-sm"} text-[var(--color-text-primary)]`}>
        {rating.toFixed(1)}
      </span>
      {count !== undefined && (
        <span className={`${size === "sm" ? "text-xs" : "text-sm"} text-[var(--color-text-tertiary)]`}>
          ({count})
        </span>
      )}
    </div>
  );
}
