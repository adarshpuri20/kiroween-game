# Requirements Document

## Introduction

The `game-loop` feature is the first playable version of Woody's maze-chase game. A player opens the game on localhost, picks a neighbourhood on a start screen, and plays a full round as Woody the puppy against one monster, Wolfy, on the Maze that `maze-core` builds from the cached Gaslamp preset. The player eats treats, grabs power-ups, loses lives, reaches game over and sees the score and the per-neighbourhood high score. The high score persists in the browser across reloads.

The feature covers the start screen with a stage picker, the stage and high-score model, Woody's movement and input, treats, power-ups, lives, Wolfy and its planner in `/planner`, canvas rendering, the HUD, the fixed-timestep loop, polish and tests.

This feature consumes the `maze-core` Maze and does not change `maze-core`. Every simulation rule is deterministic and uses no randomness. Rendering, input capture, storage and timing stay at the edges, and the simulation is pure.

Exact numeric values that the input note leaves to design (Woody's speed, the catch radius, the frightened-mode speed of Wolfy) are set in the design document and recorded there with their calculation. Values fixed here are defaults that the design may expose as configuration.

Out of scope: see the "Out of Scope" section at the end of this document.

## Glossary

- **Game**: The browser application that this feature delivers, built with TypeScript, HTML5 canvas and Vite, located in `/game`.
- **Simulation**: The pure, deterministic module that advances the Game_State by one fixed Tick from the previous Game_State, the Maze and the Input_Events of that Tick. The Simulation performs no I/O, reads no clock and uses no randomness.
- **Renderer**: The module that draws the Game_State and the screens on the Canvas. The Renderer never changes the Game_State.
- **Game_Loop**: The browser-side module that runs the Simulation at a fixed Tick rate, separately from rendering.
- **Tick**: One fixed Simulation step. The default Tick rate is 60 Hz, so one Tick lasts 1/60 s.
- **Game_State**: The serialisable object that holds every Simulation value: screen, score, lives, Woody, Wolfy, remaining Treats, remaining Power_Ups, timers, buffered Input and Tick count.
- **Maze**: The `maze-core` object holding Junctions, Corridors, Treats, Power_Ups, Puppy_Start, Den, Bbox, Neighbourhood_ID and the attribution string. The Game reads the Maze and never modifies the Maze.
- **Junction**, **Corridor**, **Corridor_ID**, **Treat**, **Power_Up**, **Puppy_Start**, **Den**, **Local_Plane**, **Neighbourhood_ID**: As defined in the `maze-core` requirements.
- **Position**: A point on the Maze given by a Corridor_ID and a distance in metres along the Corridor from its start Junction, or by a Junction. Woody and Wolfy always have a Position, so each stays on the Maze.
- **Heading**: The unit direction vector of travel in the Local_Plane, with x east and y north.
- **Corridor_End_Heading**: The unit Heading of a Corridor as it leaves a given Junction. At the start Junction the Corridor_End_Heading is the direction of the first polyline segment. At the end Junction the Corridor_End_Heading is the reverse of the direction of the last polyline segment.
- **Pressed_Direction**: One of up, down, left or right, produced by an arrow key or by W, A, S, D. Up is the Heading (0, 1), down is (0, -1), left is (-1, 0) and right is (1, 0).
- **Input_Buffer**: The Game_State field that holds the most recent Pressed_Direction that Woody has not yet taken.
- **Input_Event**: A timestamped-by-Tick record of a Pressed_Direction, a pause toggle or a menu action given to the Simulation.
- **Turn_Tolerance**: The maximum angle between a Pressed_Direction and a Corridor_End_Heading for the Corridor to qualify as a turn. The value is 60 degrees.
- **Screen_Compass** (added 2026-12-01 after play-testing Soho, London): the four Pressed_Directions are compass directions on the player's screen. A Corridor_End_Heading is compared as it looks on screen: its north-south part is multiplied by the cosine of the camera tilt (35 degrees) before the angle is measured. At a Junction the arrows are assigned to Corridors (`game/sim/compass.ts`): going back through the Corridor Woody arrived by belongs to the arrow (or, on an exact diagonal, the two arrows) nearest to straight back; the other arrows are matched one-to-one to the other Corridors, covering as many Corridors as possible and then the smallest sum of squared angles, never more than 90 degrees apart; a left-over arrow takes the nearest other Corridor within the Turn_Tolerance. Ties go to the first arrow in the order up, down, left, right and the first Corridor in canonical order.
- **Woody**: The player character, an original puppy design.
- **Wolfy**: The monster of this feature, an original werewolf design.
- **Woody_Speed**: The constant speed of Woody in metres per second along Corridors, set in design so that clearing the Gaslamp Maze takes about 2 to 3 minutes.
- **Wolfy_Speed_Ratio**: The ratio of Wolfy's normal speed to the Woody_Speed. The default is 0.9.
- **Replan_Interval**: The time between two Wolfy plans. The default is 1 s, which equals 60 Ticks at 60 Hz.
- **Planner**: The pure deterministic function in `/planner` that takes a Maze, a start Position and a target Position and returns a Plan.
- **Plan**: An ordered list of Corridor traversals, each with a Corridor_ID and a direction, that leads along Corridors from the start Position to the target Position, together with the Plan length in metres.
- **Frightened_Mode**: The Wolfy state that lasts 8 s after Woody takes a Power_Up, in which Wolfy moves away from Woody at a reduced speed and Woody can catch Wolfy.
- **Frightened_Timer**: The remaining time of Frightened_Mode. The full duration is 8 s.
- **Den_Wait**: The 3 s period after Woody catches Wolfy during which Wolfy stays in the Den before Wolfy resumes.
- **Grace_Period**: The 2 s period after a life is lost, or after a stage start, during which Wolfy does not catch Woody.
- **Start_Countdown**: The 3 s countdown, shown as 3, 2, 1, before play begins at the start of a round, at the start of each stage restart and after a life is lost.
- **Stage**: One neighbourhood that the player can play, identified by its Neighbourhood_ID, with a display name and a Maze source.
- **Stage_Registry**: The data-driven list of Stages that the picker shows. In this feature the Stage_Registry holds one Stage, Gaslamp.
- **Stage_Picker**: The start-screen control that lists the Stages in the Stage_Registry and holds the selected Stage.
- **High_Score_Store**: The module that reads and writes the high score of each Stage in browser localStorage, keyed by the Neighbourhood_ID, and falls back to in-memory storage when localStorage fails.
- **Storage_Failure**: Any failure to read or write localStorage, including localStorage being unavailable, blocked, full, throwing an exception, or holding a value that is not a non-negative integer.
- **HUD**: The heads-up display that shows score, high score of the current Stage, lives and Stage name during play.
- **Attribution_Label**: The visible text "© OpenStreetMap contributors".
- **Canvas**: The HTML5 canvas element on which the Renderer draws.
- **Screen**: One of start, countdown, playing, paused, stage cleared and game over.
- **Test_Suite**: The Vitest and fast-check tests in `/tests`.

## Requirements

### Requirement 1: Start screen and stage picker

**User Story:** As a player, I want a start screen where I pick a neighbourhood and press Play, so that I can begin a round on a street map I choose.

#### Acceptance Criteria

1. WHEN the Game loads, THE Game SHALL show the start Screen with the game title, the Stage_Picker and a Play button.
2. THE Stage_Picker SHALL list every Stage in the Stage_Registry by its display name.
3. THE Stage_Registry SHALL contain exactly one Stage in this feature, the built-in Gaslamp Stage built from the cached Gaslamp preset of `maze-core`.
4. THE Stage_Picker SHALL derive its list only from the Stage_Registry, so that a later spec can add a Stage by adding an entry to the Stage_Registry without changing the Stage_Picker code.
5. THE Stage_Picker SHALL preselect the first Stage in the Stage_Registry when the start Screen opens.
6. WHEN the player activates the Play button, THE Game SHALL build the Maze of the selected Stage and SHALL begin a new round on that Stage with the Start_Countdown.
7. THE Game SHALL make the Stage_Picker and the Play button operable by keyboard alone, with a visible focus indicator on the focused control.
8. WHILE the start Screen is shown, THE Game SHALL display the Attribution_Label.
9. IF the Maze of the selected Stage cannot be built, THEN THE Game SHALL stay on the start Screen, SHALL show a message that names the failure, and SHALL write no uncaught error to the console.
10. WHEN a Stage is selected on the Stage_Picker, THE Game SHALL show the stored high score of that Stage on the start Screen.
11. WHEN the player presses Enter or Space on the start Screen, THE Game SHALL begin a new round on the selected Stage with the Start_Countdown, in the same way as for criterion 6.

### Requirement 2: Stage identity and per-neighbourhood high score

**User Story:** As a player, I want each neighbourhood to keep its own high score in my browser, so that I can compete against myself on every street map.

#### Acceptance Criteria

1. THE Game SHALL identify each Stage by the Neighbourhood_ID of its Maze.
2. THE High_Score_Store SHALL keep the high score of each Stage in localStorage under a key derived from the Neighbourhood_ID of the Stage.
3. WHEN a round begins on a Stage, THE High_Score_Store SHALL read the stored high score of the Stage and THE Game SHALL use 0 as the high score if no value is stored.
4. WHEN the score of the current round becomes greater than the high score of the Stage, THE Game SHALL set the high score of the Stage to the score and THE High_Score_Store SHALL write the new high score to localStorage during the same Tick-processing step.
5. WHEN the score passes the high score, THE HUD SHALL show the updated high score on the next rendered frame, so that the HUD high score updates live during play.
6. WHEN the Game is reloaded, THE High_Score_Store SHALL return the high score that was written before the reload for the same Neighbourhood_ID.
7. WHEN two Stages have different Neighbourhood_IDs, THE High_Score_Store SHALL keep their high scores independently, so that a write for one Stage leaves the stored value of the other Stage unchanged.
8. IF a Storage_Failure occurs on a read, THEN THE High_Score_Store SHALL return the in-memory high score of the Stage, or 0 when none exists, and THE Game SHALL continue without an error shown to the player.
9. IF a Storage_Failure occurs on a write, THEN THE High_Score_Store SHALL keep the high score in memory for the rest of the browser session, and THE Game SHALL continue without interrupting play.
10. IF a Storage_Failure occurs, THEN THE High_Score_Store SHALL write no uncaught error to the console and SHALL NOT throw an exception to the Game_Loop.
11. IF the stored value for a Neighbourhood_ID is not a non-negative integer, THEN THE High_Score_Store SHALL treat the high score as 0.
12. WHILE localStorage has failed in the current session, THE High_Score_Store SHALL serve reads of every Stage from the in-memory values, so that a high score written after the failure is returned for the rest of the session.

### Requirement 3: Fixed-timestep loop and determinism

**User Story:** As a developer, I want a fixed-timestep Simulation separate from rendering, so that the game behaves the same on every machine and can be tested without a browser.

#### Acceptance Criteria

1. THE Game_Loop SHALL advance the Simulation in fixed Ticks at a default rate of 60 Hz, independent of the display refresh rate.
2. THE Game_Loop SHALL accumulate elapsed frame time and run as many Ticks as the accumulated time allows, so that the Simulation advances the same number of Ticks per second of real time on a 60 Hz display and on a 144 Hz display.
3. IF a single frame delivers elapsed time greater than 250 ms, THEN THE Game_Loop SHALL clamp the elapsed time of that frame to 250 ms, so that a hidden browser tab does not cause a burst of Ticks.
4. THE Renderer SHALL draw the Game_State once per display frame and SHALL NOT change the Game_State.
5. THE Simulation SHALL be a pure function from the previous Game_State, the Maze and the Input_Events of the Tick to the next Game_State.
6. THE Simulation SHALL read no clock, no storage, no DOM and no network, and SHALL contain no call to `Math.random`, `Date.now`, `new Date` or `performance.now`.
7. WHEN the Simulation runs twice from the same initial Game_State, with the same Maze and the same sequence of Input_Events per Tick, THE Simulation SHALL produce identical Game_States after every Tick.
8. THE Simulation SHALL produce the same results in the Test_Suite, running under Node.js, as in the browser.
9. THE Simulation SHALL NOT mutate the previous Game_State or the Maze that the Simulation receives.
10. THE Simulation SHALL report high-score changes as part of its output or Game_State, so that the Game_Loop performs the localStorage write and the Simulation stays free of I/O.

### Requirement 4: Woody movement along corridors

**User Story:** As a player, I want Woody to run smoothly along the streets at a steady speed, so that the game feels responsive and fair.

#### Acceptance Criteria

1. THE Simulation SHALL represent Woody's location as a Position on the Maze, so that Woody stays on a Corridor or on a Junction in every Tick.
2. WHILE Woody moves, THE Simulation SHALL advance Woody along the Corridor polyline at the constant Woody_Speed, measured as polyline distance in metres per second.
3. THE Simulation SHALL keep Woody's speed equal to the Woody_Speed in every Tick of a round, including Ticks at which Woody passes a Junction.
4. WHEN a round begins, THE Simulation SHALL place Woody at the Puppy_Start Junction.
5. WHEN Woody reaches the end of a Corridor in a Tick, THE Simulation SHALL carry the remaining distance of the Tick into the next Corridor that Woody takes, so that Woody's speed stays constant across Junctions.
6. WHEN Woody reaches a Junction with no buffered Pressed_Direction and at least one outgoing Corridor other than the Corridor Woody arrived on, THE Simulation SHALL send Woody onto the outgoing Corridor whose Corridor_End_Heading deviates least from Woody's current Heading, and WHEN two Corridors tie, THE Simulation SHALL choose the Corridor with the smaller Corridor_ID compared by UTF-16 code unit order.
7. IF Woody reaches a Dead_End Junction with no buffered Pressed_Direction, THEN THE Simulation SHALL stop Woody at the Junction until the next Pressed_Direction that selects a Corridor.
8. WHILE Woody is stopped at a Junction, THE Simulation SHALL take the next Pressed_Direction as soon as it qualifies under Requirement 5.
9. THE Woody_Speed SHALL be chosen in design so that a player who eats every Treat of the Gaslamp Maze needs about 2 to 3 minutes, and the design SHALL record the Woody_Speed formula, the arithmetic and a provisional value computed from the design Bbox of the Gaslamp preset.
10. THE design SHALL state that the provisional Woody_Speed is confirmed once the `maze-core` stats script has run on the fetched Gaslamp preset, and SHALL name the Treat count and the total Corridor length that the stats script supplies for the confirmation.
11. WHEN a Corridor is traversed in either direction, THE Simulation SHALL compute Woody's coordinates by interpolation along the Corridor polyline, so that Woody follows curved Corridors and does not cut corners.
12. WHILE the Screen is anything other than playing, THE Simulation SHALL keep Woody's Position unchanged.

### Requirement 5: Input, buffered turns and reversal

**User Story:** As a player, I want to press a direction ahead of a junction and have Woody take that turn, so that steering feels forgiving and precise.

#### Acceptance Criteria

1. THE Game SHALL accept the arrow keys and the keys W, A, S and D as Pressed_Directions, where W and the up arrow mean up, S and the down arrow mean down, A and the left arrow mean left, and D and the right arrow mean right.
2. WHEN the player presses a Pressed_Direction, THE Input_Buffer SHALL hold that Pressed_Direction until Woody takes it at a Junction or until the player presses a different Pressed_Direction, and the newer Pressed_Direction SHALL replace the older one.
3. WHEN Woody reaches a Junction with a Pressed_Direction in the Input_Buffer, THE Simulation SHALL take the Corridor the Screen_Compass assigns to that Pressed_Direction at that Junction. (Before 2026-12-01: the Corridor with the smallest angle within the Turn_Tolerance; that rule remains when the compass is switched off with `compassNorthScale: null`, and criterion 4 applies to it.)
4. WHEN two or more outgoing Corridors tie for the smallest angle to the Pressed_Direction, THE Simulation SHALL choose the Corridor with the smaller Corridor_ID compared by UTF-16 code unit order.
5. WHEN Woody takes the Pressed_Direction at a Junction, THE Simulation SHALL clear the Input_Buffer.
6. IF Woody reaches a Junction and the Screen_Compass assigns no Corridor to the buffered Pressed_Direction, THEN THE Simulation SHALL keep the Pressed_Direction in the Input_Buffer and SHALL move Woody according to Requirement 4 criterion 6 or 7.
7. WHEN the player presses the Pressed_Direction opposite to Woody's current Heading (with the Screen_Compass: the arrow nearest to straight back as seen on screen; two arrows only on an exact diagonal) while Woody is between two Junctions, THE Simulation SHALL reverse Woody's direction of travel on the same Corridor within the same Tick-processing step, without waiting for a Junction.
8. WHEN Woody reverses, THE Simulation SHALL keep Woody on the same Corridor at the same distance and SHALL clear the Input_Buffer of the reversing Pressed_Direction.
9. WHEN the player presses a Pressed_Direction that is neither opposite to Woody's Heading nor taken at a Junction, THE Simulation SHALL keep Woody's direction of travel until Woody reaches the next Junction.
10. WHEN the player presses and holds a key, THE Game SHALL treat the key repeat events as the same single Pressed_Direction, so that holding a key does not produce additional Input_Events.
11. WHEN the player presses P or Esc during the playing Screen, THE Game SHALL pause the Simulation and show the paused Screen.
12. WHEN the player presses P or Esc during the paused Screen, THE Game SHALL resume the Simulation from the exact Game_State at which the pause began.
13. WHILE the Screen is paused, THE Game_Loop SHALL run no Simulation Ticks, and the Frightened_Timer, the Grace_Period, the Den_Wait and the Replan_Interval SHALL keep their remaining values.
14. WHEN the browser window loses focus during the playing Screen, THE Game SHALL pause the Simulation.
15. THE Game SHALL prevent the default browser action of the arrow keys, Space and Esc while the Game has focus, so that the page does not scroll during play.
16. THE Simulation SHALL define the angle between a Pressed_Direction and a Corridor_End_Heading as the angle in the Local_Plane between the two unit vectors, from 0 to 180 degrees.

### Requirement 6: Treats and scoring

**User Story:** As a player, I want to eat treats as Woody runs past them and see my score rise, so that I get steady feedback while I play.

#### Acceptance Criteria

1. WHEN a round begins, THE Simulation SHALL start with every Treat of the Maze uneaten and the score at 0.
2. WHEN Woody's Position passes or reaches the position of an uneaten Treat on a Corridor during a Tick, THE Simulation SHALL mark the Treat as eaten and SHALL add 10 to the score.
3. THE Simulation SHALL detect a Treat that Woody passes within a single Tick by testing the whole interval Woody travelled during the Tick, so that no Treat is skipped at any Woody_Speed or Tick rate.
4. THE Simulation SHALL award each Treat at most once per stage start.
5. THE Simulation SHALL award points for a Treat to Woody only, and Wolfy SHALL NOT eat Treats.
6. WHEN Woody reverses on a Corridor, THE Simulation SHALL treat Treats between the reversal point and the previous position as already eaten, and SHALL NOT award them again.
7. THE Renderer SHALL stop drawing a Treat after the Simulation marks the Treat as eaten.
8. THE HUD SHALL show the current score as a non-negative integer.

### Requirement 7: Stage clear and restart

**User Story:** As a player, I want a short stage cleared screen after I eat the last treat and then a new run on the same stage, so that I can keep playing and building my score.

#### Acceptance Criteria

1. WHEN Woody eats the last uneaten Treat, THE Simulation SHALL end the playing Screen and SHALL show the stage cleared Screen.
2. WHILE the stage cleared Screen is shown, THE Game SHALL display the message that the stage is cleared, the current score and the Stage name.
3. WHEN the stage cleared Screen has been shown for 3 s, which equals 180 Ticks at 60 Hz, THE Simulation SHALL start the same Stage again without any player action.
4. WHEN the same Stage starts again after a stage clear, THE Simulation SHALL restore every Treat and every Power_Up of the Maze to uneaten and available.
5. WHEN the same Stage starts again after a stage clear, THE Simulation SHALL keep the score and the remaining lives unchanged from the values at the stage clear.
6. WHEN the same Stage starts again after a stage clear, THE Simulation SHALL place Woody at the Puppy_Start, place Wolfy at the Den, end any Frightened_Mode, cancel any Den_Wait and clear the Input_Buffer.
7. WHEN the same Stage starts again after a stage clear, THE Game SHALL play the Start_Countdown before the playing Screen begins.
8. WHILE the stage cleared Screen is shown, THE Simulation SHALL keep Woody's and Wolfy's Positions unchanged and SHALL award no points.
9. WHEN the player presses P or Esc during the stage cleared Screen, THE Game SHALL ignore the key, so that the 3 s auto-continue timing is not interrupted.
10. WHILE the stage cleared Screen is shown, THE Game SHALL ignore every key, so that the player cannot skip the 3 s wait.

### Requirement 8: Power-ups and Frightened Mode

**User Story:** As a player, I want power-ups that let Woody turn the tables on the monster for a short time, so that I get moments of risk and reward.

#### Acceptance Criteria

1. WHEN a round begins, THE Simulation SHALL start with every Power_Up of the Maze available.
2. WHEN Woody's Position reaches a Junction that holds an available Power_Up, THE Simulation SHALL mark the Power_Up as taken and SHALL add 50 to the score.
3. WHEN Woody takes a Power_Up, THE Simulation SHALL set Wolfy to Frightened_Mode and SHALL set the Frightened_Timer to 8 s.
4. WHEN Woody takes a Power_Up while Wolfy is in Frightened_Mode, THE Simulation SHALL restart the Frightened_Timer to 8 s, and the remaining time SHALL NOT stack with the previous remaining time.
5. WHILE the Frightened_Timer is running, THE Simulation SHALL decrease the Frightened_Timer by one Tick duration in each Tick, including Ticks during the Den_Wait.
6. WHEN the Frightened_Timer reaches 0, THE Simulation SHALL end Frightened_Mode and return Wolfy to normal behaviour.
7. WHILE Wolfy is in Frightened_Mode, THE Simulation SHALL move Wolfy away from Woody along Corridors, as specified in Requirement 9, criterion 9.
8. WHILE Wolfy is in Frightened_Mode, THE Simulation SHALL move Wolfy at a speed lower than the normal Wolfy speed, with the value set in design.
9. WHILE Wolfy is in Frightened_Mode, THE Renderer SHALL draw Wolfy in a visibly different frightened style and SHALL show the remaining Frightened_Timer in a form that the player can read, so that the player knows when Frightened_Mode is about to end.
10. THE Simulation SHALL award points for a Power_Up at most once per stage start.
11. WHEN Woody takes the last Power_Up, THE Simulation SHALL apply criteria 2 and 3 in the same way as for any other Power_Up.
12. THE Renderer SHALL stop drawing a Power_Up after the Simulation marks the Power_Up as taken.

### Requirement 9: Wolfy behaviour and movement

**User Story:** As a player, I want one monster that hunts me by the real street layout and is a little slower than me, so that I feel pressure but can always escape with good play.

#### Acceptance Criteria

1. WHEN a round begins, THE Simulation SHALL place Wolfy at the Den Junction.
2. WHILE the Screen is playing and Wolfy is in normal mode, THE Simulation SHALL replan Wolfy's route every Replan_Interval of 1 s by calling the Planner with Wolfy's current Position as the start and Woody's current Position as the target.
3. WHILE the Screen is playing and Wolfy is in normal mode, THE Simulation SHALL move Wolfy along the current Plan at Wolfy's normal speed, equal to the Wolfy_Speed_Ratio multiplied by the Woody_Speed.
4. THE Wolfy_Speed_Ratio SHALL have a default of 0.9 and SHALL be configurable in the Game configuration.
5. THE Simulation SHALL move Wolfy continuously along Corridor polylines between replans, so that Wolfy's Position changes by at most the distance of one Tick of Wolfy's speed in each Tick.
6. WHEN Wolfy reaches the end of its current Plan before the next replan, THE Simulation SHALL keep Wolfy at the final Position of the Plan until the next replan.
7. WHEN Wolfy replans while Wolfy is between two Junctions, THE Simulation SHALL allow the new Plan to start in either direction along the current Corridor, so that Wolfy follows the shortest route from its exact Position.
8. THE Simulation SHALL keep Wolfy on a Corridor or a Junction of the Maze in every Tick.
9. WHILE Wolfy is in Frightened_Mode, THE Simulation SHALL replan Wolfy at the Replan_Interval, SHALL choose at each Junction the outgoing Corridor that leads to the greatest Path_Length from Woody's Position among the outgoing Corridors, and SHALL break ties by the smaller Corridor_ID compared by UTF-16 code unit order, with the exact fleeing rule detailed in design.
10. WHILE the Grace_Period is active, THE Simulation SHALL hold Wolfy at the Den Junction.
11. WHILE Wolfy is in Den_Wait, THE Simulation SHALL hold Wolfy at the Den Junction.
12. THE Simulation SHALL use the Planner of `/planner` for every Wolfy plan and SHALL NOT contain its own pathfinding for Wolfy.
13. THE Simulation SHALL use no randomness in Wolfy's behaviour.

### Requirement 10: Wolfy planner

**User Story:** As a developer, I want Wolfy's route planner to be a pure deterministic function in `/planner`, so that the later MCP server can host the same function and produce identical plans.

#### Acceptance Criteria

1. THE Planner SHALL be a pure function located in `/planner` that takes a Maze, a start Position and a target Position and returns a Plan.
2. THE Planner SHALL return the same Plan for the same Maze, start Position and target Position on every call.
3. THE Planner SHALL perform no I/O, hold no state outside its arguments and return values, and contain no call to `Math.random`, `Date.now`, `new Date` or `performance.now`.
4. THE Planner SHALL return a Plan that consists only of Corridor traversals that exist in the Maze, so that every step of the Plan runs along a Corridor from one of its endpoint Junctions to the other.
5. THE Planner SHALL return a Plan in which consecutive traversals share the Junction at which one traversal ends and the next starts.
6. THE Planner SHALL return a Plan whose length in metres equals the length along Corridors from the start Position to the target Position by the route that the Plan describes, within 0.001 m.
7. THE Planner SHALL return a Plan whose length is the shortest Path_Length along Corridors from the start Position to the target Position.
8. WHEN two or more routes tie for the shortest length, THE Planner SHALL choose the route that is smallest when compared Corridor_ID by Corridor_ID in order of traversal by UTF-16 code unit order, so that the choice does not depend on array order in the Maze.
9. WHEN the start Position and the target Position lie on the same Corridor, THE Planner SHALL consider the direct route along the Corridor and the routes that leave the Corridor through either end, and SHALL return the shortest.
10. WHEN the start Position equals the target Position, THE Planner SHALL return a Plan with zero traversals and a length of 0.
11. WHEN a start or target Position lies between two Junctions, THE Planner SHALL treat either endpoint Junction of that Corridor as a possible exit or entry, with the partial Corridor length counted.
12. IF the start Position or the target Position names a Corridor_ID or a Junction that does not exist in the Maze, THEN THE Planner SHALL return a typed error that names the unresolved reference and SHALL NOT throw an exception.
13. WHEN a Wolfy that follows the Plans of the Planner moves towards a static target in a connected Maze at Wolfy's speed, THE Simulation SHALL bring Wolfy to the target Position in a finite number of Ticks that does not exceed the Plan length divided by the distance per Tick, plus one Tick per replan.
14. THE Planner SHALL NOT mutate the Maze.
15. THE Planner SHALL keep its public input and output types free of dependencies on the DOM, the Canvas and the browser, so that Node.js and the browser can run the same code.

### Requirement 11: Lives, catch and reset

**User Story:** As a player, I want three lives and a fair restart after I am caught, so that a mistake costs me something without ending the game at once.

#### Acceptance Criteria

1. WHEN a round begins, THE Simulation SHALL set the lives to 3.
2. WHEN Wolfy in normal mode catches Woody, THE Simulation SHALL reduce the lives by 1.
3. THE Simulation SHALL define a catch as Woody and Wolfy being at a Path_Length of at most the catch radius from each other, with the catch radius in metres set in design.
4. THE Simulation SHALL test for a catch in every Tick, so that Woody and Wolfy cannot pass through each other when they move in opposite directions on the same Corridor.
5. WHEN a life is lost and at least 1 life remains, THE Simulation SHALL reset Woody to the Puppy_Start Junction, reset Wolfy to the Den Junction, clear the Input_Buffer and start the Grace_Period.
6. WHEN a life is lost, THE Simulation SHALL keep the score, the eaten Treats and the taken Power_Ups unchanged.
7. WHILE the Grace_Period is active, THE Simulation SHALL not catch Woody and SHALL count the Grace_Period down by one Tick duration in each Tick.
8. THE Grace_Period SHALL last 2 s, which equals 120 Ticks at 60 Hz, and SHALL begin when play resumes after the reset.
9. WHEN a life is lost and at least 1 life remains, THE Game SHALL play the Start_Countdown before play resumes.
10. WHEN a life is lost, THE Simulation SHALL end any Frightened_Mode and cancel any Den_Wait.
11. WHEN the lives reach 0, THE Simulation SHALL end the playing Screen and SHALL show the game over Screen.
12. THE HUD SHALL show the number of remaining lives at all times during play.
13. WHILE Wolfy is in Frightened_Mode, THE Simulation SHALL NOT reduce the lives when Wolfy and Woody are within the catch radius.
14. WHILE Wolfy is in Den_Wait, THE Simulation SHALL NOT reduce the lives.

### Requirement 12: Catching Wolfy while frightened

**User Story:** As a player, I want to chase and catch the frightened monster for bonus points, so that a power-up feels like a payoff.

#### Acceptance Criteria

1. WHEN Woody and Wolfy are within the catch radius while Wolfy is in Frightened_Mode, THE Simulation SHALL add 200 to the score.
2. WHEN Woody catches Wolfy in Frightened_Mode, THE Simulation SHALL send Wolfy back to the Den Junction, end Frightened_Mode for Wolfy and start the Den_Wait.
3. THE Den_Wait SHALL last 3 s, which equals 180 Ticks at 60 Hz.
4. WHEN the Den_Wait ends, THE Simulation SHALL release Wolfy from the Den Junction and SHALL resume Wolfy's replanning at the Replan_Interval, in the mode that criterion 5 sets.
5. WHEN Woody takes a Power_Up during Den_Wait, THE Simulation SHALL add the Power_Up points and SHALL set the Frightened_Timer to 8 s, and WHEN Den_Wait ends, THE Simulation SHALL release Wolfy in Frightened_Mode if the Frightened_Timer is still running, otherwise in normal mode.
6. THE Simulation SHALL award the 200-point catch bonus once per catch, so that a single catch scores 200 and never more.
7. WHILE Wolfy is in Den_Wait, THE Renderer SHALL draw Wolfy at the Den in a way that tells the player that Wolfy is waiting.
8. THE Simulation SHALL not catch Woody in the same Tick in which Woody catches Wolfy.

### Requirement 13: Game over

**User Story:** As a player, I want a game over screen that shows my result and lets me go again or choose a different neighbourhood, so that the next round is one keypress away.

#### Acceptance Criteria

1. WHEN the lives reach 0, THE Game SHALL show the game over Screen with the final score, the high score of the current Stage and the Stage name.
2. THE game over Screen SHALL offer a Play again action and a Change neighbourhood action.
3. WHEN the player activates Play again, THE Game SHALL begin a new round on the same Stage with the score at 0, the lives at 3, every Treat and Power_Up restored, and the Start_Countdown played.
4. WHEN the player activates Change neighbourhood, THE Game SHALL show the start Screen with the Stage_Picker.
5. THE Game SHALL make Play again and Change neighbourhood operable by keyboard alone, with a visible focus indicator on the focused action.
6. WHEN the final score is greater than the previous high score of the Stage, THE game over Screen SHALL show a message that a new high score was set.
7. THE game over Screen SHALL show a high score that already includes the final score of the round, so that the shown high score is never lower than the shown final score.
8. WHILE the game over Screen is shown, THE Simulation SHALL keep every Position unchanged.
9. WHILE the game over Screen is shown, THE Game SHALL display the Attribution_Label.

### Requirement 14: Rendering and HUD

**User Story:** As a player, I want a clear, atmospheric view of the maze with a readable HUD, so that I can see the streets, the items and the characters at a glance.

#### Acceptance Criteria

1. THE Renderer SHALL draw on an HTML5 canvas element.
2. THE Renderer SHALL fit the whole Maze, based on its Local_Plane extent, inside the Canvas with a margin, and SHALL keep the aspect ratio of the Maze.
3. WHEN the browser window is resized, THE Renderer SHALL refit the Maze to the new Canvas size without restarting the round.
4. THE Renderer SHALL scale the Canvas drawing buffer by the device pixel ratio, so that lines and sprites are sharp on high-density displays.
5. THE Renderer SHALL draw the background as a deep purple night colour.
6. THE Renderer SHALL draw each Corridor as a dark street along its polyline with a soft glow.
7. THE Renderer SHALL draw each uneaten Treat as a small bone.
8. THE Renderer SHALL draw each available Power_Up as a glowing pumpkin.
9. THE Renderer SHALL draw Woody and Wolfy as simple original vector sprites made with canvas drawing calls, without image files.
10. THE Renderer SHALL draw Woody and Wolfy so that the sprites are distinguishable from each other by shape and by colour.
11. THE HUD SHALL show the score, the high score of the current Stage, the remaining lives and the Stage name.
12. THE Renderer SHALL show the Attribution_Label "© OpenStreetMap contributors" in a corner of the screen at all times, on every Screen, including start, countdown, playing, paused, stage cleared and game over.
13. THE Renderer SHALL draw the Attribution_Label with a text size and contrast that the player can read against the background.
14. THE Renderer SHALL draw all text and sprites with a contrast ratio of at least 4.5 to 1 for text and at least 3 to 1 for the sprites against their background.
15. THE Renderer SHALL NOT use meaning-by-colour-alone for the frightened state of Wolfy, so that the frightened state differs from the normal state in shape or pattern as well as in colour.
16. THE Renderer SHALL animate Woody and Wolfy with positions interpolated between the previous and the current Tick by the fraction of the Tick that has elapsed, so that movement looks smooth at refresh rates above the Tick rate.
17. THE Renderer SHALL NOT use the names or art of any protected character or game, in line with the project IP rules.
18. WHILE the Screen is paused, THE Renderer SHALL draw the paused overlay with text that tells the player how to resume.
19. WHILE the Screen is the countdown, THE Renderer SHALL show the remaining countdown as large readable text.

### Requirement 15: Start countdown and polish

**User Story:** As a player, I want a brief countdown before play starts and a game that runs smoothly without errors, so that the game feels finished.

#### Acceptance Criteria

1. WHEN a round begins, THE Game SHALL play the Start_Countdown before Woody and Wolfy move.
2. WHILE the Start_Countdown is playing, THE Simulation SHALL keep every Position unchanged, SHALL keep the latest Pressed_Direction in the Input_Buffer, and WHEN the Start_Countdown ends, THE Simulation SHALL take the buffered Pressed_Direction as soon as play starts, under Requirement 5.
3. WHEN the Start_Countdown ends, THE Simulation SHALL begin the playing Screen and THE Game SHALL start the Grace_Period if the Start_Countdown followed a life loss or a stage start.
4. THE Game SHALL show the Start_Countdown as the numbers 3, 2 and 1, each for 1 s.
5. THE Game SHALL write no error and no warning to the browser console during a full round, from start Screen through game over.
6. THE Game SHALL reach 60 frames per second on a mid-range laptop during play, and the design SHALL record the check used to verify the frame rate.
7. WHEN a key is pressed that has no function on the current Screen, THE Game SHALL ignore the key without error.

### Requirement 16: Keyboard play and accessibility

**User Story:** As a player who uses a keyboard, I want to play, pause and navigate every screen without a mouse, so that the game is fully playable by keyboard.

#### Acceptance Criteria

1. THE Game SHALL be fully playable by keyboard on desktop, from the start Screen through game over.
2. THE Game SHALL move keyboard focus to the Play button or to the Stage_Picker when the start Screen is shown.
3. THE Game SHALL move keyboard focus to the Play again action when the game over Screen is shown.
4. THE Game SHALL give every interactive control an accessible name.
5. THE Game SHALL announce the stage cleared message and the game over message to assistive technology through a live region, so that a screen reader user is told of the change of Screen.
6. THE Game SHALL provide pause by keyboard through P and Esc, as in Requirement 5.
7. THE Game SHALL NOT require a mouse or a touch screen for any function.

### Requirement 17: Project conventions and delivery

**User Story:** As a maintainer, I want the feature to follow project conventions and run with the documented commands, so that the repository stays consistent and playable.

#### Acceptance Criteria

1. WHEN a developer runs `npm run dev`, THE Game SHALL be served by the Vite development server on localhost and SHALL load the start Screen.
2. WHEN a developer runs `npm test`, THE Test_Suite SHALL run all unit tests and property tests, including the `maze-core` tests, and exit with status zero only if all pass.
3. WHEN a developer runs `npm run test:prop`, THE Test_Suite SHALL run only the property tests.
4. THE Game SHALL be located in `/game`, THE Planner in `/planner` and THE Test_Suite in `/tests`, mirroring the `/game` and `/planner` folder structure.
5. THE game-loop feature SHALL contain no source file longer than approximately 300 lines and SHALL use one module per concern.
6. THE game-loop feature SHALL keep Simulation and Planner logic as pure functions and SHALL keep rendering, input capture, storage and timing at the edges.
7. THE game-loop feature SHALL pin every new dependency to an exact version, without `^`, `~` or version ranges, and SHALL commit the lock file.
8. THE game-loop feature SHALL use project-local tools through `npx` or npm scripts and SHALL require no global install.
9. THE game-loop feature SHALL leave the `maze-core` requirements, design, tasks and source unchanged.
10. THE game-loop feature SHALL use no names, art or audio protected by the project IP rules in code, assets, user interface text or documentation.
11. THE Game SHALL make no network request during play, so that the Gaslamp Maze comes from the cached preset only.
12. THE Game SHALL keep the "© OpenStreetMap contributors" attribution in the README, as the IP rules require, and SHALL list any code that existed before this feature beyond frameworks, libraries and starter templates.

### Requirement 18: Test coverage

**User Story:** As a developer, I want every gameplay rule covered by a test, so that regressions are caught automatically and the quality bar is met.

#### Acceptance Criteria

1. THE Test_Suite SHALL contain tests that Woody's Position stays on a Corridor or a Junction in every Tick of a long input sequence, for the Gaslamp Maze and for synthetic Mazes.
2. THE Test_Suite SHALL contain tests for the junction turn choice that cover a turn within 60 degrees, a Pressed_Direction with no Corridor within 60 degrees, a tie between two Corridors, and a Junction with no buffered Pressed_Direction.
3. THE Test_Suite SHALL contain a test that pressing the opposite direction in mid-Corridor reverses Woody within the same Tick-processing step.
4. THE Test_Suite SHALL contain tests that Treat collection adds 10 per Treat, that Power_Up collection adds 50, and that no Treat or Power_Up is awarded twice.
5. THE Test_Suite SHALL contain a test that eating the last Treat leads to the stage cleared Screen, and that after 3 s the same Stage restarts with the score and lives kept and every Treat and Power_Up restored.
6. THE Test_Suite SHALL contain tests that a catch in normal mode reduces the lives by 1, resets Woody and Wolfy and starts the 2 s Grace_Period, and that the third lost life leads to the game over Screen.
7. THE Test_Suite SHALL contain tests for Frightened_Mode that cover the 8 s duration, the restart of the Frightened_Timer to 8 s on a second Power_Up without stacking, the 200-point catch, the return to the Den and the resume after 3 s.
8. THE Test_Suite SHALL contain tests for the High_Score_Store that cover a read with no stored value, a write and a read after a simulated reload, independence between two Neighbourhood_IDs, and Storage_Failure on read and on write, including localStorage that is unavailable.
9. THE Test_Suite SHALL contain a test that the HUD high score updates during play when the score passes the stored high score.
10. THE Test_Suite SHALL contain tests that the Planner is deterministic, that every Plan runs along Corridors that exist in the Maze with consecutive traversals sharing a Junction, and that the Plan length equals the shortest Path_Length.
11. THE Test_Suite SHALL contain a test that Wolfy, following the Planner, reaches a static target Position in a connected Maze.
12. THE Test_Suite SHALL contain a fast-check property that the same Maze and the same sequence of Input_Events produce the same Game_State after every Tick.
13. THE Test_Suite SHALL contain a fast-check property that the Planner returns a valid Plan for every pair of Positions in synthetic Mazes.
14. THE Test_Suite SHALL run each fast-check property for at least 100 cases and, IF a property fails, SHALL report the test name, the shrunk counterexample and the fast-check seed.
15. THE Test_Suite SHALL run the Simulation tests without a browser and without a network request.
16. THE Test_Suite SHALL contain a test that the Simulation and the Planner source files contain no call to `Math.random`, `Date.now`, `new Date` or `performance.now`.
17. THE Test_Suite SHALL contain a test that the Attribution_Label is part of every Screen that the Renderer draws.

## Assumptions

1. Settled: The Maze does not store the unit Heading of a Corridor at each of its ends. The Game derives the Corridor_End_Heading from the first and last polyline segments of the Corridor, as defined in the Glossary. Corridors that start and end at the same Junction yield two different Corridor_End_Headings for the same Junction. No `maze-core` change is needed.
2. Settled: The Maze does not provide a lookup from a Junction to the Corridors that touch the Junction. The Game builds the Junction-to-Corridor lookup from the Maze's Corridor list when a round loads, without changing the Maze. No `maze-core` change is needed.
3. A Corridor from a Junction to itself, as `maze-core` allows, counts as two outgoing Corridors at that Junction, one for each end.
4. After a stage clear the Power_Ups are restored together with the Treats, because the input note says the same Stage restarts and the player has no other source of Power_Ups.
5. The start Screen and every other Screen are shown on one Canvas and one HTML shell. The HTML shell holds the focusable controls, so that the controls are accessible by keyboard.
6. When Woody has no buffered Pressed_Direction at a Junction, Woody continues forward through the outgoing Corridor with the least deviation. The input note does not define this case, and this behaviour is the usual maze-chase convention.
7. A catch while Wolfy is in Frightened_Mode ends Frightened_Mode for Wolfy, which follows from the input note's statement that Wolfy returns to the Den and resumes after 3 s.
8. The input note marks no item as "for Forest". All decisions in the note are accepted by Forest and are carried into the requirements unchanged.
9. The Maze is read-only to the Game, and the Gaslamp Maze is built once per round start from the cached preset with a fixed Seed chosen in design. The Seed has no effect on the Maze, as `maze-core` states.

10. The Gaslamp preset is not fetched yet. Design computes a provisional Woody_Speed from the design Bbox, and the value is confirmed once the `maze-core` stats script has run on the fetched preset (Requirement 4, criteria 9 and 10).
11. The stage cleared wait of 3 s cannot be skipped by the player (Requirement 7, criterion 10).
12. Enter and Space start the game from the start Screen with the selected Stage (Requirement 1, criterion 11).

## Open Questions

These items are design values only. Design sets them and records the calculation.

1. Woody_Speed: the formula and the provisional value from the design Bbox, confirmed after the `maze-core` stats script runs.
2. The catch radius in metres.
3. Wolfy's speed in Frightened_Mode.

1. Items marked for Forest in the input note: the note marks none. Forest to confirm that nothing else is waiting for his decision.
2. Woody's exact speed and its calculation are left to design, so that the Gaslamp Maze takes about 2 to 3 minutes to clear. Design records the value, the total Treat count, the total Corridor length and the arithmetic.
3. Sound: resolved. Sound of any kind is out of scope for this feature (see Out of Scope).
4. Enter and Space start the game from the start Screen: resolved in Requirement 1, criterion 11.
5. Interface gap: the Maze has no per-Corridor-end unit Heading for the 60-degree turn rule. Assumption 1 derives the Heading from the polyline. Forest to confirm the derivation or ask for a `maze-core` change in a separate spec.
6. Interface gap: the Maze has no Corridor-by-Junction lookup. Assumption 2 builds the lookup in the Game. Forest to confirm or ask for a `maze-core` change in a separate spec.
7. Length of the Start_Countdown, catch radius and Wolfy's frightened speed are design values. Forest may want to set them in review of the design.
8. Should a Power_Up taken during Den_Wait apply Frightened_Mode to Wolfy after release? Requirement 12, criterion 5 leaves the exact rule to design. Forest to decide the intended behaviour.
9. Stage cleared skip: resolved. The wait is automatic and keys are ignored (Requirement 7, criterion 10).

## Out of Scope

- The MCP server and any call from the Game to an MCP server.
- The other three monsters (Drac, Mummie, Franky) and any second monster.
- Typed addresses and any Stage other than the built-in Gaslamp Stage.
- Final art.
- Sound of any kind, including sound effects, music and a sound on/off control.
- Hosting and deployment.
- Touch controls and mobile layouts.
- Changes to `maze-core`, including new Maze fields or lookups.
- Calls to the Overpass or Nominatim APIs at play time.
- Taunt lines and any LLM use in the game loop.
- Level progression beyond restarting the same Stage, such as speed increases between stages.
- Cloud or server-side storage of high scores.
