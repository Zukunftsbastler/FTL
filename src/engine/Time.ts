import type { ITime } from './ITime';

/**
 * Upper bound for a single frame's deltaTime, in seconds.
 * Browsers pause requestAnimationFrame in background tabs; without this cap the first
 * frame after returning would carry the whole absence (e.g. 60 s) and every timer-driven
 * system (FTL charge, suffocation, shields …) would jump ahead in one step.
 */
export const MAX_DELTA_TIME = 0.1;

class TimeImpl implements ITime {
  private _deltaTime: number = 0;
  private _totalTime: number = 0;

  get deltaTime(): number {
    return this._deltaTime;
  }

  get totalTime(): number {
    return this._totalTime;
  }

  /**
   * Called once per frame by the game loop with the raw timestamp from
   * requestAnimationFrame. Updates deltaTime (clamped to [0, MAX_DELTA_TIME]) and totalTime.
   */
  tick(now: number, lastTime: number): void {
    const raw = (now - lastTime) / 1000;
    this._deltaTime = Math.min(Math.max(raw, 0), MAX_DELTA_TIME);
    this._totalTime += this._deltaTime;
  }
}

/** Singleton Time instance. Import this in main.ts to call tick(); everywhere else use ITime. */
export const Time = new TimeImpl();
