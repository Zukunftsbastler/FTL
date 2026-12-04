import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, resolve } from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { AssetLoader } from '../src/utils/AssetLoader';
import {
  FLEET_PERKS, TOTAL_PERK_COST, allPerksMaxed, buyFleetPerk, earnCommendations, nextPerkCost,
} from '../src/game/meta/FleetPerks';
import { computeRunScore, createDefaultProfile, type MetaProfile } from '../src/game/meta/MetaProfile';
import { simulateRun, type BatchSummary, type DeathReason, type RunReport } from '../src/game/sim/RunSimulator';
import type { Difficulty } from '../src/engine/GameState';
import type { ShipTemplate } from '../src/game/data/ShipTemplate';

const DATA_FILES: ReadonlyArray<readonly [string, string]> = [
  ['ships',      'data/ships.json'],
  ['weapons',    'data/weapons.json'],
  ['events',     'data/events.json'],
  ['sectors',    'data/sectors.json'],
  ['augments',   'data/augments.json'],
  ['drones',     'data/drones.json'],
  ['crew_stats', 'data/crew_stats.json'],
  ['stories',    'data/stories.json'],
  ['story_quarantine', 'data/stories/story_quarantine.json'],
  ['story_baddies',    'data/stories/story_baddies.json'],
  ['story_simulation', 'data/stories/story_simulation.json'],
  ['story_relativity', 'data/stories/story_relativity.json'],
  ['story_trojan',     'data/stories/story_trojan.json'],
  ['story_bait',       'data/stories/story_bait.json'],
  ['story_omelas',     'data/stories/story_omelas.json'],
  ['story_paradox',    'data/stories/story_paradox.json'],
  ['story_zoo',        'data/stories/story_zoo.json'],
  ['story_amnesia',    'data/stories/story_amnesia.json'],
];

