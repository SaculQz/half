const Bar = ({ className }: { className: string }) => <div className={`skeleton ${className}`} />;
const Wrap = ({ children }: { children: React.ReactNode }) => <div role="status" aria-label="Loading">{children}</div>;

export const SlateSkeleton = () => (
  <Wrap>
    <div className="flex gap-2 overflow-hidden">{Array.from({ length: 10 }, (_, i) => <Bar key={i} className="h-16 min-w-[4.75rem] flex-1" />)}</div>
    <Bar className="mt-7 mb-5 h-10 w-64" /><Bar className="h-80 !rounded-2xl" />
    <div className="mt-4 grid gap-4 lg:grid-cols-2">{Array.from({ length: 4 }, (_, i) => <Bar key={i} className="h-72 !rounded-2xl" />)}</div>
  </Wrap>
);
export const MatchSkeleton = () => (
  <Wrap><Bar className="-mx-4 -mt-5 h-[34rem] !rounded-none sm:mx-0 sm:mt-0 sm:!rounded-3xl" /><Bar className="mt-6 h-12" />
    <div className="mt-10 grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <Bar key={i} className="h-48 !rounded-2xl" />)}</div><Bar className="mt-4 h-80 !rounded-2xl" /></Wrap>
);
export const PageSkeleton = () => (
  <Wrap><Bar className="h-10 w-72 max-w-full" /><div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Bar key={i} className="h-32 !rounded-2xl" />)}</div><Bar className="mt-8 h-[30rem] !rounded-2xl" /></Wrap>
);
