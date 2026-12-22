export default function Loading() {
  return (
    <div role="status" aria-label="Loading">
      <div className="h-9 w-72 max-w-full bg-panel" />
      <div className="mt-3 h-4 w-96 max-w-full bg-panel" />
      <div className="mt-10 border-t border-line">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex animate-pulse items-center gap-5 border-b border-line py-5">
            <div className="h-8 w-8 bg-raised" /><div className="h-4 w-28 bg-raised" /><div className="h-2.5 flex-1 bg-raised" /><div className="h-4 w-28 bg-raised" /><div className="h-8 w-8 bg-raised" />
          </div>
        ))}
      </div>
    </div>
  );
}
