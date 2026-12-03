# Project Review — Task List (2026-12-02)

A broad review of the codebase (15k lines, ~110 files) plus a play-through in the browser
(Hangar → Event → Star Map → Combat → Ship Overview). This file is the work queue that came
out of it. Each task is written so that one agent can take it on its own.

**How to use this list**

- Work packages are grouped into phases. **Phase 1** tasks are independent of each other.
  **Phase 2** reshapes the files that almost every feature touches today (`main.ts`,
  `RenderSystem.ts`), so run its tasks one after another, not in parallel.
  **Phase 3** (UI) assumes Phase 2 is done.
- Every task lists the files it touches. Two tasks that share a file must not run at the same time.
- "Done when" is the acceptance check. Run `npx tsc --noEmit` and `npm test` for every task.
- Mark a task done by changing `[ ]` to `[x]` and adding the commit hash.
- Design or mechanics question with no clear answer? Do it the way the original game does
  (its mechanics, not its names or content) and note that in the task.

---

## Phase 1 — Bug fixes (independent, low risk)

### [x] P1-1 Clamp delta time once, centrally — 0b40f0d
- **Problem:** Only 4 of 15 time-driven systems clamp `Time.deltaTime`. When the browser tab
  was in the background, the next frame carries e.g. 60 s: the FTL drive fills instantly, crew
  can suffocate in one frame, shields jump to full.
- **Files:** `src/engine/Time.ts`, test in `tests/engine/`.
- **Fix:** Clamp inside `Time.tick()` (`MAX_DELTA = 0.1` s). The local clamps in the systems become redundant; they can stay.
- **Done when:** A unit test shows `tick(now, now - 60000)` yields `deltaTime === 0.1`.

### [x] P1-2 Input consumption: one click, one receiver — 0b40f0d
- **Problem:** Door, Targeting, Selection, Power and Movement systems all read the same click
  in the same frame. The tutorial modal is drawn at the end of the frame, so clicking
  "UNDERSTOOD" (or a weapon box, or the power panel) also deselects the crew.
- **Files:** `src/engine/IInput.ts`, `src/engine/Input.ts`, `src/game/systems/TutorialSystem.ts`,
  `TargetingSystem.ts`, `PowerSystem.ts`, `DoorSystem.ts`, `src/main.ts` (system order).
- **Fix:** `IInput.consumeMouse(button)`: after it, `isMouseJustPressed(button)` returns false for
  the rest of the frame. HUD systems run before world-click systems and consume the clicks they
  handle. An open tutorial modal handles its button first and swallows every click.
- **Done when:** With crew selected, clicking a weapon box, the power panel, or "UNDERSTOOD" keeps the crew selected.

### [x] P1-3 Star map drawn as a backdrop must not react to clicks — 0b40f0d
- **Problem:** STORE and UPGRADE (ship overview) call `mapSystem.drawStarMap` as a background
  with no-op callbacks, but `drawStarMap` still handles node clicks. *Reproduced:* one click into an
  empty area of the Ship Overview jumped the ship (fuel 26 → 25) and skipped the encounter.
- **Files:** `src/game/systems/MapSystem.ts`, `src/main.ts`.
- **Fix:** An `interactive: false` option. With it, the map renders only (no tooltips, no clicks).
- **Done when:** Clicking anywhere in the Store/Ship Overview never changes fuel or the current node.

### [x] P1-4 Jumping requires fuel — 0b40f0d
- **Problem:** `deductFuel` does `Math.max(0, fuel - 1)`. Nothing checks for fuel before the jump, so jumps at 0 fuel are free.
- **Files:** `src/game/systems/MapSystem.ts`.
- **Fix:** At 0 fuel, nodes are not jumpable. Show an "OUT OF FUEL" banner with a WAIT button.
  WAIT advances the rebel fleet and triggers a random event, or rebel combat if the fleet has
  reached the current beacon. This is close to FTL's "wait for help".
- **Done when:** At 0 fuel a node click does nothing and WAIT is the only way on.

### [x] P1-5 Crew-wipe win/lose conditions never fire — 0b40f0d
- **Problem:** Dead crew is removed with `destroyEntity` (`CrewSystem`, `ProjectileSystem`), but
  `VictorySystem` counts *existing* crew with `health <= 0`. After the removal the count is 0, so
  neither "enemy crew killed → victory" nor "all own crew dead → game over" can ever trigger.
- **Files:** `src/game/systems/VictorySystem.ts`, test in `tests/game/`.
- **Fix:** Count living crew. Enemy crew-kill victory only if the enemy had crew at some point
  during this fight (automated ships start with none).
- **Done when:** Unit tests cover: enemy crew all removed → VICTORY (crew kill); player crew all removed → GAME_OVER; crewless enemy → no victory.

### [x] P1-6 Teleported crew counts as enemy crew — 0b40f0d
- **Problem:** `TeleportSystem` re-parents `Owner` to the enemy ship. Boarders then count as
  enemy crew (blocking the crew-kill victory they are fighting for) and no longer count as player
  crew. After a crew-kill victory they are deleted with the enemy ship. In FTL they come back in
  that case; they are only lost when the ship explodes or you jump away.
- **Files:** new `src/game/components/BoarderComponent.ts`, `TeleportSystem.ts`, `VictorySystem.ts`.
- **Fix:** `Owner` keeps meaning "the ship I am standing on". A new `Boarder { homeShip }`
  component marks allegiance. Victory checks use allegiance. On a crew-kill victory, boarders
  return to their home ship.
- **Done when:** Unit test: player boarder on enemy ship does not prevent crew-kill victory and is back on the player ship after `destroyEnemyShip`.
- **Known limitation (unchanged):** Boarders cannot be controlled on the enemy ship (no pathfinder for it).

### [x] P1-7 Projectiles outlive the fight — 0b40f0d
- **Problem:** Projectiles have no `Owner`, so `destroyEnemyShip` does not remove them. Enemy
  shots still in flight at victory hit the player at the start of the next fight.
- **Files:** `src/game/systems/VictorySystem.ts`.
- **Fix:** `destroyEnemyShip` also removes all `Projectile` and `Explosion` entities.
- **Done when:** Unit test: projectiles are gone after `destroyEnemyShip`.

### [x] P1-8 Sharp rendering on HiDPI/Retina screens — 0b40f0d
- **Problem:** The canvas ignores `devicePixelRatio`; on a Retina Mac every line and glyph is upscaled and blurry.
- **Files:** `src/engine/Renderer.ts`, `src/main.ts`.
- **Fix:** Back-buffer = CSS size × DPR, `ctx.setTransform(dpr…)`, re-applied on resize.
  `getCanvasSize()` keeps returning CSS pixels, so no system changes.
- **Done when:** Text is crisp at DPR 2; layout is unchanged.

### Found and fixed along the way
- `DoorSystem` toggled enemy doors too → only doors of the player's ship react.
- `EnemyAISystem` gave orders to player boarders and counted them as manning enemy rooms → boarders skipped.
- `RepairSystem` let player boarders repair the enemy ship → boarders skipped.
- `TeleportSystem` dropped every boarder on the same room centre → random tile per room.
- Out of fuel: map shows an "OUT OF FUEL" panel with a WAIT button (fleet advances, then rebel fight or random event) instead of a dead end.

