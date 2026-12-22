import type { MetaDoc } from "@/lib/types";
import { day, stamp } from "@/lib/format";

/** Says plainly how old the numbers are, and warns when the update job has stopped running. */
export function Freshness({ meta }: { meta: MetaDoc }) {
  const hours = (Date.now() - Date.parse(meta.generatedAt)) / 3.6e6;
  return (
    <div className="text-[15px] text-dim">
      <p>Forecasts updated {stamp(meta.generatedAt)}. Results through {day(meta.dataThrough)}.</p>
      {hours > 30 && <p className="mt-1 text-warn">This data is more than a day old, so injuries and recent results are missing.</p>}
    </div>
  );
}
