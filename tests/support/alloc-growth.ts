/**
 * Per-call heap growth of a hot function (task 15.7, Requirement 38.16). A single before/after heap reading passes or
 * fails by where a collection happens to fall. This runs `frame(k)` in batches after a JIT warm-up and returns the
 * MEDIAN growth per call over the batches: a collection lands inside only a few batches, so the median is the steady
 * allocation. One boxed double per call shows as 16 bytes.
 */
export type Growth = { bytesPerCall: number; batches: string };

export function medianGrowth(frame: (k: number) => void, warmup = 100000, batches = 11, batchSize = 50000): Growth {
  for (let k = 0; k < warmup; k++) frame(k);
  const grown: number[] = [];
  for (let b = 0; b < batches; b++) {
    const before = process.memoryUsage().heapUsed;
    for (let k = 0; k < batchSize; k++) frame(k);
    grown.push(process.memoryUsage().heapUsed - before);
  }
  const sorted = [...grown].sort((x, y) => x - y);
  return { bytesPerCall: sorted[Math.floor(batches / 2)]! / batchSize, batches: grown.join(" ") };
}
