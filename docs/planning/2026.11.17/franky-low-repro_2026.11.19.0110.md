# Low in-play Franky FC5 dip: browser reproduction (orchestrator, 2026-11-19 01:05-01:10 PT)

Setup: GPU Chrome (RTX 2060), portrait monitor 1080x1729, DPR 1, `?quality=low`, Reduce motion off, working tree with task 14.1 (sample report) in place. Woody idle after Play. 13 samples over about 45 s.

## Samples (phase@tick: FC5 for Wolfy, Drac, Mummie, Franky; Woody left out)

- playing@896: Wo 5.2, Dr 6.3, Mu 4.9, **Fr 2.9**
- playing@958: 4.5, 5.7, 4.7, 6.7
- playing@1021: 6.4, 6.1, 6.2, 6.6
- catch@1080: 1.8, 1.6, 1.7, 1.7 (catch phase: all monsters dip; outside the FC5 scope per Req 3.1, reported only)
- countdown@1145 and @1208: Mu 7.6-8.0, Fr 7.7 (others in the den)
- playing@1270 to @1646 (7 samples): all at or above 4.5

## The playing-phase dip (tick 896)

Franky: ratio 2.93, actorMean 0.55, ringMean 0.154, ringP95 0.55, ringPixels 1553.

Ring sources (byClass, pixels @ mean luminance):

| Source | Pixels | Mean lum |
|---|---|---|
| spotlightMummie | 596 | 0.18 |
| roof | 217 | 0.11 |
| other | 200 | 0.42 |
| asphalt | 175 | 0.04 |
| slabTop | 172 | 0.04 |
| wall | 96 | 0.05 |
| kerb | 45 | 0.05 |
| window | 42 | 0.01 |
| crosswalk | 10 | 0.14 |

Excluded from the ring: spotlightFranky 299, ownMask 645, actorDisc 83, pickup 27, actorFranky 1610, lampPool 23, actorMummie 319.
otherActorsInRing: ["mummie"]. byEffect: none. ratioWithout: tension 2.934, deathLook 2.934 (neither changes it).

## Reading

- Confirms suspect 1: another monster's spotlight pool (Mummie's, 596 px, 38% of the ring) is counted as Franky's street background. Mummie stood next to Franky.
- The second contributor is 200 px classed "other" at 0.42 luminance. Its source is not yet known (possibly Mummie's contact blob or disc edge, or an outline); it should be identified.
- The tension tint and the death look have no effect on this sample.
- The catch-phase sample (all monsters about 1.7) is outside the FC5 scope and is reported only.
