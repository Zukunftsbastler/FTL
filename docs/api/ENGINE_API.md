# ENGINE_API.md: Core Framework Interfaces

## 1. Document Purpose
**To the AI Assistant:** This document defines the exact public API for the custom TypeScript game engine underlying this project. You must NEVER use DOM manipulation (e.g., `document.createElement`, `innerHTML`) for gameplay or rendering. You must ONLY use the interfaces provided below to interact with the screen, audio, input, and entity data.

## 2. Global Time System
All systems that involve movement, charging, or timers MUST use `Time.deltaTime` to remain frame-rate independent.


```typescript
interface ITime {
  /** Time in seconds since the last frame (e.g., 0.016 for 60fps) */
  readonly deltaTime: number;
  /** Total elapsed time since game start in seconds */
  readonly totalTime: number;
}
declare const Time: ITime;
```

## 3. Entity-Component-System (ECS) API
The World instance is the central registry for all game state. Systems receive the World instance in their update() method.

```typescript
type Entity = number;

/** Base interface for all components. Components must be pure data. */
interface Component {
  readonly _type: string; // e.g. 'Position', 'Room', 'Weapon'
}

/** Typed key per component type, exported next to the interface:
 *  export const Room = componentKey<RoomComponent>('Room'); */
interface ComponentKey<T extends Component> { readonly type: T['_type'] }

/** Typed key per event type, exported next to the event interface:
 *  export const RoomHit = eventKey<RoomHitEvent>('RoomHit'); */
interface EventKey<T> { readonly name: string }

/** Typed key per resource (world-wide state owned by no entity):
 *  export const Run = resourceKey<RunState>('Run'); */
interface ResourceKey<T> { readonly name: string }

interface IWorld {
  createEntity(): Entity;
  destroyEntity(entity: Entity): void;
  /** Overwrites an existing component of the same _type. */
  addComponent(entity: Entity, component: Component): void;
  removeComponent(entity: Entity, key: ComponentKey<Component>): void;
  get<T extends Component>(entity: Entity, key: ComponentKey<T>): T | undefined;
  has(entity: Entity, key: ComponentKey<Component>): boolean;
  /** Entities owning ALL given components, in creation order. A snapshot: safe to destroy while iterating. */
  query(keys: readonly ComponentKey<Component>[]): Entity[];

  /** Queues an event; readable by every system during the NEXT frame, exactly once. */
  emit<T>(key: EventKey<T>, event: T): void;
  /** Events emitted during the previous frame, in emit order. */
  read<T>(key: EventKey<T>): readonly T[];

  /** Stores or replaces a resource. */
  setResource<T>(key: ResourceKey<T>, value: T): void;
  /** The resource; throws if it was never set (a setup error in main.ts or a test). */
  resource<T>(key: ResourceKey<T>): T;
}
```

`World.flushEvents()` (not part of `IWorld`) is called once per frame by the frame loop in
`main.ts`, after the scene ran. It makes this frame's events readable and drops last frame's.

### Events instead of system references
Systems never hold references to other systems. When something happens that others may care
about, the system emits an event; effects, render layers and tutorial triggers read it.
Events live in `src/game/events/`, one per file (interface + key):

| Event | Emitted by | Read by |
|-------|-----------|---------|
| `ShieldHit` | ProjectileSystem | ParticleSystem (sparks), ShieldRenderSystem (flash), TutorialTriggerSystem |
| `RoomHit` | ProjectileSystem | ExplosionSystem, RoomRenderSystem (flash), TutorialTriggerSystem |
| `BeamFired` | CombatSystem | CombatFxRenderSystem (beam line) |

### Intents: input asks, logic decides
Input systems do not change game state. They emit an intent (`src/game/intents/`, same
mechanism as events) and a logic system executes it during the next frame, checking whether
it is allowed. The same path works for AI and tests: emit the intent, run the logic system.

| Intent | Emitted by (input) | Executed by (logic) |
|--------|--------------------|---------------------|
| `SystemPowerRequest` | PowerPanelInputSystem | PowerAllocationSystem |
| `WeaponPowerRequest` | TargetingSystem | WeaponCommandSystem |
| `WeaponTargetRequest` | TargetingSystem | WeaponCommandSystem |
| `FtlJumpRequest` | FtlButton (ui/) | CombatScene (leaves combat; checks `canFtlEscape`) |

### Screens: view returns an action, scene executes it
Full-screen UI lives in `src/game/ui/` as views: they draw, hit-test and return the chosen
action (e.g. `VictoryScreen.draw(reward, crewKill): 'COLLECT' | null`). They read the world
but never change it (exception: they publish their layout to the `UiAnchors` resource for the
tutorial spotlight). The scene owns its views, runs the logic for the action and switches
screens. Use world intents when a *system* must execute the order; use a returned action
when the *scene* does (navigation, applying a reward).

