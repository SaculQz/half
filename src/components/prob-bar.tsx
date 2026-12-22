/** Away on the left, home on the right, always in each team's own colour. The notch marks 50%. */
export function ProbBar({ homeProb, homeColor, awayColor, height = 12 }: { homeProb: number; homeColor: string; awayColor: string; height?: number }) {
  const homeFav = homeProb >= 0.5;
  return (
    <div className="relative flex w-full gap-[3px]" style={{ height }} aria-hidden>
      <div className="grow -skew-x-[18deg] rounded-l-[4px]" style={{ width: `${(1 - homeProb) * 100}%`, background: awayColor, opacity: homeFav ? 0.5 : 1 }} />
      <div className="grow -skew-x-[18deg] rounded-r-[4px]" style={{ width: `${homeProb * 100}%`, background: homeColor, opacity: homeFav ? 1 : 0.5 }} />
      <span className="absolute -top-1 -bottom-1 left-1/2 w-[2px] -skew-x-[18deg] bg-white" />
    </div>
  );
}
