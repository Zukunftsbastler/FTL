import { audioEngine } from '../../engine/audio/AudioEngine';
import { COLOR, font } from '../../engine/ui/Theme';
import { FtlJumpRequest } from '../intents/FtlJumpRequest';
import { FLAGSHIP_ID } from '../logic/FinalBattle';
import { findEnemyShip } from '../logic/ShipQueries';
import { canFtlEscape } from '../systems/FtlDriveSystem';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/**
 * Real-time ship combat. The world is prepared by `startEncounter` before switching here.
 * The system order below is the contract for combat: change it deliberately.
 */
export class CombatScene implements Scene {
  private readonly ctx: SceneContext;
  /** Tactical pause (SPACE): simulation time is frozen, input still works. */
  private paused = false;

  constructor(ctx: SceneContext) {
    this.ctx = ctx;
  }

  enter(): void {
    this.paused = false;
    this.ctx.systems.audio.reset();
    const isBoss = findEnemyShip(this.ctx.world)?.ship.id === FLAGSHIP_ID;
    audioEngine.setMusicMode(isBoss ? 'BOSS' : 'COMBAT');
    this.ctx.systems.tutorialTriggers.onCombatStart(this.ctx.world);
  }

  isPaused(): boolean {
    return this.paused;
  }

  update(): void {
    const { world, renderer, input, router, systems: s } = this.ctx;

    if (input.isKeyJustPressed('Space')) this.paused = !this.paused;

    // Systems set the cursor from their hover context; start from the default each frame.
    input.setCursor('default');
    renderer.clear(COLOR.backdrop);

    // ── Input ── every system consumes the clicks it handles, so HUD and targeting come
    // first and the "click into the ship" systems only see clicks nobody else claimed.
    s.targeting.update(world);    // weapon boxes + targeting mode (→ WeaponPower/TargetRequest)
    s.power.update(world);        // power panel (left/right-click → SystemPowerRequest)
    s.doors.update(world);        // toggle own doors (left-click)
    s.selection.update(world);    // crew selection (left-click)
    s.movement.update(world);     // crew movement (right-click + A*)
    s.teleport.update(world);     // teleport selected crew ('T')
    s.drones.update(world);       // deploy drones ('D') + drone AI

    // ── Player orders: intents emitted last frame by the input systems above ──
    s.powerAllocation.update(world);
    s.weaponCommands.update(world);

    // ── Simulation ──
    s.ion.update(world);          // ion-locked bars come back over time
    s.zoltan.update(world);       // Zoltan +1 free power to the occupied room's system
    s.evasion.update(world);      // evasion from engines, pilot and engine crew
    s.manning.update(world);      // gunner bonus to weapon charge rate (all ships)
    s.augments.update(world);     // passive augment effects
    s.cloaking.update(world);     // cloak ('C') + evasion bonus + freeze enemy charge
    s.hacking.update(world);      // hacking ('H') + disrupt enemy system
    s.hazards.update(world);      // asteroids, flares, ion storm, nebula
    s.shields.update(world);      // shield recharge + max layers
    if (!this.paused) s.enemyAI.update(world); // targets for charged enemy weapons
    s.combat.update(world);       // weapon charge, projectile spawn, beams
    s.projectiles.update(world);  // flight, shield check, damage
    s.explosions.update(world);   // explosion lifetime
    s.oxygen.update(world);       // O2 regen / decay / equalisation
    s.crewCombat.update(world);   // melee between crews, boarders sabotage systems
    s.crew.update(world);         // suffocation, fire, deaths
    s.repair.update(world);       // system repair + medbay healing
    s.ftlDrive.update(world);     // FTL charge
    s.audio.update(world);        // procedural combat SFX & warnings
    s.tutorialTriggers.updateCombat(world);

    // ── Rendering ──
    s.render.update(world);
    s.projectileRender.update(world);
    s.explosionRender.update(world);
    s.particles.update(world);
    s.ftlButton.update(world);    // FTL button (→ FtlJumpRequest when charged)

    if (this.paused) this.drawPauseOverlay();

    // FTL escape (button clicked last frame): leave without destroying the enemy ship.
    if (world.read(FtlJumpRequest).length > 0 && canFtlEscape(world)) {
      audioEngine.playSfx('jump');
      s.drones.recallPlayerDrones(world);
      router.goTo('STAR_MAP');
      return;
    }

    // End of fight — checked after rendering so the last frame is shown.
    const result = s.victory.checkCombatEnd(world);
    if (result !== null) {
      audioEngine.playSfx('explosion');
      router.goTo(result);
    }
  }

  private drawPauseOverlay(): void {
    const { renderer } = this.ctx;
    const { width, height } = renderer.getCanvasSize();
    renderer.drawRect(0, 0, width, height, COLOR.scrim, true);
    renderer.drawText('PAUSED', width / 2, height / 2, font('xxl', 'bold'), COLOR.text, 'center');
    renderer.drawText('SPACE to resume', width / 2, height / 2 + 40, font('md'), COLOR.textMuted, 'center');
  }
}