| View (`ui/`) | Returns | Scene runs (`logic/`) |
|--------------|---------|-----------------------|
| `HangarScreen` | LAUNCH / SET_DIFFICULTY / TOGGLE_TUTORIAL | `RunSetup.startNewRun`, Settings |
| `StarMapScreen` | JUMP / WAIT / OPEN_SHIP | `StarMapNavigation.jumpTo` / `waitForRescue` → `MapOutcome` |
| `EventScreen` | the clicked `EventChoice` | `EventChoices.resolveEventChoice` → `EventOutcome`, `RewardApplier` |
| `StoreScreen` | BUY / LEAVE | `StorePurchase.buyStoreItem` |
| `ShipOverviewScreen` | EQUIP / UNEQUIP / BACK | `ShipLoadout.equipFromCargo` / `unequipToCargo` |
| `SectorMapScreen` | the chosen sector | `StarMapNavigation.enterSector` |
| `VictoryScreen`, `GameOverScreen` | COLLECT / RESTART | `RewardApplier.applyCombatReward`, navigation |
| `FtlButton` (combat HUD) | emits `FtlJumpRequest` | CombatScene, `FtlDriveSystem.canFtlEscape` |

Pure UI state (which weapon is waiting for a target) lives in a resource (`Targeting`), so
render layers read it without a reference to the input system.

The one-frame delay keeps the result independent of system order. State that must persist
(e.g. a shot's MISS marker) belongs in a component, not in an event.

### Resources
State that belongs to no entity lives in resources (`src/game/resources/`), not in module
globals. `main.ts` sets all of them at startup; tests use `createTestWorld()` (tests/game/TestWorld.ts).

| Resource | Type | Lifetime | Holds |
|----------|------|----------|-------|
| `Run` | `RunState` | one run (`startNewRun` replaces it) | sector, sector tree, star map, staged event, store, story flags, quests, planet |
| `Settings` | `GameSettings` | session | difficulty, tutorials on/off |
| `Tutorial` | `TutorialState` | session | shown ids, open modal, queue — change via `logic/Tutorials.ts` |
| `UiAnchors` | `UiAnchorMap` | rewritten each frame | screen rects tutorials point at |
| `Targeting` | `TargetingState` | session | weapon waiting for a target click |

## 4. Rendering API (Canvas 2D Wrapper)
The Renderer is strictly for drawing. It should primarily be called by dedicated Render Systems or UI Systems, not by gameplay logic systems.

```typescript

interface IRenderer {
  /** Clears the screen. Called automatically at the start of the frame. */
  clear(hexColor: string): void;
  
  /** Draws a primitive rectangle. Used for UI, health bars, or debugging. */
  drawRect(x: number, y: number, width: number, height: number, color: string, filled?: boolean): void;
  
  /** Draws an image/sprite from the pre-loaded asset dictionary. */
  drawSprite(assetId: string, x: number, y: number, width?: number, height?: number, rotation?: number): void;
  
  /** Draws text to the canvas. */
  drawText(text: string, x: number, y: number, font: string, color: string, align?: 'left' | 'center' | 'right'): void;
}
declare const Renderer: IRenderer;
```

## 5. Input System
The Input system polls the current state of the mouse and keyboard. It does not use event listeners directly in the game logic.

```typescript
interface IInput {
  /** Returns true if the key is currently held down. (e.g., 'Space', 'KeyW') */
  isKeyDown(keyCode: string): boolean;
  
  /** Returns true ONLY on the exact frame the key was pressed. */
  isKeyJustPressed(keyCode: string): boolean;
  
  /** Returns the current mouse X and Y coordinates relative to the canvas. */
  getMousePosition(): { x: number, y: number };
  
  /** Returns true if the left (0) or right (2) mouse button is held. */
  isMouseDown(button: number): boolean;
  
  /** Returns true ONLY on the exact frame the mouse button was clicked. */
  isMouseJustPressed(button: number): boolean;
}
declare const Input: IInput;
```

## 6. Asset & Audio Management
Assets are pre-loaded during the loading screen state. Gameplay systems only trigger them via IDs.

```typescript
interface IAudio {
  /** Plays a pre-loaded sound effect once. */
  playSound(assetId: string, volume?: number): void;

  /** Plays a looping background track, stopping the previous one. */
  playMusic(assetId: string, volume?: number): void;
}
declare const Audio: IAudio;

## 7. Renderer Extension (added Sprint 4)
The following method was added to `IRenderer` to support drawing crew circles:

```typescript
/** Draws a filled or stroked circle centred at (x, y). lineWidth only applies when filled=false. */
drawCircle(x: number, y: number, radius: number, color: string, filled?: boolean, lineWidth?: number): void;
```
```