async function loadLocalAssets(rootDir: string): Promise<void> {
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request) => {
    const rel  = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
    const text = readFileSync(resolve(rootDir, rel.replace(/^\//, '')), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(text) } as Response;
  }) as typeof fetch;
  try {
    await Promise.all(DATA_FILES.map(([key, file]) => AssetLoader.loadJSON(key, file)));
  } finally {
    globalThis.fetch = origFetch;
  }
}

interface JobSpec {
  readonly groupIndex:  number;
  readonly shipId:      string;
  readonly difficulty:  Difficulty;
  readonly seed:        number;
  readonly metaProfile?: MetaProfile;
}

type WorkerMsg =
  | { readonly type: 'READY' }
  | { readonly type: 'RESULT'; readonly groupIndex: number; readonly report: RunReport };

type MainMsg =
  | { readonly type: 'JOB'; readonly job: JobSpec }
  | { readonly type: 'EXIT' };

// ── Worker Thread Entry ──────────────────────────────────────────────────────
if (!isMainThread && parentPort !== null) {
  const rootDir = (workerData as { rootDir: string }).rootDir;
  void loadLocalAssets(rootDir).then(() => {
    parentPort!.on('message', (msg: MainMsg) => {
      if (msg.type === 'EXIT') {
        process.exit(0);
      }
      if (msg.type === 'JOB') {
        const report = simulateRun({
          shipId:      msg.job.shipId,
          difficulty:  msg.job.difficulty,
          seed:        msg.job.seed,
          metaProfile: msg.job.metaProfile,
        });
        parentPort!.postMessage({ type: 'RESULT', groupIndex: msg.job.groupIndex, report } satisfies WorkerMsg);
      }
    });
    parentPort!.postMessage({ type: 'READY' } satisfies WorkerMsg);
  });
}

// ── Main Thread Entry ────────────────────────────────────────────────────────

interface CliArgs {
  runs:       number;
  ship:       string;
  difficulty: Difficulty;
  seed:       number;
  workers:    number;
  matrix:     boolean;
  grindEval:  boolean;
  perkCurve:  boolean;
  verbose:    boolean;
  jsonOut:    string | null;
  htmlOut:    string | null;
}

function parseArgs(argv: string[]): CliArgs {
  const defaultWorkers = Math.max(1, availableParallelism());
  const args: CliArgs = {
    runs: 20, ship: 'kestrel_a', difficulty: 'NORMAL', seed: 1,
    workers: defaultWorkers, matrix: false, grindEval: false, perkCurve: false, verbose: false, jsonOut: null, htmlOut: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--runs' && argv[i + 1])          args.runs = Math.max(1, Number(argv[++i]) || 20);
    else if (a === '--ship' && argv[i + 1])     args.ship = argv[++i];
    else if (a === '--difficulty' && argv[i + 1]) {
      const d = argv[++i].toUpperCase();
      if (d === 'EASY' || d === 'NORMAL' || d === 'HARD') args.difficulty = d;
    }
    else if (a === '--seed' && argv[i + 1])     args.seed = Number(argv[++i]) || 1;
    else if (a === '--workers' && argv[i + 1])  args.workers = Math.max(1, Number(argv[++i]) || defaultWorkers);
    else if (a === '--matrix')                  args.matrix = true;
    else if (a === '--grind-eval')              args.grindEval = true;
    else if (a === '--perk-curve')              args.perkCurve = true;
    else if (a === '--verbose')                 args.verbose = true;
    else if (a === '--json' && argv[i + 1])     args.jsonOut = argv[++i];
    else if (a === '--html' && argv[i + 1])     args.htmlOut = argv[++i];
    else if (a === '--help' || a === '-h') {
      console.log(`Usage: npm run autoplay -- [options]
  --runs <N>              Runs per configuration (default: 20)
  --ship <id>             Player ship template ID (default: kestrel_a)
  --difficulty <E|N|H>    EASY, NORMAL, or HARD (default: NORMAL)
  --seed <N>              Base PRNG seed for reproducible runs (default: 1)
  --workers <N>           Parallel worker threads (default: ${defaultWorkers} logical CPUs)
  --matrix                Run all player ships x EASY/NORMAL/HARD (or all ships with --grind-eval)
  --grind-eval            Measure Roguelite Grindiness (WR_0, WR_max, DeltaWR, R_first, T_cap)
  --perk-curve            Measure intermediate Perk tiers (0%, 25%, 50%, 75%, 100%)
  --verbose               Print jump-by-jump trace of the first run
  --json <path>           Write summary JSON report
  --html <path>           Write standalone offline HTML balancing dashboard`);
      process.exit(0);
    }
  }
  return args;
}

function summarizeGroup(shipId: string, difficulty: Difficulty, reports: readonly RunReport[]): BatchSummary {
  const ordered = [...reports].sort((a, b) => a.seed - b.seed);
  const wins = ordered.filter((r) => r.won).length;
  const avg = (sel: (r: RunReport) => number): number =>
    ordered.length === 0 ? 0 : ordered.reduce((s, r) => s + sel(r), 0) / ordered.length;
  const winReports = ordered.filter((r) => r.won);
  const avgHullOnWin = winReports.length === 0 ? 0 : winReports.reduce((s, r) => s + r.hullRemaining, 0) / winReports.length;

  const deathBreakdown: Record<DeathReason, number> = {
    VICTORY: 0, HULL_DESTROYED: 0, CREW_WIPED: 0, OUT_OF_FUEL: 0, STALEMATE: 0,
  };
  const killerCounts = new Map<string, number>();
  const sectorReachRate: Record<number, number> = {};
  for (let s = 1; s <= 8; s++) {
    sectorReachRate[s] = ordered.filter((r) => r.sectorReached >= s).length / Math.max(1, ordered.length);
  }
  for (const r of ordered) {
    deathBreakdown[r.deathReason] += 1;
    if (r.killedByShip !== null) {
      killerCounts.set(r.killedByShip, (killerCounts.get(r.killedByShip) ?? 0) + 1);
    }
  }
  const topKillers = [...killerCounts.entries()]
    .map(([ship, count]) => ({ shipId: ship, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return {
    shipId, difficulty, runs: ordered.length, wins,
    winRate:        ordered.length === 0 ? 0 : wins / ordered.length,
    avgSector:      avg((r) => r.sectorReached),
    avgBeacons:     avg((r) => r.beaconsVisited),
    avgFightsWon:   avg((r) => r.fightsWon),
    avgScrapEarned: avg((r) => r.scrapEarned),
    avgHullOnWin,
    deathBreakdown,
    topKillers,
    sectorReachRate,
    reports: ordered,
  };
}

async function runJobsParallel(
  rootDir: string,
  jobs: readonly JobSpec[],
  groupCount: number,
  workerCount: number,
): Promise<RunReport[][]> {
  const buckets: RunReport[][] = Array.from({ length: groupCount }, () => []);
  if (jobs.length === 0) return buckets;

  // Single-worker fast path (avoids thread startup when running 1–2 runs)
  if (workerCount <= 1 || jobs.length <= 2) {
    for (const job of jobs) {
      buckets[job.groupIndex].push(simulateRun({
        shipId: job.shipId, difficulty: job.difficulty, seed: job.seed, metaProfile: job.metaProfile,
      }));
    }
    return buckets;
  }

  const numWorkers = Math.min(workerCount, jobs.length);
  const scriptPath = process.argv[1];
  let nextIdx = 0;
  let completed = 0;
  const tStart = Date.now();
  const isTTY = process.stdout.isTTY === true;

  const printProgress = (): void => {
    const elapsedS = Math.max(0.01, (Date.now() - tStart) / 1000);
    const rate = completed / elapsedS;
    const eta  = (jobs.length - completed) / Math.max(0.01, rate);
    const line = `  Progress: ${completed}/${jobs.length} runs (${rate.toFixed(1)} runs/s · ETA ${eta.toFixed(1)}s · ${numWorkers} workers)`;
    if (isTTY) process.stdout.write(`\r${line}   `);
    else if (completed === jobs.length || completed % Math.max(10, Math.floor(jobs.length / 10)) === 0) {
      console.log(line);
    }
  };

  await new Promise<void>((resolveAll, rejectAll) => {
    let alive = numWorkers;
    const workers: Worker[] = [];

    const dispatch = (w: Worker): void => {
      if (nextIdx < jobs.length) {
        w.postMessage({ type: 'JOB', job: jobs[nextIdx++] } satisfies MainMsg);
      } else {
        w.postMessage({ type: 'EXIT' } satisfies MainMsg);
      }
    };

    for (let i = 0; i < numWorkers; i++) {
      const w = new Worker(scriptPath, { workerData: { rootDir } });
      workers.push(w);
      w.on('message', (msg: WorkerMsg) => {
        if (msg.type === 'READY') {
          dispatch(w);
        } else if (msg.type === 'RESULT') {
          buckets[msg.groupIndex].push(msg.report);
          completed += 1;
          printProgress();
          dispatch(w);
        }
      });
      w.on('error', (err) => {
        for (const other of workers) void other.terminate();
        rejectAll(err);
      });
      w.on('exit', () => {
        alive -= 1;
        if (alive <= 0) {
          if (isTTY) process.stdout.write('\n');
          resolveAll();
        }
      });
    }
  });

  return buckets;
}

function pct(v: number): string {
  return `${(v * 100).toFixed(1)}%`;
}

function printSummary(s: BatchSummary): void {
  console.log(`\n=== ${s.shipId} | ${s.difficulty} (${s.runs} runs) ===`);
  console.log(`  Win rate:      ${pct(s.winRate)} (${s.wins}/${s.runs})`);
  console.log(`  Avg sector:    ${s.avgSector.toFixed(2)} | Avg beacons: ${s.avgBeacons.toFixed(1)} | Avg fights won: ${s.avgFightsWon.toFixed(1)}`);
  console.log(`  Avg scrap:     ${s.avgScrapEarned.toFixed(0)} | Avg hull on win: ${s.avgHullOnWin.toFixed(1)}`);
  const deaths = Object.entries(s.deathBreakdown).filter(([, c]) => c > 0).map(([k, c]) => `${k}=${c}`).join(', ');
  console.log(`  Outcomes:      ${deaths}`);
  const funnel = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `S${n}:${Math.round((s.sectorReachRate[n] ?? 0) * 100)}%`).join('  ');
  console.log(`  Sector funnel: ${funnel}`);
  if (s.topKillers.length > 0) {
    console.log(`  Top killers:   ${s.topKillers.map((k) => `${k.shipId}(${k.count})`).join(', ')}`);
  }
}

function buildHtmlReport(summaries: readonly BatchSummary[], elapsedMs: number, workers: number): string {
  const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const totalRuns = summaries.reduce((s, x) => s + x.runs, 0);
  const rows = summaries.map((s) => {
    const funnelBars = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
      const p = Math.round((s.sectorReachRate[n] ?? 0) * 100);
      return `<div class="bar-col"><div class="bar" style="height:${Math.max(2, Math.round(p * 0.45))}px" title="S${n}: ${p}%"></div><span>S${n}</span></div>`;
    }).join('');
    const killers = s.topKillers.map((k) => `${esc(k.shipId)} (${k.count})`).join(', ') || '—';
    return `<tr>
      <td><strong>${esc(s.shipId)}</strong></td>
      <td><span class="tag tag-${s.difficulty.toLowerCase()}">${s.difficulty}</span></td>
      <td><strong>${pct(s.winRate)}</strong> (${s.wins}/${s.runs})</td>
      <td>${s.avgSector.toFixed(2)}</td>
      <td>${s.avgBeacons.toFixed(1)}</td>
      <td>${s.avgFightsWon.toFixed(1)}</td>
      <td>${s.avgScrapEarned.toFixed(0)}</td>
      <td><div class="funnel">${funnelBars}</div></td>
      <td class="muted">${killers}</td>
    </tr>`;
  }).join('\n');

  return `<!DOCTYPE html>
<html lang="de"><head><meta charset="UTF-8"><title>FTL-Clone Balancing Report</title>
<style>
  body { margin:0; padding:24px; background:#0b111c; color:#e5eef8; font:14px/1.5 system-ui,sans-serif; }
  h1 { margin:0 0 6px; font-size:22px; }
  .sub { color:#8fa4bd; margin-bottom:20px; }
  table { width:100%; border-collapse:collapse; background:#121b2c; border:1px solid #26354d; }
  th, td { padding:10px 12px; border-bottom:1px solid #1e2c42; text-align:left; vertical-align:middle; }
  th { background:#182438; font-size:12px; text-transform:uppercase; letter-spacing:.06em; color:#9db4cf; }
  .tag { display:inline-block; padding:2px 8px; border-radius:4px; font-size:11px; font-weight:700; }
  .tag-easy { background:#163d2d; color:#57e0a0; }
  .tag-normal { background:#163354; color:#69b8ff; }
  .tag-hard { background:#451822; color:#ff7c8a; }
  .funnel { display:flex; align-items:flex-end; gap:4px; height:58px; }
  .bar-col { display:flex; flex-direction:column; align-items:center; width:20px; font-size:9px; color:#8fa4bd; }
  .bar { width:14px; background:linear-gradient(180deg,#52b4ff,#245e99); border-radius:2px 2px 0 0; }
  .muted { color:#9db4cf; font-size:12px; }
</style></head><body>
  <h1>FTL-Clone — Headless Autoplay Balancing Report</h1>
  <div class="sub">${totalRuns} Runs lokal (0 LLM-Tokens) auf ${workers} Worker-Threads in ${(elapsedMs / 1000).toFixed(2)} s (${(totalRuns / Math.max(0.01, elapsedMs / 1000)).toFixed(1)} Runs/s) · ${new Date().toISOString()}</div>
  <table>
    <thead><tr><th>Ship</th><th>Difficulty</th><th>Win Rate</th><th>Avg Sector</th><th>Beacons</th><th>Fights Won</th><th>Avg Scrap</th><th>Sector Survival Funnel</th><th>Top Killers</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
</body></html>`;
}

function maxedProfile(): MetaProfile {
  const p = createDefaultProfile();
  for (const def of FLEET_PERKS) p.perkLevels[def.id] = def.maxLevel;
  return p;
}

/** Builds a MetaProfile by greedily spending `budget` Commendations on the cheapest perks. */
function profileAtBudget(budget: number): { profile: MetaProfile; spent: number; levelsBought: number } {
  const p = createDefaultProfile();
  p.commendations = budget;
  let spent = 0;
  let levelsBought = 0;
  let bought = true;
  while (bought) {
    bought = false;
    const affordable = FLEET_PERKS
      .map((def) => ({ id: def.id, cost: nextPerkCost(p, def.id) }))
      .filter((x): x is { id: (typeof FLEET_PERKS)[number]['id']; cost: number } => x.cost !== null && x.cost <= p.commendations)
      .sort((a, b) => a.cost - b.cost);
    if (affordable.length > 0 && buyFleetPerk(p, affordable[0].id)) {
      spent += affordable[0].cost;
      levelsBought += 1;
      bought = true;
    }
  }
  return { profile: p, spent, levelsBought };
}

function commFromReport(r: RunReport): number {
  const score = computeRunScore({
    beaconsVisited: r.beaconsVisited, shipsDefeated: r.fightsWon,
    scrapCollected: r.scrapEarned, crewKills: 0, storesVisited: r.storesVisited, upgradesBought: 0,
  }, r.sectorReached, r.won, r.difficulty);
  return earnCommendations(score, r.sectorReached, r.won);
}

interface GrindScorecard {
  readonly shipId: string;
  readonly difficulty: Difficulty;
  readonly runs: number;
  readonly wr0: number;
  readonly wrMax: number;
  readonly deltaWR: number;
  readonly avgSector0: number;
  readonly avgSectorMax: number;
  readonly avgComm0: number;
  readonly avgCommMax: number;
  readonly rFirst: number;
  readonly tCap: number;
}

function buildGrindScorecard(shipId: string, difficulty: Difficulty, b0: readonly RunReport[], bMax: readonly RunReport[]): GrindScorecard {
  const s0 = summarizeGroup(shipId, difficulty, b0);
  const sMax = summarizeGroup(shipId, difficulty, bMax);
  const avgComm0   = b0.reduce((a, r) => a + commFromReport(r), 0) / Math.max(1, b0.length);
  const avgCommMax = bMax.reduce((a, r) => a + commFromReport(r), 0) / Math.max(1, bMax.length);

  const careerProfile = createDefaultProfile();
  let rFirst = 0;
  let tCap   = 0;
  const totalLevels = FLEET_PERKS.reduce((s, p) => s + p.maxLevel, 0);
  for (let runIdx = 1; runIdx <= 120; runIdx++) {
    const progress = FLEET_PERKS.reduce((s, p) => s + (careerProfile.perkLevels[p.id] ?? 0), 0) / totalLevels;
    careerProfile.commendations += Math.round(avgComm0 * (1 - progress) + avgCommMax * progress);
    let bought = true;
    while (bought) {
      bought = false;
      const affordable = FLEET_PERKS
        .map((p) => ({ id: p.id, cost: nextPerkCost(careerProfile, p.id) }))
        .filter((x): x is { id: (typeof FLEET_PERKS)[number]['id']; cost: number } => x.cost !== null && x.cost <= careerProfile.commendations)
        .sort((a, b) => a.cost - b.cost);
      if (affordable.length > 0 && buyFleetPerk(careerProfile, affordable[0].id)) bought = true;
    }
    if (rFirst === 0 && Object.keys(careerProfile.perkLevels).length > 0) rFirst = runIdx;
    if (allPerksMaxed(careerProfile)) { tCap = runIdx; break; }
  }

  return {
    shipId, difficulty, runs: s0.runs,
    wr0: s0.winRate, wrMax: sMax.winRate, deltaWR: (sMax.winRate - s0.winRate) * 100,
    avgSector0: s0.avgSector, avgSectorMax: sMax.avgSector,
    avgComm0, avgCommMax, rFirst, tCap,
  };
}

async function runGrindEval(rootDir: string, args: CliArgs, playerShips: readonly string[]): Promise<void> {
  const t0 = Date.now();
  const purist = createDefaultProfile();
  const maxed  = maxedProfile();
  const targets: Array<{ shipId: string; difficulty: Difficulty }> = args.matrix
    ? playerShips.flatMap((shipId) => (['NORMAL', 'HARD'] as const).map((difficulty) => ({ shipId, difficulty })))
    : [{ shipId: args.ship, difficulty: args.difficulty }];

  const jobs: JobSpec[] = [];
  targets.forEach((t, idx) => {
    for (let i = 0; i < args.runs; i++) {
      jobs.push({ groupIndex: idx * 2,     shipId: t.shipId, difficulty: t.difficulty, seed: args.seed + i, metaProfile: purist });
      jobs.push({ groupIndex: idx * 2 + 1, shipId: t.shipId, difficulty: t.difficulty, seed: args.seed + i, metaProfile: maxed });
    }
  });

  console.log(`\n[Grindiness Eval] Comparing Purist (0★) vs. Max Fleet Perks (${TOTAL_PERK_COST}★) across ${targets.length} config(s) (${jobs.length} runs total)...`);
  const buckets = await runJobsParallel(rootDir, jobs, targets.length * 2, args.workers);
  const minCost = Math.min(...FLEET_PERKS.map((p) => p.costs[0]));
  const grade = (ok: boolean, label: string): string => ok ? `✓ ${label}` : `⚠ ${label}`;
  const cards: GrindScorecard[] = [];

  targets.forEach((t, idx) => {
    const c = buildGrindScorecard(t.shipId, t.difficulty, buckets[idx * 2], buckets[idx * 2 + 1]);
    cards.push(c);
    console.log(`\n=== GRINDINESS SCORECARD: ${c.shipId} | ${c.difficulty} ===`);
    console.log(`  WR_0 (Purist / 0 Perks):       ${pct(c.wr0)} (avg sector ${c.avgSector0.toFixed(2)}, avg ${c.avgComm0.toFixed(1)}★/run)`);
    console.log(`  WR_max (Max Perks ${TOTAL_PERK_COST}★):       ${pct(c.wrMax)} (avg sector ${c.avgSectorMax.toFixed(2)}, avg ${c.avgCommMax.toFixed(1)}★/run)`);
    console.log(`  ΔWR_meta (Assistance Lift):    ${c.deltaWR >= 0 ? '+' : ''}${c.deltaWR.toFixed(1)} pp   ${grade(c.deltaWR >= 10 && c.deltaWR <= 40, 'Target: +15..+35 pp')}`);
    console.log(`  R_first (Runs to 1st Perk ${minCost}★): ${c.rFirst} run(s)   ${grade(c.rFirst >= 1 && c.rFirst <= 2, 'Target: 1–2 runs')}`);
    console.log(`  T_cap (Runs to Max All Perks): ${c.tCap || '>120'} runs    ${grade(c.tCap >= 10 && c.tCap <= 28, 'Target: 12–25 runs')}`);
  });

  const elapsedS = (Date.now() - t0) / 1000;
  console.log(`\nEvaluated ${jobs.length} runs in ${elapsedS.toFixed(2)}s across ${Math.min(args.workers, jobs.length)} workers (0 tokens).`);
  if (args.jsonOut !== null) {
    const out = resolve(rootDir, args.jsonOut);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(cards, null, 2), 'utf8');
    console.log(`Grindiness JSON saved to ${args.jsonOut}`);
  }
}

