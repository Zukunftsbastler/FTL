# ARCHITECTURE.md: FTL Clone & AI Coding Guidelines

## 1. Project Overview & AI Instructions
This project is a 1:1 clone of the game "Faster Than Light" (FTL). 
**To the AI Assistant (Claude Code / etc.):** You are acting as the Lead Software Engineer. This document contains the immutable laws of this codebase. Read this carefully before generating or modifying any code. 
* **Do not guess systems:** If a dependency or interface is missing, ask for the relevant documentation or API contract first.
* **Keep files microscopic:** Never write monolithic files. One class/interface/system per file.
* **Fail loudly:** Use TypeScript's strict typing to ensure components map correctly. If types mismatch, do not cast with `as any` – fix the underlying architectural flaw.

## 2. Tech Stack
* **Language:** TypeScript (Strict Mode).
* **Environment:** Web browser via Vite (bundler).
* **Rendering:** Vanilla HTML5 Canvas API (2D context). No heavy external game engines.
* **State Management:** Custom Entity-Component-System (ECS).

## 3. Core Architectural Pillars

### A. Entity-Component-System (ECS)
We strictly adhere to the ECS paradigm to ensure maximum decoupling. This is crucial for keeping the context window small and modular.

* **Entities:** Are strictly numerical IDs (`type Entity = number;`). They have no logic and no data.
* **Components:** Are pure data containers (Interfaces or simple classes). **NO logic or methods allowed.** * *Example:* `HealthComponent { current: number; max: number; }`
* **Systems:** Contain ALL the game logic. A System iterates over Entities that possess a specific set of Components and mutates their data.
    * *Example:* `CombatSystem` looks for entities with `WeaponComponent` and `TargetComponent`.

### B. Data-Driven Design
Game content is never hardcoded. All ships, weapons, crew stats, and text events are loaded from JSON files located in the `/data` directory. The Engine only knows how to parse these files and attach the corresponding Components to Entities.

### C. UI / Logic Separation
The User Interface (Canvas drawing, button clicks) must be completely decoupled from the game logic. 
* The UI reads Component data to draw the screen (e.g., reading a `RoomComponent` to draw an oxygen bar).
* The UI sends generic actions (e.g., `Action.FIRE_WEAPON`) to an Event Bus or Input Queue. It never calls `CombatSystem.fire()` directly.
* All interface colours, font sizes, spacing and panel styles come from `src/engine/ui/Theme.ts` (`COLOR`, `font()`, `SPACE`, `PANEL`, `CONTROL`). Never write a font string or a UI colour literal; `tests/engine/ThemeUsage.test.ts` fails the build if you do. World art (hulls, planets, crew bodies, explosions) may keep its own palettes.

## 4. Directory Structure
```text
/src
  /engine        # The generic game framework: ECS (World, typed keys, events, resources),
                 # Renderer, Input, Time, Viewport.
    /ui          # Theme tokens, UIRenderer (panels, pills, buttons), LayoutEngine.
  /game          # FTL-specific logic.
    /components  # Pure data (e.g., Crew, Shield, Room).
    /resources   # World-wide state (Run, Settings, Tutorial, Targeting, UiAnchors).
    /events      # Facts systems publish (RoomHit, ShieldHit …).
    /intents     # Requests from input that logic decides on (SystemPowerRequest …).
    /logic       # Pure, testable rules (power, damage, layout, star map, rewards …).
    /systems     # Per-frame logic (CombatSystem, OxygenSystem …); /render draws the combat view.
    /scenes      # One scene per game state; the router switches between them.
    /ui          # Screens (Hangar, Star map, Store, Event …): draw and return an action.
    /world       # Factories and generators (ShipFactory, hull, planets, backgrounds).
    /vfx         # Shader effects (explosions, shields).
    /data        # TypeScript types mirroring the JSON schemas.
  /utils         # AssetLoader, Pathfinder (A* for crew).
/data            # JSON files (ships.json, weapons.json, events.json …).
/assets          # Images, Sprites, Sounds.
/tests           # Vitest unit tests (engine/ and game/), type-checked with the sources.
/docs            # Design, API contracts, schemas, ADRs, sprint history, review tasks.
```

## 5. Coding Standards for the AI
* **Interfaces First:** Before implementing a new System, define its input/output interfaces.
* **No Circular Dependencies:** A System can read Components, but Systems should not directly call other Systems. Use an Event/Message Bus for cross-system communication.
* **Test-Driven:** Write a unit test for the logic (e.g., "Shields block 1 damage and reduce charge") before writing the System that implements it.