### [x] P1-9 Layout breaks on window resize — 0b40f0d
- **Problem:** The enemy spawn position is computed once at startup and assumes a 3×2 ship
  (`main.ts`). The HUD layout constants (250/50/120 px) exist three times (`main.ts` twice,
  `RenderSystem.ts`). Ship entities store absolute pixel positions, so a resize leaves them in place.
- **Files:** `src/main.ts`, `src/game/systems/RenderSystem.ts`, `ShipFactory.ts`.
- **Fix:** One layout module exports the HUD sizes. Compute spawn positions from the real ship
  bounds. On resize, shift all entities of a ship by the delta of its anchor.
- **Done when:** Resizing the window during combat keeps both ships centred in their halves.
- **Done:** `src/game/logic/CombatLayout.ts` (HUD sizes, safe zone, ship origin) is used by
  `main.ts`, `RenderSystem` and `PowerSystem`. `ShipLayoutSystem` runs every frame and moves
  rooms, doors, crew and incoming projectile aim points by the anchor delta (tests in
  `tests/game/ShipLayoutSystem.test.ts`). Side effect: ships sit 5 px lower, because `main.ts`
  used 120 px for the bottom HUD while the HUD is 110 px.

### [x] P1-10 Small correctness items — 0b40f0d
- Combat tutorial names Kestrel weapons literally (`weapon_burst_laser_2`, `weapon_artemis_missile` in `main.ts`) → derive from the equipped weapons.
- Ship Overview tutorial says "Buy upgrades here", the screen header says "upgrades available in stores" (`main.ts` `tut_upgrades`).
- Tutorial texts repeat their type ("WARNING: WARNING: …") — the badge already shows it.
- Two `as`-casts left against the ARCHITECTURE rule: `main.ts` (Room), `UpgradeSystem.ts` (Owner). (`VictorySystem.ts` and `TeleportSystem.ts` fixed with P1-5/P1-6.)
- Game Over restarts with `window.location.reload()` → return to HANGAR and reset state instead.
- Player drones are never recalled after a fight; decide on FTL behaviour (recall on jump) and implement.
- **Done:** weapon names/anchors come from the equipped weapons (steps that need a laser and a
  missile are skipped otherwise); prefixes removed; Ship Overview text says upgrades are bought at
  Stores; casts replaced by typed `getComponent<T>` / typed literals (also two more in
  `UpgradeSystem`); Restart returns to the HANGAR and `startNewRun` clears the old enemy ship,
  drones, map and run-scoped tutorial state; `DroneControlSystem.recallPlayerDrones` runs on every
  jump (victory, FTL escape, next fight) and re-enables deployment (FTL: each deployment costs a part).

### [x] P1-11 Multi-shot weapons fire a single projectile (found during P2-4) — 5166cbe
- `WeaponTemplate.projectiles` (e.g. `burst_laser_2: 3`) is never read; `CombatSystem` spawns one
  projectile per volley. With a 12 s cooldown against ~2 s shield recharge, the starting Burst Laser
  can never get through even one shield layer: in a browser test (before and after P2-4) neither
  ship took hull damage in 30 s of combat.
- Fix: spawn `projectiles` shots per volley (small time/offset spread), each checked against shields.
- Related, check while there: an enemy ship without an OXYGEN room (`rebel_a`) slowly suffocates its
  own crew, so fights end in "crew eliminated" without a single hit.
- **Done:** `CombatSystem.fireWeapon` spawns `tpl.projectiles` shots per volley (missile cost stays
  per volley); `logic/VolleyMath.volleyStartPoints` lines them up 40 px apart so they reach the
  shields one after another. Browser check: the starting Burst Laser now takes the enemy from 10 to
  ~4 hull in 30 s. Also: hull values became fractional through fire damage and were shown raw
  ("4.0001/10"); displays now round up. The O2 question is split out as P1-12.
  Tests: `tests/game/CombatSystem.test.ts` (first system test with a stubbed `fetch` for the weapon
  data), `tests/game/VolleyMath.test.ts`.

### [x] P1-12 Enemy crews suffocate on ships without an OXYGEN room — c0643f2
- `rebel_a` (the standard enemy) has only SHIELDS, WEAPONS, ENGINES. `OxygenSystem` decays O2 in
  every room of a ship whose OXYGEN system is missing or unpowered, so the enemy crew dies by itself
  and fights end in "Enemy crew eliminated" without the player doing anything.
- Options: (a) give every crewed enemy template an OXYGEN room (data, plus `EnemyScaler` layout);
  (b) ships without an OXYGEN system keep their atmosphere (no O2 simulation), only an unpowered or
  damaged OXYGEN system drains it. FTL-like is (a); (b) is the smaller change.
- **Done (a), following the standing rule "when unsure: like the original":** every crewed ship
  template has an OXYGEN room (1×2, appended with a door) and an OXYGEN system; enemy reactors were
  raised so every system stays powered. `EnemyScaler.addSystemRoom` now also adds a door (injected
  DRONE_CONTROL/CLOAKING rooms were unreachable) and picks a free room id. Removed three unused ship
  entries in an old, incompatible schema (`engi_cruiser_a`, `mantis_cruiser_a`,
  `rebel_flagship_phase_1`). Tests: `tests/game/ShipTemplates.test.ts` (schema, O2 for crewed ships,
  all rooms reachable, enemy reactor covers its systems) and `tests/game/EnemyScaler.test.ts`.
  Browser: enemy O2 stays at 100 % and its crew alive for 40 s.

### [x] P1-13 No way to upgrade systems or the reactor (found during P2-3) — 433f2fe
- There is no upgrade path in the game: `maxCapacity` / `totalPower` are never raised. The Ship
  Overview header and the `tut_upgrades` tutorial point to Stores, but stores only sell resources,
  weapons and new systems. Scrap has nothing to buy beyond that, and enemies scale every sector.
- Like the original: the Ship screen buys system levels and reactor power with scrap at any time
  outside a fight; each level has its own price from the system data, and a level only adds
  capacity, not power (the reactor is upgraded separately).
- **Done:** price lists in `data/SystemUpgrades.ts` (main systems to level 8, subsystems and
  special systems to 3; reactor bars from 30 scrap, +5 every 5 bars, cap 25). `logic/ShipUpgrades`
  (`systemUpgradeCost`, `upgradeSystem`, `reactorUpgradeCost`, `upgradeReactor`; tested): a level
  adds one bar of capacity and keeps damage bars, a reactor bar arrives as free power. Ship
  Overview shows `level` (not the damaged capacity), an upgrade button with its price (MAX at the
  top) and the scrap balance; header and `tut_upgrades` text updated. Open: the original also
  allows upgrading during a fight; here the Ship Overview is only reachable from the star map.

### [x] P1-14 System levels beyond 1 do nothing for most systems (found during P2-6) — 4694082
- Only SHIELDS, ENGINES and WEAPONS use their power; OXYGEN, MEDBAY, CLOAKING, TELEPORTER and
  DRONE_CONTROL only check "powered at all", so the upgrades from P1-13 are wasted scrap there.
- Like the original, power should scale the effect: O2 refill rate, medbay heal rate, cloak
  duration, teleporter recharge, and the drone power budget.
