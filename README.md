# FTL Engine Clone

A browser game that recreates the core mechanics of *Faster Than Light* — ship systems, crew,
real-time combat with pause, a beacon map chased by a rebel fleet, events, stores and a final
flagship fight — built on a custom Entity-Component-System engine in TypeScript and Vite. It is
meant as the foundation for a later deep-sea submarine game, and as a test of how well many
agents can work on one codebase.

---

## Setup

**Prerequisites:** Node.js 20+, npm 10+

```bash
npm install
npm run dev        # dev server with hot reload, http://localhost:5173
```

| Command | Description |
|---------|-------------|
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Type-check (`tsc`) and build for production |
| `npm run preview` | Preview the production build |
| `npm run test` | Run the Vitest suite (type-checked like the sources) |

---

## How to play

Pick a ship and difficulty in the Hangar and launch. On the **star map**, click a connected
beacon to jump (1 fuel); stay ahead of the red rebel zone and reach the EXIT. In the last
sector the exit is guarded by the flagship — destroying it (or its crew) wins the run.

| Combat action | Input |
|---------------|-------|
| Pause / resume | **Space** |
| Select crew | Left-click a crew member |
| Move selected crew (also onto the enemy ship after teleporting) | Right-click a room |
| Power a system up / down | Left / right-click its column in the power panel (bottom left) |
| Power a weapon on / off | Left / right-click its box in the weapon bar |
| Fire | Left-click a powered, charged weapon, then an enemy room; right-click cancels |
| Open / close a door | Left-click it |
| Cloak | **C** |
| Teleport selected crew from the teleporter room to the enemy room under the cursor; bring boarders home | **T** |
| Deploy drones | **D** |
| Escape | **FTL** button (top bar) once charged |

The **SHIP** button on the star map opens upgrades, the cargo hold and the crew. Tutorials
explain each part the first time it matters (switch them off in the Hangar).

---

## Architecture in brief

- **ECS:** entities are numbers, components are pure data, systems hold all logic. Components and
  resources are read with typed keys: `world.get(entity, Room)`, `world.resource(Run)`.
- **Events and intents:** systems publish facts (`RoomHit`); input asks (`SystemPowerRequest`)
  and logic decides. Screens draw and return an action; scenes execute it.
- **Data-driven:** ships, weapons, crew, drones, augments, sectors and events live in `data/*.json`.
- **Theme:** every UI colour, font and spacing comes from `src/engine/ui/Theme.ts` (enforced by a test).
- **Viewport:** game code works in logical pixels; windows below 1460 × 820 show the game scaled down.

The binding rules are in [ARCHITECTURE.md](ARCHITECTURE.md); engine contracts in
[docs/api/ENGINE_API.md](docs/api/ENGINE_API.md), JSON schemas in
[docs/api/DATA_SCHEMA.md](docs/api/DATA_SCHEMA.md), mechanics in
[docs/GAME_DESIGN.md](docs/GAME_DESIGN.md).

## Where things stand

- Development history: [docs/sprints/INDEX.md](docs/sprints/INDEX.md) (Sprints 1–79).
- Since then: a code review and its fixes, task by task, in
  [docs/REVIEW_TASKS.md](docs/REVIEW_TASKS.md) — start there to see what is done and what is open.
