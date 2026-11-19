# Medium Mummie FC5: browser reading for task 12.3 (2026-11-18 16:55-16:58 PT)

Setup: Chrome, portrait monitor, viewport 1080x1729, DPR 1, `?quality=medium`, state = working tree during F4 (12.2 done, no production change). Samples from `window.__frameCheck.run().fc5`, monsters out of the den. Woody idle (no input), so placements repeat.

| Sample | ratio | actorMean | ringMean | ringP95 | pixels | visible | ringPx | Result |
|---|---|---|---|---|---|---|---|---|
| A | 5.12 | 0.574 | 0.072 | 0.298 | 228 | 402 | 2187 | pass |
| B | 2.62 | 0.610 | 0.202 | 0.596 | 1000 | 1263 | 2689 | fail |
| C | 2.66 | 0.641 | 0.210 | ~0.5 | n/a | n/a | n/a | fail |
| D | 2.73 | 0.514 | 0.156 | 0.479 | 953 | 1227 | 1972 | fail |

Other Medium actors in the same rounds, for comparison: Wolfy 3.06-3.95 (ringMean 0.108-0.139), Drac 3.74-4.97 (0.062-0.094), Franky 4.98-5.78 (0.065-0.094), Woody 4.87 (0.107).

Reading:
- The gap is in Mummie's ring, not her pixels. Failing samples have ringMean 0.16-0.21 and ringP95 0.48-0.60; the passing sample has ringMean 0.07 and ringP95 0.30. Mummie's own actorMean is 0.51-0.64 in every sample, higher than the model's 0.237.
- The model's 0.237 / 0.054 at portrait underestimates both, and the ring by about 3-4x. Something bright sits in Mummie's 12 px ring at her failing placements (ringP95 about 0.5-0.6): candidates are her own gold ground disc glow or bloom spilling past the disc exclusion, a lamp pool or lamp-glow sphere, or lit windows behind her.
- So a fix that darkens or tightens what surrounds Mummie at Medium (her disc glow/bloom spill, or excluding her own glow from the ring) is the likely lever, not brightening Mummie further.