- **Done:** `logic/SystemPower.systemPower(world, ship, type)` (power + Zoltan bonus) replaces six
  copied helpers. O2 regen = 8 %/s per bar; medbay heal = 5 HP/s per bar; cloak lasts 5 s per bar;
  the teleporter recharges 20 / 14 / 9 s at 1 / 2 / 3 bars (`TeleporterComponent`, created on first
  use; status in the top bar) and only charges while powered; drones share DRONE_CONTROL power by
  their schematic's `powerCost` (1 bar runs the repair drone, 3 bars combat + repair). Tests:
  `SystemLevels.test.ts` (with the P2-6 fixture), `tests/game/InputStub.ts` for key input.

### [x] P1-15 Manning and evasion deviate from the original (found during P2-6) — b6413b7
- `ManningSystem`: crew with skill 0 give no bonus (the original gives every manning crew a base
  bonus that grows with skill); manning ignores whether the system is powered; only the player
  ship is manned, enemy crews never get manning bonuses.
- Evasion needs no pilot: with PILOTING unmanned the ship still dodges (the original: no pilot →
  no evasion, unless the autopilot level of PILOTING allows a reduced value).
- **Done:** `logic/StationManning.stationSkill(world, ship, station)` decides who mans PILOTING,
  ENGINES or WEAPONS: idle crew of that ship in the powered room (not walking, not boarders), best
  skill counts. `EvasionSystem` now computes all evasion: engine table 5/10/15/20/25/28/31/35 %,
  +5/7/10 % per manned PILOTING / ENGINES by skill, PILOTING or ENGINES unpowered → 0, no pilot → 0
  (autopilot keeps 50 % at level 2, 80 % at level 3). `ManningSystem` gives every ship's weapons
  ×1.10/1.15/1.20 when WEAPONS is manned; the automated reloader now multiplies on top instead of
  `max()`. `FtlDriveSystem` uses the same rule and needs PILOTING powered. Enemy crew AI: repair an
  empty damaged room first, crew at a station stay, the rest fill PILOTING → ENGINES → WEAPONS
  (it used to pull the gunner away to ENGINES). Shields manning is missing: crew have no shields
  skill. Tests: `Manning.test.ts`, `FtlDriveSystem.test.ts`.

### [x] P1-16 Enemy ships have no PILOTING room (found during P1-15) — fad8613
- None of the seven enemy templates in `data/ships.json` has a PILOTING system; in the original
  every ship has one. Until they do, `EvasionSystem` lets ships without a PILOTING room fly
  themselves (full evasion, no pilot bonus). Add PILOTING rooms (and a crew member for crewed
  ships) to the templates, then drop that exception; `ShipTemplates.test.ts` should require it.
- **Done:** every enemy template has a 1×2 PILOTING room (level 1) at its nose (left; the other
  rooms moved one tile right), a door to it and +1 reactor power. Crewed enemies start with a
  pilot (piloting 1) in it; the two drone ships carry `"automated": true` (ShipTemplate →
  `ShipComponent.automated`) and fly without a pilot, but still need PILOTING powered. A ship
  without PILOTING no longer dodges. `ShipTemplates.test.ts` requires PILOTING on every ship and
  crew or the automated flag; `Manning.test.ts` covers both cases.

### [x] P1-17 System damage is booked in two different ways (found during P2-6) — 1ba9966
- Only projectiles and beams lower `maxCapacity` (and refund power above it) when they add
  `damageAmount`. Fire (`OxygenSystem`), solar flares (`HazardSystem`) and event damage
  (`RewardApplier`) only raise `damageAmount`: the system keeps full power, yet `RepairSystem`
  later raises `maxCapacity` again when that "damage" is repaired. Repair also gave a bar back as
  soon as the damage dropped below a whole number (2.0 → 1.99), not when the bar was repaired.
- Ion damage is added to `damageAmount` too, so crew repair it and the repair restores capacity
  that was never lost. In the original ion damage locks power bars for a time, decays by itself
  and cannot be repaired.
- Fix: one helper (e.g. `logic/SystemDamage.damageSystem`) for physical damage that every
  source uses; ion as its own timed lock.
- **Done:** `logic/SystemDamage`: `damageSystem`, `repairSystem`, `ionizeSystem`, `decayIon`,
  `syncCapacity` (maxCapacity = level − started damage points − ion bars; power above it returns
  to the reactor). Every source uses it: projectiles, beams, fire (whole bars, one per 2 s),
  solar flares, events, crew repair, repair drones. Ion: `SystemComponent.ionDamage/ionTimer`,
  one bar comes back every 5 s (a new hit restarts the timer) in the new `IonSystem`; crew do
  not repair it; the power panel shows ion bars in blue. Test: `SystemDamage.test.ts`.

### [x] P1-18 Ion storm slows weapons instead of halving the reactor (found during P2-6) — d5e3df5
- `HazardSystem.tickIonStorm` caps the player's weapon charge rate at 50 %. In the original an
  ion storm halves the reactor power of both ships for the whole fight, so the player has to
  choose which systems stay powered.
