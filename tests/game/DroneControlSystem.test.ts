import { describe, it, expect } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { DroneControlSystem } from '../../src/game/systems/DroneControlSystem.ts';
import { Drone } from '../../src/game/components/DroneComponent';
import type { IInput } from '../../src/engine/IInput.ts';
import type { Entity } from '../../src/engine/Entity.ts';
import type { DroneComponent } from '../../src/game/components/DroneComponent.ts';

const idleInput: IInput = {
  isKeyDown:          () => false,
  isKeyJustPressed:   () => false,
  getMousePosition:   () => ({ x: 0, y: 0 }),
  isMouseDown:        () => false,
  isMouseJustPressed: () => false,
  consumeMouse:       () => {},
  setCursor:          () => {},
};

function spawnDrone(world: World, ownerFaction: 'PLAYER' | 'ENEMY'): Entity {
  const e = world.createEntity();
  const drone: DroneComponent = {
    _type: 'Drone', droneId: 'combat_drone_1', droneType: 'EXTERNAL_COMBAT', speed: 1,
    weaponId: null, health: 1, maxHealth: 1, actionTimer: 0, orbitAngle: 0, ownerFaction,
  };
  world.addComponent(e, drone);
  return e;
}

describe('DroneControlSystem.recallPlayerDrones', () => {
  it('removes player drones and keeps enemy drones', () => {
    const world  = new World();
    const drones = new DroneControlSystem(idleInput);
    const mine   = spawnDrone(world, 'PLAYER');
    const theirs = spawnDrone(world, 'ENEMY');

    drones.recallPlayerDrones(world);

    expect(world.get(mine, Drone)).toBeUndefined();
    expect(world.get(theirs, Drone)).toBeDefined();
  });
});
