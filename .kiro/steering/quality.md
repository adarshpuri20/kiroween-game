---
inclusion: always
---
# Quality bar

- **Determinism:** same input and seed give the same maze and the same monster moves. Covered by property tests.
- **Maze properties:** the maze graph is fully connected; every treat and power-up is reachable from the puppy's start; no zero-length corridors.
- **Performance:** 60 fps target on a mid-range laptop.
- **No console errors** during a full round.
- **Every gameplay rule has a test.** A task is not done until its tests pass.
- Accessibility: fully playable by keyboard; text and sprites meet contrast guidance.