async function runPerkCurve(rootDir: string, args: CliArgs): Promise<void> {
  const t0 = Date.now();
  const budgets = [0, 60, 140, 240, TOTAL_PERK_COST];
  const tiers = budgets.map((b) => ({ budget: b, ...profileAtBudget(b) }));
  const jobs: JobSpec[] = [];
  tiers.forEach((tier, idx) => {
    for (let i = 0; i < args.runs; i++) {
      jobs.push({ groupIndex: idx, shipId: args.ship, difficulty: args.difficulty, seed: args.seed + i, metaProfile: tier.profile });
    }
  });
  console.log(`\n[Perk Progression Curve] ${args.ship} | ${args.difficulty} across ${tiers.length} perk tiers (${jobs.length} runs)...`);
  const buckets = await runJobsParallel(rootDir, jobs, tiers.length, args.workers);
  const rows = tiers.map((tier, idx) => {
    const s = summarizeGroup(args.ship, args.difficulty, buckets[idx]);
    const avgComm = buckets[idx].reduce((a, r) => a + commFromReport(r), 0) / Math.max(1, buckets[idx].length);
    console.log(`  Budget ${String(tier.budget).padStart(3)}★ (spent ${String(tier.spent).padStart(3)}★, ${String(tier.levelsBought).padStart(2)} lvls): WR ${pct(s.winRate).padStart(5)} | AvgSec ${s.avgSector.toFixed(2)} | AvgScrap ${Math.round(s.avgScrapEarned)} | ${avgComm.toFixed(1)}★/run`);
    return {
      shipId: args.ship, difficulty: args.difficulty, budget: tier.budget, spent: tier.spent,
      levelsBought: tier.levelsBought, winRate: s.winRate, wins: s.wins, runs: s.runs,
      avgSector: s.avgSector, avgScrap: s.avgScrapEarned, avgComm,
    };
  });
  console.log(`Completed in ${((Date.now() - t0) / 1000).toFixed(2)}s.`);
  if (args.jsonOut !== null) {
    const out = resolve(rootDir, args.jsonOut);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(rows, null, 2), 'utf8');
    console.log(`Perk curve JSON saved to ${args.jsonOut}`);
  }
}

