/** Away on the left, home on the right. Only the favoured side is coloured, so a slate reads at a glance. */
export function ProbBar({ homeProb, homeColor, awayColor, both = false, height = 10 }: {
  homeProb: number; homeColor: string; awayColor: string; both?: boolean; height?: number;
}) {
  const homeFav = homeProb >= 0.5;
  const muted = "#343a34";
  return (
    <div className="relative" aria-hidden>
      <div className="flex w-full gap-[2px]" style={{ height }}>
        <div className="split" style={{ width: `${(1 - homeProb) * 100}%`, background: both || !homeFav ? awayColor : muted }} />
        <div className="split" style={{ width: `${homeProb * 100}%`, background: both || homeFav ? homeColor : muted }} />
      </div>
      <div className="absolute -top-1 -bottom-1 left-1/2 w-px bg-ink/70" />
    </div>
  );
}
