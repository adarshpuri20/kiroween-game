# Woody speed confirmation (game-loop task 13.2)

Requirements 4.9 and 4.10.

## Method

Ran `npm run stats` (`tsx maze/scripts/stats.ts`) on `maze/presets/gaslamp.json` and read the two lines below.

```
Junctions: 38
Corridors: 60
Total corridor length (m): 6049.6
Treats: 475
```

## Result

| Quantity | Value |
| --- | --- |
| L_total | 6049.6 m |
| N_treats | 475 |
| N_treats * 12 m | 5700 m (<= L_total) |
| `round(1.25 * L_total / 150)` | round(50.41) = **50 m/s** |
| Clear time `1.25 * L_total / 50` | 151.2 s (inside 120 to 180 s) |

`WOODY_SPEED` is 50 and `WOODY_SPEED_IS_PROVISIONAL` is `false` in `game/config.ts`. The earlier provisional value was 54 (L_total estimate 6500 m).

## Derived speeds

- Wolfy normal: 50 * 0.9 = 45 m/s (0.75 m per Tick).
- Wolfy frightened: 50 * 0.5 = 25 m/s.
- Woody: 50 / 60 = 0.833 m per Tick.

## Tunnelling guard

Closing distance per Tick is (50 + 45) / 60 = 1.583 m. Half of that is 0.79 m, which is below the 3.0 m catch radius, so `assertNoTunnelling(DEFAULT_CONFIG)` holds.

## Tests

`tests/game/config.test.ts` rebuilds the Gaslamp Maze and checks that `N_treats * 12 <= L_total`, that the clear time lies between 120 and 180 s, and that `WOODY_SPEED` equals the formula. The tests skip with a visible reason when the preset is missing.