async function main(): Promise<void> {
  const rootDir = process.cwd();
  const args    = parseArgs(process.argv.slice(2));
  const t0      = Date.now();
  await loadLocalAssets(rootDir);

  const playerShips = (AssetLoader.getJSON<ShipTemplate[]>('ships') ?? [])
    .filter((s) => s.isPlayerShip === true)
    .map((s) => s.id);

  if (args.grindEval) {
    await runGrindEval(rootDir, args, playerShips);
    return;
  }
  if (args.perkCurve) {
    await runPerkCurve(rootDir, args);
    return;
  }

  const groups: Array<{ shipId: string; difficulty: Difficulty }> = [];
  if (args.matrix) {
    const diffs: Difficulty[] = ['EASY', 'NORMAL', 'HARD'];
    for (const shipId of playerShips) {
      for (const difficulty of diffs) groups.push({ shipId, difficulty });
    }
  } else {
    groups.push({ shipId: args.ship, difficulty: args.difficulty });
  }

  const jobs: JobSpec[] = [];
  groups.forEach((g, groupIndex) => {
    for (let i = 0; i < args.runs; i++) {
      jobs.push({ groupIndex, shipId: g.shipId, difficulty: g.difficulty, seed: args.seed + i });
    }
  });

  console.log(`Starting ${jobs.length} runs across ${Math.min(args.workers, jobs.length)} worker thread(s) (0 tokens, 100% local)...`);
  const buckets = await runJobsParallel(rootDir, jobs, groups.length, args.workers);
  const summaries = groups.map((g, idx) => summarizeGroup(g.shipId, g.difficulty, buckets[idx]));

  if (!args.matrix && args.verbose && summaries[0]?.reports.length > 0) {
    const rep = simulateRun({ shipId: args.ship, difficulty: args.difficulty, seed: args.seed, verbose: true });
    console.log(`\n--- Verbose trace: ${rep.shipId} (${rep.difficulty}, seed=${rep.seed}) ---`);
    for (const line of rep.trace) console.log(`  ${line}`);
    console.log(`Result: ${rep.deathReason} | Sector ${rep.sectorReached} | Beacons ${rep.beaconsVisited} | Scrap ${rep.scrapEarned} | Weapons [${rep.finalWeapons.join(', ')}]`);
  }

  for (const s of summaries) printSummary(s);

  const elapsedMs = Date.now() - t0;
  const throughput = jobs.length / Math.max(0.01, elapsedMs / 1000);
  console.log(`\nCompleted ${jobs.length} runs in ${(elapsedMs / 1000).toFixed(2)}s (${throughput.toFixed(1)} runs/s, ${Math.min(args.workers, jobs.length)} workers, 0 tokens).`);

  if (args.jsonOut !== null) {
    const out = resolve(rootDir, args.jsonOut);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(summaries, null, 2), 'utf8');
    console.log(`JSON report saved to ${args.jsonOut}`);
  }
  if (args.htmlOut !== null) {
    const out = resolve(rootDir, args.htmlOut);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, buildHtmlReport(summaries, elapsedMs, Math.min(args.workers, jobs.length)), 'utf8');
    console.log(`HTML report saved to ${args.htmlOut}`);
  }
}

if (isMainThread) {
  void main();
}
