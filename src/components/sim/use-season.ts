"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMe } from "../me";
import { call } from "../play/store";
import type { SeasonInput, SeasonResult } from "@/lib/sim/season";

/** Runs a season simulation in a background worker and reports progress. A new run cancels the old one. */
export function useSeason(initial: SeasonResult | null) {
  const { me } = useMe();
  const [result, setResult] = useState(initial);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const w = useRef<Worker | null>(null);
  useEffect(() => () => w.current?.terminate(), []);
  const run = useCallback((input: SeasonInput, sims: number, seed = Math.floor(Math.random() * 1e9)) => new Promise<SeasonResult | null>((resolve) => {
    w.current?.terminate();
    setProgress(0); setError(false);
    // Without Pro for everyone, the bigger runs and the what-ifs happen on the server, where the plan is checked.
    if (!me.proOpen && (sims > 1000 || input.adjust?.length)) {
      call<SeasonResult>("/api/sim", { sims, seed, adjust: input.adjust?.map((a) => ({ ...a, games: a.games === Infinity ? "all" : a.games })) })
        .then((r) => { setResult(r); setProgress(null); resolve(r); }).catch(() => { setProgress(null); setError(true); resolve(null); });
      return;
    }
    const fail = () => { setProgress(null); setError(true); resolve(null); };
    try {
      const k = new Worker(new URL("../../lib/sim/worker.ts", import.meta.url), { type: "module" });
      w.current = k;
      k.onerror = fail;
      k.onmessage = (e: MessageEvent<{ done?: number; result?: SeasonResult }>) => {
        if (e.data.done) setProgress(e.data.done / sims);
        if (e.data.result) { setResult(e.data.result); setProgress(null); k.terminate(); resolve(e.data.result); }
      };
      k.postMessage({ input, sims, seed });
    } catch { fail(); }
  }), [me.proOpen]);
  return { result, setResult, progress, error, run };
}
