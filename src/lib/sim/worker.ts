import { simulateSeason, type SeasonInput } from "./season.ts";
/** Runs seasons off the main thread so the page stays smooth. */
self.onmessage = (e: MessageEvent<{ input: SeasonInput; sims: number; seed: number }>) => {
  const { input, sims, seed } = e.data;
  self.postMessage({ result: simulateSeason(input, sims, seed, (done) => self.postMessage({ done })) });
};
