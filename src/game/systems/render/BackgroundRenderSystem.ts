import { Time } from '../../../engine/Time';
import { COLOR, withAlpha } from '../../../engine/ui/Theme';
import { currentNodeHazard } from '../../logic/StarMapNavigation';
import { Run } from '../../resources/RunState';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

/** Star scroll speed, pixels per second (leftward). */
const STAR_SPEED = 10;
const STAR_COUNT = 150;
/** The planet is backdrop: dimmed so it never competes with the enemy ship in front of it. */
const PLANET_ALPHA = 0.45;

/** Combat backdrop: slowly drifting planet and a scrolling star field. */
export class BackgroundRenderSystem {
  private readonly renderer: IRenderer;
  private readonly stars: Array<{ x: number; y: number; size: number; opacity: number }>;
  /** Planet centre and drift speed (much slower than the stars for parallax). */
  private readonly planet: { x: number; y: number; speed: number };

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
    const { width, height } = renderer.getCanvasSize();
    this.stars = Array.from({ length: STAR_COUNT }, () => ({
      x:       Math.random() * width,
      y:       Math.random() * height,
      size:    Math.random() * 1.5 + 0.5,
      opacity: Math.random() * 0.6 + 0.2,
    }));
    this.planet = {
      x:     width  * (0.65 + Math.random() * 0.25),
      y:     height * (0.10 + Math.random() * 0.80),
      speed: 1.5,
    };
  }

  update(world: IWorld): void {
    // Draw distant stars behind the planet, then atmospheric hazard backdrops.
    this.drawStarfield();
    this.drawPlanet(world.resource(Run).cachedPlanet);
    this.drawHazardBackdrop(currentNodeHazard(world.resource(Run)));
  }

  /** Environmental backdrop cues for SOLAR_FLARE, ION_STORM, NEBULA and ASTEROIDS. */
  private drawHazardBackdrop(hazard: string | null): void {
    if (hazard === null) return;
    const { width, height } = this.renderer.getCanvasSize();
    const ctx = this.renderer.getContext();
    const t = Time.totalTime;
    ctx.save();
    if (hazard === 'SOLAR_FLARE') {
      const pulse = 0.85 + Math.sin(t * 2.2) * 0.15;
      const gx = width * 0.92;
      const gy = height * 0.14;
      const grad = ctx.createRadialGradient(gx, gy, 18, gx, gy, 240 * pulse);
      grad.addColorStop(0, withAlpha(COLOR.warning, 0.55));
      grad.addColorStop(0.45, withAlpha(COLOR.enemy, 0.22));
      grad.addColorStop(1, withAlpha(COLOR.enemy, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    } else if (hazard === 'ION_STORM' || hazard === 'NEBULA') {
      const tint = hazard === 'ION_STORM' ? COLOR.ion : COLOR.nebula;
      const grad = ctx.createRadialGradient(width * 0.5, height * 0.45, 40, width * 0.5, height * 0.45, width * 0.65);
      grad.addColorStop(0, withAlpha(tint, 0.14));
      grad.addColorStop(1, withAlpha(tint, 0.03));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
      if (hazard === 'ION_STORM' && Math.sin(t * 7.3) > 0.94) {
        this.renderer.drawRect(0, 0, width, height, withAlpha(COLOR.ion, 0.08), true);
      }
    }
    ctx.restore();
  }

  private drawPlanet(pc: HTMLCanvasElement | null): void {
    if (pc === null) return;

    const dt = Time.deltaTime;
    const { width, height } = this.renderer.getCanvasSize();

    // The offscreen canvas is larger than the sphere; centre it on (planet.x, planet.y).
    const halfW = pc.width  / 2;
    const halfH = pc.height / 2;

    // Drift left; wrap back to the right when fully off-screen.
    this.planet.x -= this.planet.speed * dt;
    if (this.planet.x + halfW < 0) {
      this.planet.x = width + halfW;
      this.planet.y = height * 0.10 + Math.random() * height * 0.80;
    }

    const ctx = this.renderer.getContext();
    ctx.save();
    ctx.globalAlpha = PLANET_ALPHA;
    ctx.drawImage(pc, this.planet.x - halfW, this.planet.y - halfH);
    ctx.restore();
  }

  private drawStarfield(): void {
    const dt = Time.deltaTime;
    const { width, height } = this.renderer.getCanvasSize();

    for (const star of this.stars) {
      star.x -= STAR_SPEED * dt;
      if (star.x < -2) {
        star.x = width + 2;
        star.y = Math.random() * height;
      }
      this.renderer.drawRect(
        Math.round(star.x), Math.round(star.y),
        Math.ceil(star.size), Math.ceil(star.size),
        `rgba(200,210,255,${star.opacity.toFixed(2)})`,
        true,
      );
    }
  }
}
