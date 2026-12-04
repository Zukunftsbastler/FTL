import { World } from '../../src/engine/World.ts';
import { createDefaultProfile } from '../../src/game/meta/MetaProfile.ts';
import { Profile } from '../../src/game/resources/Profile.ts';
import { Run, createRunState } from '../../src/game/resources/RunState.ts';
import { Settings, createSettings } from '../../src/game/resources/Settings.ts';
import { Targeting, createTargetingState } from '../../src/game/resources/TargetingState.ts';
import { Tutorial, createTutorialState } from '../../src/game/resources/TutorialState.ts';
import { UiAnchors } from '../../src/game/resources/UiAnchors.ts';

/** A world with every resource main.ts sets at startup (tutorials off, so tests run silently). */
export function createTestWorld(): World {
  const world = new World();
  world.setResource(Profile, createDefaultProfile());
  world.setResource(Run, createRunState());
  world.setResource(Settings, { ...createSettings(), tutorialEnabled: false });
  world.setResource(Tutorial, createTutorialState());
  world.setResource(UiAnchors, {});
  world.setResource(Targeting, createTargetingState());
  return world;
}