- Needs a reactor-side limit (e.g. bars locked in `ReactorComponent`, shown in the power panel,
  respected by `allocatePower` and the enemy's power setup) instead of the weapon penalty.
- **Done:** `ReactorComponent.stormLocked`; `logic/IonStorm.applyIonStorm(world, ship, active)`
  locks floor(total / 2) bars, taking free power first and then system power (teleporter …
  weapons, engines, piloting, shields, oxygen last), and frees them when the ship is no longer
  at a storm beacon. HazardSystem applies it to both ships every combat frame, `jumpTo` after
  every jump. The power panel shows locked bars in blue. Test: `HazardSystem.test.ts`.

### [x] P1-19 Crew walk through walls; boarders cannot be ordered (found during P2-6) — 9761404
- The only `Pathfinder` was built from the player's template at run start. Enemy crew got one
  straight waypoint from `EnemyAISystem.sendCrewTo` and walked through walls; door states of both
  ships were merged by roomId (ids collide between ships); and any two adjacent rooms with a door
  counted as connected along the whole wall, not only at the door tile.
- Our boarders on the enemy ship could be neither selected nor ordered (selection and right-click
  only knew the player ship). In the original you command boarding parties like your crew.
- **Done:** `Pathfinder` takes rooms and door tiles (`PathRoom`, `PathDoor`); crossing into
  another room needs a door at that tile, airlocks are never walkable. `logic/ShipPaths`
  (`shipOrigin`, `tileAt`, `shipPathfinder`, `findCrewPath`) builds it from a ship's Room and
  Door components on demand. `MovementSystem` right-click works on whichever ship was clicked and
  orders our selected crew standing there; `SelectionSystem` selects our boarders
  (`ShipQueries.crewFaction`); enemy crew AI walks real paths. No pathfinder is injected any
  more (GameSystems, RunSetup). Test: `MovementSystem.test.ts`; `InputStub` can click.

### [x] P1-20 Sub-systems draw reactor power (found in REVIEW_EXTENDED_ANALYSIS.md, E1) — 976a959
- PILOTING (and SENSORS/DOORS, if a ship has them) took a reactor bar at spawn. Once it was
  damaged or ionized, the power panel could not power it again, so autopilot and dodge were lost
  for the rest of the fight. In the original, sub-systems draw no reactor power: their power is
  their intact bars.
- P1-16 had given 7 enemy templates one extra reactor bar to pay for PILOTING.
- **Done:** `SystemPower.isSubsystem`/`SUBSYSTEM_TYPES`. `syncCapacity` sets a sub-system's power
  to its maxCapacity (repair, ion decay and upgrades bring it back); spawn powers them without
  the reactor. Power requests, Zoltans and ion storms leave them alone. Evasion and FTL autopilot
  use intact PILOTING bars. The P1-16 reactor bars were taken back out of ships.json.
  Test: `Subsystems.test.ts`.

### [x] P1-21 Enemy never re-powers its systems (found in REVIEW_EXTENDED_ANALYSIS.md, E2) — 976a959
- Power returned to the enemy reactor (after damage, ion, ion storm) stayed there. A repaired
  enemy shield stayed off for the rest of the fight.
- **Done:** `logic/ShipPowerPlan` (`POWER_PRIORITY`, `fillByPriority`, `repowerShip`);
  `ShipFactory` uses it at spawn, `EnemyAISystem` calls `repowerShip` every frame before
  powering weapons. Test: `Subsystems.test.ts`.

### [x] P1-22 Sector 8 has no exit: softlock at the end of the run (found in REVIEW_EXTENDED_ANALYSIS.md, E3) — 10cda07
- `SectorGenerator` builds level 8 with `nextNodeIds: []`; `StarMapScene` sends the EXIT beacon
  to `SECTOR_MAP_SELECTION` unconditionally. There is no final fight and no victory screen.
- Fix as in the original: the last sector's exit leads to a final boss fight; beating it ends
  the run with a victory screen.
- **Done:** `logic/FinalBattle` (`FLAGSHIP_ID`, `isFinalSector` = the star map's sector is the
  BOSS sector). Its exit beacon is labelled FLAGSHIP and `jumpTo` returns a fight against the new
  `rebel_flagship` template (6 rooms, 4 crew, scaled like every enemy). Destroying it or killing
  its crew returns the new state `RUN_WON` from `VictorySystem`; `GameOverScene` shows the
  won/lost variant. Still simpler than the original: one phase, no fleet chase across the
  map. Test: `FinalBattle.test.ts`.

### [x] P1-23 Store sells systems that cannot be installed (found in REVIEW_EXTENDED_ANALYSIS.md, E4 + E11) — d7fa924
- kestrel_a (7 rooms) and slug_cruiser (5 rooms) have no empty rooms, so every system purchase
  returns NO_ROOM. `installSystem` never sets `room.system` and adds no ShieldComponent.
- Fix as in the original: every ship has rooms for the systems it lacks; an installed system is
  fully set up (room link, components such as Shield/Cloak) at level 1, unpowered.
- **Done:** `Room.system` is the room's system slot; the system is installed only if the
  template lists it. kestrel_a got TELEPORTER and DRONE_CONTROL rooms, slug_cruiser MEDBAY,
  TELEPORTER, CLOAKING and DRONE_CONTROL. `StorePurchase.findSystemSlot` finds the empty slot;
  a bought system goes there at level 1, unpowered, with its ship-level state
  (`ShipParts.attachSystemParts`: Shield, Cloak; also used at spawn). The store only offers
  systems with a free slot; `EnemyScaler` installs into an existing slot. Empty slots are drawn
  as plain rooms. The Hangar preview now fits the whole hull (`ShipIconRenderer.iconExtent`) and
  the stats flow in rows, so the bigger Kestrel fits the panel.
  Test: `StoreAndLoadout.test.ts`, `ShipTemplates.test.ts` (a slot for every store system).

### [x] P1-24 Event data does not match the schema; random events come from the whole file (found in REVIEW_EXTENDED_ANALYSIS.md, E5 + E8) — 29735f1
- events.json uses fields the code never reads: root `triggerCombatWithShipId` (8),
  `nextEvent` (18), `setFlags` (7), `reward.droneParts` (7), `reward.weapons` (2),
  `triggersMap` (11). Those choices do nothing.
- `EventDeck.stageRandomEvent` draws from all 162 events, including story beats, finales,
  sub-events and the debug event `story_test_jump2`.
- Fix: one schema (code + data agree), a data test that rejects unknown fields and dangling ids,
  and a pool of only stand-alone events.
- **Done:** Schema: `setFlags: string[]` (replaces the unused `setFlag`), `reward.droneParts`,
  `reward.randomWeapon`; a reward no longer swallows `nextEventId` (the follow-up is shown
  after the reward). Data: `nextEvent` → `nextEventId`, root `triggerCombatWithShipId` moved
  into the plain choices (blue options still avoid the fight), `triggersMap` removed (a choice
  without an outcome already returns to the map), `story_test_jump2` deleted.
  `stageRandomEvent` draws from the sector's `eventPool`; the pools in sectors.json named 15
  events that did not exist and now list the 23 stand-alone events by theme. The event screen
  previews drone parts and random weapons. Test: `EventData.test.ts` (schema keys, ids, ships,
  weapons, chances, pools only stand-alone), `EventChoices.test.ts`, `RewardApplier.test.ts`.

### [x] P1-25 WebGL contexts leak (found in REVIEW_EXTENDED_ANALYSIS.md, E6) — 37e7ac0
- Background, Planet and Ship generators create a WebGL2 context per image and never release it;
  the Hangar regenerates its background on every resize frame. Browsers keep ~16 contexts and
  then drop the oldest, so ships and planets go blank.
- Fix: release each context after use (`WEBGL_lose_context`) like the explosion and shield
  generators do, or share one context; regenerate the Hangar background only after resizing stops.
- **Done:** `engine/GlSnapshot.snapshotAndRelease` copies the rendered image into a 2D canvas
  and releases the context; Background, Planet and Ship generators return that copy on every
  WebGL path. The Hangar rebuilds its background once a resize has settled
  (`engine/ui/ResizeSettle`) and draws the old one stretched meanwhile. Checked in the browser:
  40 backgrounds in a row all keep their pixels. Test: `ResizeSettle.test.ts`.

### [x] P1-26 Boarding is incomplete (found in REVIEW_EXTENDED_ANALYSIS.md, E7)
- Our boarders on the enemy ship are not drawn (`CrewRenderSystem` skips crew standing on the
  enemy ship). Roster and repair bars go by `Owner` (where crew stand) instead of
  `crewFaction`: our boarders vanish from the roster, enemy boarders appear in it.
- No crew melee and no sabotage (`combatDamage`, `skills.combat` are never read). The
  teleporter cannot bring boarders back and scatters them over random rooms.
- Fix as in the original: draw and list crew by faction; melee between crews in one room;
  undisturbed boarders damage the room's system; teleporter return and one target room.
- **Done:** `logic/CrewVisibility` (`isCrewVisible`: our crew everywhere, enemy crew on our ship
  or in a room with our boarders; `playerCrew` for the roster); the repair bars count only our
  crew on our ship. New `CrewCombatSystem` (before CrewSystem): crews of both sides in one room
  hit the weakest opponent for 6 HP/s × race combatDamage × (1 + 10 % per combat level) and
  gain combat XP (1 per 10 damage); boarders alone in a system room break one bar per
  5 s ÷ combatDamage. Enemy crew AI leaves its stations to fight boarders (priority after
  self-preservation). Teleporter: 'T' sends the selected crew in the pad to the enemy room under
  the cursor (random if none), one tile each, and brings selected boarders back once recharged.
  `logic/ShipRooms` (`roomAt`, `roomTileCentres`) for the new code; the three older private
  room lookups stay for the Housekeeping pass. In one browser run a return press did not
  bring the boarder home and could not be reproduced afterwards (two later runs and the unit
  test work). Enemy boarding parties are not part of this task. Test: `Boarding.test.ts`.

---

## Phase 2 — Structure: make the ECS agent-friendly (run sequentially)

ECS lets many agents work in parallel only if a typical task touches one system file and its test.
Today almost every feature goes through `main.ts` (876 lines) and `RenderSystem.ts` (1,608 lines).

### [x] P2-1 Scenes instead of the god loop — bca9bfb
- Move each game state into `src/game/scenes/<State>Scene.ts` with its ordered system list and its
  enter/exit logic (`enterCombat`, `startNewRun`, reward application). `main.ts` only runs the loop
  and switches scenes.
- Move reward application (`applyRewardEffects`, `applyRewardAndJump`) into `src/game/logic/RewardApplier.ts`.
- Move the reactive tutorial triggers (≈80 lines in `main.ts`) into `TutorialTriggerSystem.ts`.
- **Done:** `main.ts` (922 → 151 lines) loads assets and runs the frame loop. `SceneRouter` +
  one scene per state in `src/game/scenes/` (Combat holds the system order and the tactical pause).
  `GameSystems.ts` is the composition root. Logic moved to `logic/RunSetup.ts`,
  `logic/EncounterSetup.ts`, `logic/RewardApplier.ts`, `logic/PlayerShip.ts`,
  `world/RandomPlanet.ts`. All tutorial texts that react to the game are in `TutorialTriggerSystem`.
  Tests: `SceneRouter`, `RewardApplier`.
  **For agents:** a new screen = a new `<Name>Scene.ts` + one `router.register` line in `main.ts`;
  a new combat system = construct it in `GameSystems.ts` and call it in `CombatScene.update`.

### [x] P2-2 Split `RenderSystem` — 066aeb5
- Split by layer into separate systems: Background, Hull, Rooms, Doors, Crew, Shields, CombatFx,
  and HUD parts (TopBar, CrewRoster, PowerPanel, WeaponBar, Tooltips).
- Move the hull silhouette (duplicated today in `RenderSystem.drawHulls` and `ShipGenerator`) into one shared function.
- **Done:** `RenderSystem` (1,608 → 99 lines) only runs the layers in order. 14 layer systems in
  `src/game/systems/render/` (Background, Hull, Room, Door, Crew, Drone, CombatFx, Shield, TopBar,
  CrewRoster, PowerPanel, CrewSkillSheet, WeaponBar, Tooltip), plus `CombatHudLayout` (HUD tree,
  solved once per frame). Hull outline: `world/HullSilhouette.ts`. Weapon bar geometry, previously
  computed three times, is `computeWeaponBar` in `logic/CombatLayout.ts` (also used by
  TargetingSystem). Setter injection into RenderSystem replaced by constructor parameters.
  Removed the dead sprite layer (no entity has a Sprite component).

### [x] P2-3 Separate logic from presentation — 6275ce7, fbaf365, 3696d47, 5858ab3, 456683a, e17c8b2
- Ten "systems" (Map, Upgrade, Event, Victory, Hangar, SectorMap, Jump, Tutorial, Power, Targeting)
  draw, read input and mutate the world in one method. UI should emit intents, and logic systems
  should execute them. Example: the map writes a `JumpRequest`, `JumpSystem` executes it.
- Pure logic becomes unit-testable without a canvas.
- Done (step 1, combat orders): intents in `src/game/intents/` (`SystemPowerRequest`,
  `WeaponPowerRequest`, `WeaponTargetRequest`). `PowerSystem` became `PowerPanelInputSystem`
  (emits only); `PowerAllocationSystem` and `WeaponCommandSystem` execute and validate.
  Panel/weapon queries moved to `logic/PowerPanel.ts` and `logic/PlayerWeapons.ts`; the
  targeting mode is the `Targeting` resource, so render layers no longer hold system references.
- Done (step 2, Jump + Victory): `JumpSystem` split into `FtlDriveSystem` (charging, tested) and
  `ui/FtlButton` (emits `FtlJumpRequest`, CombatScene executes). Victory/Game Over drawing moved to
  `ui/VictoryScreen` and `ui/GameOverScreen`; views return an action, the scene executes it.
  `createGameSystems` no longer needs `world` or `router`.
- Done (step 3, Hangar + Sector map): `HangarSystem` → `ui/HangarScreen` (returns LAUNCH /
  SET_DIFFICULTY / TOGGLE_TUTORIAL; HangarScene changes Settings or starts the run),
  `SectorMapSystem` → `ui/SectorMapScreen` (returns the chosen sector; SectorSelectionScene applies it).
- Done (step 4, Events): `EventSystem` → `ui/EventScreen` (returns the clicked choice),
  `logic/EventChoices` (`isChoiceAvailable`, `resolveEventChoice` → outcome; tested) and
  `logic/EventDeck` (`stageEvent` into `RunState.currentEvent`). Fixes: blue options only count
  the player's own crew and systems; a broken event chain returns to the map instead of hanging.
- Done (step 5, Store + Ship Overview): `UpgradeSystem` → `ui/StoreScreen` (returns BUY / LEAVE)
  and `ui/ShipOverviewScreen` (EQUIP / UNEQUIP / BACK); shared widgets in `ui/PanelWidgets`.
  Logic: `logic/StorePurchase` (`purchaseBlock`, `buyStoreItem`) and `logic/ShipLoadout`
  (`equipFromCargo`, `unequipToCargo`, `MAX_WEAPONS`); tested. `world/ShipParts` builds weapon and
  cloak components for ShipFactory and the loadout. Fixes: buying a system with no free room took
  the scrap and installed nothing (now shown as FULL); installed systems got `roomId` 0.
- Done (step 6, Star map): `MapSystem` (1,087 lines, map state in private fields) split into
  `RunState.starMap` (data: `data/StarMap.ts`), `logic/StarMapGenerator` (graph generation with an
  injectable RNG), `logic/StarMapGraph` (neighbours, BFS distances, quest beacons),
  `logic/StarMapNavigation` (`enterSector`, `jumpTo`/`waitForRescue` → `MapOutcome`, reward map
  effects, current hazard) and `ui/StarMapScreen` (JUMP / WAIT / OPEN_SHIP; also the backdrop of
  Store and Ship Overview). The map now resets with the run instead of via `resetForNewRun`;
  `applyEventReward` and `HazardSystem` no longer need a map reference. Tests: `StarMap.test.ts`
  (generator guarantees over 60 seeds, jumps, fleet, quests). Small fix: the store cap could demote
  the guaranteed store next to the exit.
- Not covered (smaller, combat-only): `DoorSystem`, `SelectionSystem`, `TeleportSystem` and
  `DroneControlSystem` still act on input directly. Convert them to intents when a feature or
  test needs it; the pattern is in place.

### [x] P2-4 World helpers instead of copy-paste — e608371
- `PlayerShip` / `EnemyShip` tag components (or a `world.getSingleton`) replace 41 copies of the "find the player ship" loop.
- A children-by-owner index in `World` replaces nested `query` loops (159 `world.query` calls, many inside other query loops).
- Typed component keys (`world.get(e, Room)` instead of `getComponent<RoomComponent>(e, 'Room')`) remove string typos and casts.
- **Done:** typed keys: every component file exports `export const Room = componentKey<RoomComponent>('Room')`;
  `World` offers `get(e, Room)`, `has`, `removeComponent(e, Room)`, `query([Room, Owner])` only with
  keys, so a misspelt type is a compile error and the ~390 `getComponent<T>` casts are gone (one
  justified cast left inside `World.get`). `World` keeps an index per component type; `query` scans
  the rarest type and returns creation order. `logic/ShipQueries.ts`: `findPlayerShip`,
  `findEnemyShip`, `findShip(world, faction)` and `ownedBy(world, ship, [keys])` replace 22 copied
  ship lookups and 55 "query, read Owner, skip other ships" loops.
  Decision: no owner index in `World`. `Owner.shipEntity` is changed in place (teleport, boarding),
  so an index would go stale; with the type index the scan is cheap at this entity count.
  Removed the unused `SpriteComponent`.
  For agents: a new component = interface + `componentKey` line in its own file; then
  `world.get(e, Key)` everywhere.

### [x] P2-5 Events and state inside the ECS — 0de6ef2, 0cdb45d, e1ca623
- A simple event queue in `World` replaces the setter injection between systems
  (`setCombatSystem`, `setParticleSystem` …) and the `getAndClear…` flags.
- `GameStateData`, the static `TutorialSystem` and the private sets in `ProjectileSystem`
  (`evaluatedProjectiles`, `missMap`) become resources/components, so a new run is a clean reset and systems are testable.
- Done (step 1): `world.emit(key, event)` / `world.read(key)` with typed `EventKey`s; events are
  readable during the next frame, exactly once (`World.flushEvents()` in the frame loop).
  Events in `src/game/events/`: `ShieldHit`, `RoomHit`, `BeamFired`. ProjectileSystem no longer
  knows ParticleSystem, ExplosionSystem, render layers or tutorials; CombatSystem no longer feeds
  CombatFxRenderSystem. Shot state (`accuracyRolled`, `missMarker`) lives on ProjectileComponent.
  Documented in ENGINE_API.md §3.
- Done (step 2): `world.setResource(key, v)` / `world.resource(key)` with typed `ResourceKey`s.
  Run-scoped state moved from `GameStateData` into the `Run` resource (`src/game/resources/RunState.ts`);
  `startNewRun` replaces it with `createRunState()`, so a new run cannot inherit flags, quests or the store.
  Helpers get `RunState` as a parameter (NarrativeSystem, RandomPlanet, MapSystem.nextSector).
- Done (step 3): `GameStateData` is gone. Session state lives in the `Settings` (difficulty,
  tutorials on/off), `Tutorial` (shown ids, open modal, queue) and `UiAnchors` resources.
  `TutorialSystem` is an instance (in `GameSystems`) that only draws the modal and handles its
  button; systems open tutorials with `showTutorial` / `enqueueTutorial` (`logic/Tutorials.ts`).
  Difficulty is passed explicitly to `EnemyScaler.scaleEnemy` and `generateCombatReward`.
  Tests build their world with `createTestWorld()` (tests/game/TestWorld.ts).

### [x] P2-6 System tests — 82427fa, 59fafa1, 1560ef7, 53728d3, this commit
- A small World fixture (spawn ship from template without DOM) plus tests per system. This is what lets agents verify their own changes.
- Done (step 1, fixture): `tests/game/ShipFixture.ts` — `loadGameData()` loads the real
  data/*.json into AssetLoader, `spawnTestShip(world, templateId, faction)` spawns a full ship
  (rooms, doors, crew, weapons, auto-power) without a DOM. To make that possible the hull sprite
  is no longer generated in `ShipFactory`: `HullRenderSystem` builds it from the room components
  on first draw and caches it per ship (`ShipComponent.hullSprite` removed). Also removed a
  JSON deep copy with a cast (`structuredClone`).
- Done (step 2): the fixture also exports `frame`, `roomOf`, `setPower`, `crewNamed`,
  `tileCentre`, `placeIn`. `ShieldSystem.test.ts`, `ZoltanPowerSystem.test.ts`. Fixed on the way,
  as in the original: Zoltan boarders no longer power the enemy ship; a Zoltan in a fully powered
  system frees a reactor bar instead of adding nothing; `allocatePower` counts Zoltan bars against
  capacity. Found P1-17.
- Done (step 3): `OxygenSystem.test.ts`, `CrewSystem.test.ts`. Fixed on the way, as in the
  original: fire no longer damages the hull (it took 0.5 hull/s); fire spreads only to rooms
  sharing a wall (`roomsTouch`), not to any room; crew get their race's maximum health (all had
  100: Rockman 150, Crystal 125, Zoltan 70) via `ShipParts.createCrew`, which replaces two
  copies in ShipFactory; the race's `fireDamageMultiplier` is applied (Rockmen are fireproof).
- Done (step 4): `RepairSystem.test.ts`, `HazardSystem.test.ts`, `AugmentSystem.test.ts`. Fixed
  on the way, as in the original: asteroids fly at both ships (and can be dodged), not only the
  player; a solar flare sets 1–2 rooms on each ship on fire every 20–30 s instead of dealing
  3 system damage to the player; the med-bot dispersal augment no longer heals intruders and
  counts Zoltan power in the medbay. Found P1-18.
- Done (step 5): `DoorSystem.test.ts`, `EnemyAITargeting.test.ts`; movement is covered by
  `MovementSystem.test.ts` (P1-19), enemy crew stations by `Manning.test.ts` (P1-15). Every
  simulation system now has a test file that spawns real ships with the fixture. Found P1-19.

---

## Phase 3 — Graphics & UI (after Phase 2)

### [x] P3-1 Theme tokens
- One `src/engine/ui/Theme.ts`: colour palette, 4–5 font sizes, spacing scale, panel styles.
  Today: ~290 hard-coded colours/fonts, 20+ font sizes.
- Decide on one panel language. Today there are three: light translucent (Hangar, Ship Overview, map pills),
  dark glass (Event, Tutorial), plus pixel-art planets.
- Monospace everywhere hurts readability; a self-hosted UI font works with the CSP (`font-src 'self'`).
- Done: `Theme.ts` holds role colours (`COLOR`), a six-step type scale (`font('sm', 'bold')`, 11–44 px),
  `SPACE`, `PANEL`, control states (`CONTROL`: idle/hover/selected/disabled/confirm/danger), power pips
  (`PIP`) and beacon fills (`BEACON`). One panel language: dark glass with a thin blue border; the cyan
  accent marks what is clickable or selected; the light panels are gone. UI font: Barlow (OFL), bundled via
  `@fontsource/barlow` and loaded before the first frame (non-fatal on failure). Every screen, the
  tutorial and the combat HUD use the tokens; `tests/engine/ThemeUsage.test.ts` fails on any font string
  outside the Theme and on colour literals in UI code (rule added to ARCHITECTURE.md). World art keeps its
  own palettes. Also from `REVIEW_EXTENDED_ANALYSIS.md` (E28/E29/E30), as far as they touch these files:
  tooltips wrap (also on `\n`) and stay on screen, empty tooltips draw nothing, `drawRect` stroke resets
  the line width, panels skip the gradient for flat fills and ignore negative sizes, the event modal sizes
  to the measured text (new `IRenderer.countWrappedLines`/`measureText`), tooltips draw after the panels
  on Hangar and Sector map, `+-1 fuel` → `-1 fuel`, the reward modal shows the weapon name, skill sheet and
  charge bars clamp, the FTL charge bar no longer covers its tooltip, Lanius and Crystal have crew colours.
  Power-panel labels are horizontal at 11 px (the rotated 8 px ones were unreadable).

### [x] P3-2 Combat HUD — 691bc1c
- Left pillar is ~80 % empty; crew roster HP bars overlap the names.
- Power panel: rotated 8–9 px labels are unreadable.
- Room labels are clipped ("PILOTIN", "LOAKING"); power shown as ASCII `[||]`.
- Ships sit close together; the large bright planet competes with the enemy ship.
- Top bar: enemy name, cloak, FTL button and enemy hull float unaligned; with a teleporter,
  "TELEPORT: ready [T]" is drawn over the enemy name (seen during P1-23).
- The legal link overlaps the power panel.
- Shield bubbles are huge (HULL_PAD 100 × 2.5 padding): the player bubble covers half the screen
  and overlaps the enemy ship (`render/ShieldRenderSystem.ts`, `SHIELD_HULL_SCALE`).
- Narrow windows (~1100 px): ships are wider than their half of the safe zone and overlap the left
  pillar and each other. `ShipLayoutSystem` centres but does not scale; add a fit-to-zone scale.
- **Done:** Windows below 1460×820 show the game scaled down from that logical size, as the
  original does with its fixed resolution (`engine/Viewport.fitViewport`; `Renderer.resize`
  and `Input` map between window and logical pixels) — the widest pairing (player ship beside
  the flagship) fits there. `HullSilhouette.hullMargins` gives the drawn hull's real extent;
  `CombatLayout.computeShipOrigins` places both hulls (25 % / 75 %), pushes them in from the
  edges and apart when needed, and `CombatLayout.test.ts` checks every pairing at 1460×820,
  1440×900 and 1920×1080. The left pillar is gone: a compact crew panel as tall as the crew
  (name, role or BOARDING, HP bar, selected row outlined), skill sheet below it
  (`CrewRosterLayout`). Rooms show the full system name when it fits, else the short name
  (shared `SystemLabels`), and power bars in the power panel's colours (shared `SystemPips`);
  the repair bar moved to the top wall. Top bar: enemy name, hull number and one segment per
  hull point inside the enemy panel; cloak and teleporter status are measured pills laid out
  right to left from the FTL button (geometry now in `CombatLayout.FTL_BUTTON`). Shields hug
  the drawn hull (pad 16/24 px, 7 px per extra layer, alpha 0.42) and the shader draws thin hex
  lines fading towards the centre instead of filled cells. Planet drawn at 45 % opacity. The
  legal link moved to the bottom-right corner (free on every screen). The rotated power-panel
  labels were already fixed in P3-1; the stray divider above the power panel is gone.

### [x] P3-3 Star map — 81fdf7b
- The bright galaxy outshines the beacons; dim/blur the background behind the graph.
- The "STAR MAP" title is drawn and then painted over by the map.
- Almost every visible beacon is `[DISTRESS]` — check the generator's distribution.
- **Done:** The background is dimmed (backdrop colour at 55 %) before edges and beacons are
  drawn. The title and the jump hint sit in a panel at the top centre, drawn after the map
  (the out-of-fuel panel moved below it). The distribution was fine: about 15 % distress calls
  (new test over 60 seeded maps). They stood out because, as in the original, they are visible
  from the start while other beacons stay hidden, and each carried a "Beacon N" name. As in the
  original only START and EXIT/FLAGSHIP are named now; other beacons show just their tag and
  hazard (`ION STORM`, no underscore).

### [x] P3-4 Hangar, Events, Tutorial — 4ef6fa0
- Hangar: ship preview overflows its frame into title and stats; right half of the screen is empty.
- Tutorial modal: fixed 300 px height, about twice the text; often covers what it explains → size to content, place away from the anchor.
- **Done:** Hangar: the preview no longer overflows since P1-23 (`iconExtent`, flowing stats);
  now the details panel reaches the right edge, with the ship preview centred in the left
  column and the stats in a column on the right. Tutorial: new `systems/TutorialLayout`
  (`computeTutorialLayout`) sizes the modal to its text (`countWrappedLines`) and keeps it
  centred unless that covers the highlighted element; then it goes below, above, right or left
  of it, whichever fits on screen first. `TutorialLayout.test.ts` checks growth with the text
  and five anchor positions. The event modal was already sized to its text in P3-1.

---

## Housekeeping

- [x] README describes Sprint 6; `docs/api/ENGINE_API.md` lacks half of the renderer API; ARCHITECTURE.md names folders that do not exist (`src/ui`, `src/game/states`).
  Done: README rewritten for the current game (setup, controls, architecture in brief, where things stand); ENGINE_API sections 4–6 list the real `IRenderer`/`IInput` methods and point to the interface files as the source of truth (plus the viewport); ARCHITECTURE.md's directory map shows the folders that exist.
- [x] Empty/stray folders: `src/ui/`, `docs/sprints/docs/sprints/`.
  Done: removed, and the empty `src/game/states/` too (empty folders are not in git; this cleans working copies).
- [x] Sprint numbering has gaps (31, 52, 55, 59, 66, 70, 71); add a one-line index so agents find the current state quickly.
  Done: `docs/sprints/INDEX.md`, one line per sprint, names the gaps and points to this file for everything after Sprint 79.
- [x] Room lookups by pixel were written five times (EnemyAI, Targeting, Crew, Repair, Zoltan; noted in P1-26).
  Done: all use `logic/ShipRooms` (`roomAt` per ship, `roomAtPoint` for any ship, `roomContains`).

---

## Phase 4 — Art overhaul: everything drawn as SVG (after Housekeeping)

Goal (from the user): one coherent look. Menus grow into each other, and power routing is
visible (the reactor feeds the systems through conduits that light up when they draw power).
Ships and crew should look like real objects and figures without clutter. The same applies to
star-map paths and every menu. The art must be original: it follows those qualities, not
another game's drawings.

Technique: art is built as SVG strings by pure functions (`src/engine/svg/Svg.ts`,
`src/game/art/`). The functions need no DOM, so they can be tested, and agents can work on one
picture without touching the others. At runtime the strings are rasterized once through
`data:image/svg+xml` images, because the CSP allows `data:` but not `blob:`, and cached as
canvases. Text stays canvas-drawn, because SVG-as-image cannot use the Barlow webfont.
Dev page: `/tools/svg-mockup.html` (combat screen) and `?view=gallery` (all ships, races and
icons).

### [x] P4-0 Visual direction: mock-up for approval — ff8f42c
- Art builders: `Svg.ts`, `ArtPalette`, `ShipArt`, `CrewArt`, `SystemIconArt`; mock-up page in `tools/`.
- Wait for the user's go before porting.
- **Done:** approved by the user ("Richtung passt").

### [x] P4-1 `SvgRaster` in the engine
- Async rasterizer: SVG string → `HTMLCanvasElement`, cached by key (id + size + params); preload step before the first frame; tests for the builders (well-formed output, mirrored layouts, every race/system has art).
- **Done:** `engine/svg/SvgRaster` (backend interface, so the cache is tested without a DOM; `get` returns null while decoding, `preload`, `setScale` from `main.resizeCanvas` = dpr × view scale, rounded up to half steps, max 4). `engine/svg/DrawSvg.drawSvg(renderer, key, build, x, y, w?, h?)` is the one call render code uses; `IRenderer.drawCanvas` takes an optional target size. Tests: `SvgRaster.test.ts` (cache, preload, stale bitmaps after a scale change, Svg builders), `ArtBuilders.test.ts` (every race × faction × frame, every system icon distinct, every ship hull contains its grid).

### [x] P4-2 Ships in combat
- `ShipArt` replaces the WebGL hull (`ShipGenerator`) and `HullSilhouette` drawing; light room floors, doors, system icons in rooms (powered/unpowered/damaged); shields fit the new hull.
- Data: every ship has PILOTING at x=0, so player ships (nose right) have the cockpit at the stern. Mirror kestrel_a and slug_cruiser in `ships.json` (rooms `x' = W - x - w`, vertical doors `x' = W - x`, horizontal doors `x' = W - 1 - x`); connectivity tests must stay green.
- Enemy ships should differ in shape by class (fighter, scout, assault…), not only in size.
- **Done:** `art/HullStyle` (CRUISER for the player; FIGHTER, SCOUT, DRONE, RAIDER, FLAGSHIP picked from the blueprint id by `hullSpecOf`), `art/ShipHull` (pure geometry: outline per column, nose, fins, pods, spikes, mounts; `hullMargins(rooms, spec)` replaces the faction-only margins), `art/ShipArt` draws it. `HullRenderSystem` blits one cached picture per layout (plain floors while decoding); `ShieldRenderSystem` draws `art/ShieldArt` bubbles (rim, hex lattice near the edge). `CombatLayout.shipFootprint` feeds layout and spawn (`computeShipOrigin(faction, footprint, safe)`). Rooms show a system icon by state (powered/off/damaged/ion) over the power bars, flames per tile, breach holes and dark status tags; doors have frame posts and amber leaves, airlocks a red stripe. Removed: WebGL `ShipGenerator`, `HullSilhouette`, `ShieldGenerator` (three WebGL contexts fewer). kestrel_a and slug_cruiser mirrored in `ships.json`. Engine glow is light, not hull, so it is left out of the layout margins (the flagship still fits beside the kestrel at 1460×820).

### [x] P4-3 Crew figures
- `CrewArt` per race and faction with walk frames; selection ring; portraits in crew cards.
- **Done:** `CrewRenderSystem` draws `art/CrewArt` figures (uniform by `crewFaction`, so boarders keep their colours) with feet below the tile centre, steps through frames 1/2 while the position changes, a green ring under selected crew and a health bar when hurt or selected. `ArtSprites.drawCrewFigure` (scalable, for portraits) and `crewPreloadList`; `main` preloads all 48 crew pictures. `SvgRaster` now survives undecodable markup (backend reports null, the key is never retried, preload still resolves). Portraits in the crew cards come with P4-4.

### [x] P4-4 Integrated combat HUD
- Status plate (hull band, shields, evasion, O₂) with resource tabs; crew cards on a rail; power console: reactor tube → conduit → system columns, lit up to the last powered system, sub-systems without conduit; weapons bus from the WEAPONS column into the weapon rack; FTL plate; enemy plate. Same click geometry as today (PowerPanel, weapon slots).
- **Done:** `logic/CombatHud` is the single geometry (pure, tested in `CombatHud.test.ts`): `computeTopHud`, `computePowerConsole` (reactor tube in columns of 9, one column per system whose bars may rise above the plate, sub-systems after a separator), `computeWeaponRack`, hit tests `powerColumnAt` / `weaponSlotAt`. `logic/PlayerHud` (`playerConsole`, `playerRack`) binds it to the world for drawing, PowerPanelInput, Targeting and tooltips (sub-systems get tooltips too). `art/HudArt`: `drawPlate(outline)` (gradient, shadow, border; plates run off the screen edges and share edges), `chamferedRect`, resource pictograms. Rewritten: TopBar (status + resources + ability tabs + enemy plate), FtlButton (FTL plate with charge bar and JUMP), crew cards with clipped portraits on a rail (skill sheet hangs on it too), power console (free reactor bars lit at the bottom, trench lit to the last powered column, state-coloured system icons), weapon rack with bus. Removed: `CombatHudLayout`, `CrewStyle`, the old FTL_BUTTON/WEAPON_BOX/SYSPANEL constants. TOP_BAR_H 66, BOTTOM_HUD_H 118.

### [x] P4-5 Star map
- Beacons as objects (station, nebula, store), curved lanes, travelled path, fleet front as a drawn edge.
- **Done:** `art/BeaconArt` draws beacons per kind (unknown with dashed orbit, event, combat, store, distress, exit, visited) and the fleet front (ragged glowing edge, zone fill, ship arrowheads). `StarMapScreen`: beacons instead of diamonds, uncharted beacons as faint points, lanes as quadratic curves (bow side fixed by node ids; dashed into unknown space, brighter where travelled, glowing from here to each jump target), the flat fleet tint continues seamlessly into the front picture, the player's ship as a miniature of its own hull (`ArtSprites.drawShipMiniature`) above the current beacon, resources as icon tabs as in combat. Engine: `ui/SvgPlate` (`drawPlate`, `chamferedRect`, Theme colours only; `art/HudArt` delegates to it) and an LRU limit (600) in `SvgRaster`.

### [x] P4-6 Menus
- Shared SVG panel kit (plates, tabs, buttons); Hangar, Event, Store, Ship overview, Game over, Tutorial use it.
- **Done:** `UIRenderer` draws panels, hazard panels, buttons and pills as `SvgPlate` plates, so every screen (Hangar, Event, Store, Ship overview, Sector map, Victory, Game over, Tutorial) shares the plate language. Event choices are plates; Game over sits on a plate. `PanelWidgets`: resource tabs (pictogram + value; new HULL pictogram) on Star map, Store and Ship overview instead of text pills; `drawPillsRightAligned` removed. Behind overlay screens the star map shows only the map, not its HUD (no doubled titles, and the SHIP button can no longer be clicked through Store/Ship overview). Hangar and Sector map show the ship as drawn in combat (`drawShipMiniature`, fitted by width and height); `world/ShipIconRenderer` deleted. Sector map: sectors as beacons in their type colour, curved routes (`ui/Lanes`, shared with the star map), level below each beacon.

### [x] P4-7 Projectiles, drones, effects
- Projectiles and drones as small SVG objects; review explosions and shield hits for fit.
- **Done:** `art/ShotArt` (laser bolt with glowing tail per faction, ion orb with two ring frames, missile with fins, faction band and exhaust) and `art/DroneArt` (one silhouette per drone role in the faction's hull colours). `IRenderer.drawCanvasRotated`; `ArtSprites.drawShot` / `drawDrone` turn the pictures to the flight direction (drones face the other ship). `ProjectileRenderSystem` keeps the missile smoke trail; the old canvas shapes remain only as stand-ins while a picture decodes. Explosions (WebGL frames) and shield sparks (particles) were checked against the new art and fit; unchanged. Tests: beacon, shot and drone builders.
