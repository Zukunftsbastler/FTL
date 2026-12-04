# FTL-Clone — Multi-Round Balancing & Grindiness Campaign Log

- **Datum:** 2026-12-04
- **Hardware:** MacBook M3 Pro (12 logische Kerne, 36 GB RAM)
- **Tool:** Lokaler Multi-Core Headless Autoplay Simulator ([tools/autoplay.ts](../tools/autoplay.ts), `worker_threads`, **0 LLM-Tokens**)
- **Gesamtvolumen:** **9.720 simulierte Runs** über 3 iterative Runden + Multi-Seed-Validierung + 7-Schiffe-Grindiness-Matrix + Multi-Tier-Perk-Kurven
- **Visuelles Dashboard (100 % eigenständig & offline):** [BALANCING_REPORT.html](BALANCING_REPORT.html)

---

## 1. Versuchsaufbau (3 Runden + Multi-Seed + Unseen Validation)

| Phase | Umfang | Seeds | Zweck |
|---|---:|---|---|
| **Runde 1 (Baseline)** | 2.520 Runs + 240 Grind | `1001..1060` (Block A) & `50001..50060` (Block B) | Ausgangszustand (Commit `ad05f74`) messen & Bottlenecks lokalisieren |
| **Runde 2 (Mid-Check)** | 1.260 Runs | `1001..1060` (gepaarter A/B-Vergleich) | Wirkung der ersten Anpassungswelle prüfen & Rest-Anomalien isolieren |
| **Runde 3 (Final 3-Seed)** | 3.780 Runs | `1001..1060`, `50001..50060`, **ungesehen `90001..90060`** | Statistische Stabilität (`σ`) & Schutz gegen Seed-Overfitting belegen |
| **Grindiness-Matrix** | 1.120 Runs | `1001..1040` × alle 7 Schiffe × NORMAL & HARD | Purist (`0★`) vs. Max Fleet Perks (`367★`), `ΔWR_meta`, `R_first`, `T_cap` |
| **Multi-Tier-Perk-Kurven** | 800 Runs | `0★`, `60★`, `140★`, `240★`, `367★` (4 Schiffe/Diffs) | Glätte der Roguelite-„Handreichung“ über 5 Progressionsstufen prüfen |

---

## 2. Zentrale Befunde & durchgeführte Anpassungen

### Runde 1 → Runde 2 (Strukturelle Spiel- & Economy-Fixes)
1. **Rebellenflotten-Pacing (`src/game/logic/StarMapNavigation.ts`):** `REBEL_ADVANCE` von `70` → `105` erhöht. Zuvor erlaubte ein Sektor `21–26` Sprünge (`~170` Beacons/Run), was **456 `OUT_OF_FUEL`-Tode (18,1 %)** auslöste und den Routenentscheidungen auf der Sternenkarte den Druck nahm. Jetzt sind Sektoren authentische `13–14` Sprünge lang (mit `+2–3` Bonus-Sprüngen über Nebula-Cluster).
2. **Store-Wirtschaft & `stealth_a`-Schild-Fix (`src/game/world/StoreGenerator.ts`, `src/game/logic/StorePurchase.ts`):**
   - Store-Ressourcenpakete auf praxisnahe FTL-Mengen erhöht: `Fuel +2 / +5` (gesamt 7 statt 4), `Hull Repair +4 / +8` (gesamt 12 statt nur 2 HP pro Store!), `Missiles +4`, `Drone Parts +3`.
   - `SHIELDS` ab **Sektor 1** im Store verfügbar (`120` Scrap statt erst ab Sektor 2) und bei Kauf direkt auf **Stufe 2** installiert (sofort 1 nutzbare Schildblase statt 0).
3. **Flaggschiff-Phasenübergang (`src/game/logic/FinalBattle.ts`):** `retreatFlagshipOnMap` setzt `target.hazard = null`, damit Phase 2/3 nie versehentlich in einem `ION_STORM` spawnen.
4. **Start-Loadouts (`data/ships.json`):**
   - `slug_a`: `WEAPONS` Lv `4 → 5`, Reaktor `8 → 9` (damit `burst_laser_1` + `breach_missile` = 5 Energie zusammen betrieben werden können) + 3. Crew-Mitglied `Nyx` (Eng./Repair) — senkte `slug_a`-Crew-Wipes von 36 auf nahe 0.
   - `mantis_a`: `WEAPONS` Lv `2 → 3`, Reaktor `8 → 9`, Startwaffen `["burst_laser_1", "artemis_missile"]` (spielbar gegen 1-Schild-Automaten).
   - `stealth_a`: Reaktor `8 → 9`, Start-Scrap `0 → 30` (glättet den Sektor-1-Schild-Kauf).
5. **HARD-Sektor-Gating (`src/game/logic/EnemyScaler.ts`, `src/game/logic/RunSetup.ts`):** Gegnerische `DRONE_CONTROL`-/`CLOAKING`-Injektion an den realen Sektor (`sector >= 2` / `>= 3`) gekoppelt; moderate HARD-Startvorräte (`10 Scrap, 12 Fuel, 8 Missiles, 2 Drone Parts`).

### Runde 2 → Runde 3 (Feintuning & Simulator-Korrekturen)
1. **Waffen-Scoring-Bug im Bot (`src/game/sim/AutoplayBot.ts`):** Zuvor erreichte keine Waffe in `data/weapons.json` die Kaufschwelle `52` (Bestwert war `41,5` für `flak_1`), sodass der Bot nie Waffen im Store kaufte (`kestrel_b` blieb den ganzen Run auf `4× heavy_laser_1`). Nach Neukalibrierung stieg `kestrel_b` EASY von `31,7 %` → **`76,7 %`** (0 Stalemates).
2. **Ion-Storm-Energiepriorität, Teleporter & Flaggschiff-Targeting (`AutoplayBot.ts`, `RunSimulator.ts`):** Gestufte Energieverteilung (verhindert 0-Waffen-Deadlock im Ionensturm), `SHIELDS`-First-Targeting gegen 3-Schild-Gegner, Flaggschiff-Kampf-Timeout `140 s → 240 s`, sowie vollständige `TeleportSystem`-Integration (Boarding + Rückruf) und Drohnen-Energie-Reservierung.
3. **Engi-A-Feintuning (`data/ships.json`) & Store-System-Rate (`StoreGenerator.ts`):** `engi_a` nach dem Drohnen-Fix auf `WEAPONS Lv 3` belassen (verhindert Überstärke auf NORMAL); System-Angebotswahrscheinlichkeit in Stores `65 % → 80 %`; Bot reserviert 120 Scrap auf schildlosen Schiffen bis `SHIELDS` gekauft sind.
4. **CLI-Erweiterung (`tools/autoplay.ts`):** Neue Modi `--grind-eval --matrix` (alle 7 Schiffe × NORMAL/HARD in einem Durchlauf inkl. `--json`) und `--perk-curve` (5 Commendation-Stufen).

---

## 3. Finale 3-Seed-Ergebnisse (3.780 Runs, 180 Runs pro Zelle, Purist `0★`)

| Schiff | EASY (180) | NORMAL (180) | HARD (180) | Seed-Stabilität `σ` (E / N / H) | Ø Sektor (N) | Ø Beacons (N) |
|---|---:|---:|---:|---|---:|---:|
| **Kestrel A** | **75,6 %** | **28,9 %** | **5,0 %** | `6,8 / 3,4 / 1,4 pp` | 7,71 | 102,1 |
| **Red-Tail (Kestrel B)** | **76,7 %** | **31,7 %** | **10,6 %** | `2,7 / 2,4 / 2,1 pp` | 7,67 | 100,9 |
| **The Torus (Engi A)** | **79,4 %** | **13,9 %** | **0,0 %** | `3,4 / 2,1 / 0,0 pp` | 5,87 | 74,9 |
| **Gila Monster (Mantis A)** | **42,8 %** | **8,3 %** | **0,6 %** | `2,8 / 1,4 / 0,8 pp` | 6,38 | 80,1 |
| **The Nesasio (Stealth A)** | **46,1 %** | **6,7 %** | **0,0 %** | `2,1 / 1,4 / 0,0 pp` | 4,86 | 59,2 |
| **Man of War (Slug A)** | **70,0 %** | **26,7 %** | **4,4 %** | `4,9 / 2,4 / 1,6 pp` | 7,27 | 94,7 |
| **Adjudicator (Zoltan A)** | **43,3 %** | **13,3 %** | **3,9 %** | `7,2 / 4,7 / 0,8 pp` | 7,11 | 91,6 |

- **Systemische Verbesserungen (R1 → R3):** `OUT_OF_FUEL`-Anteil von **18,1 % → ~5,8 %**, Flaggschiff-`STALEMATE`-Anteil von **5,8 % → ~2,0 %**.
- **Unseen-Seed-Validierung (`90001`):** Alle 21 Zellen liegen innerhalb der regulären Binomial-Streuung der Blöcke `1001` & `50001` — kein Seed-Overfitting.

---

## 4. Roguelite Grindiness Matrix (alle 7 Schiffe × NORMAL & HARD, 1.120 Runs)

| Schiff | Diff | WR₀ (Purist `0★`) | WR_max (`367★`) | ΔWR_meta | R_first | T_cap |
|---|---|---:|---:|---:|---:|---:|
| Kestrel A | NORMAL | 30,0 % | **67,5 %** | **+37,5 pp** | 1 Run | 15 Runs |
| Kestrel A | HARD | 5,0 % | **27,5 %** | **+22,5 pp** | 1 Run | 20 Runs |
| Kestrel B | NORMAL | 27,5 % | **82,5 %** | **+55,0 pp** | 1 Run | 15 Runs |
| Kestrel B | HARD | 7,5 % | **42,5 %** | **+35,0 pp** | 1 Run | 17 Runs |
| Engi A | NORMAL | 15,0 % | **80,0 %** | **+65,0 pp** | 1 Run | 17 Runs |
| Engi A | HARD | 0,0 % | **30,0 %** | **+30,0 pp** | 1 Run | 27 Runs |
| Mantis A | NORMAL | 7,5 % | **40,0 %** | **+32,5 pp** | 1 Run | 20 Runs |
| Mantis A | HARD | 2,5 % | **17,5 %** | **+15,0 pp** | 1 Run | 25 Runs |
| Stealth A | NORMAL | 5,0 % | **32,5 %** | **+27,5 pp** | 1 Run | 24 Runs |
| Stealth A | HARD | 0,0 % | **7,5 %** | **+7,5 pp** | 1 Run | 34 Runs |
| Slug A | NORMAL | 22,5 % | **65,0 %** | **+42,5 pp** | 1 Run | 16 Runs |
| Slug A | HARD | 7,5 % | **22,5 %** | **+15,0 pp** | 1 Run | 23 Runs |
| Zoltan A | NORMAL | 7,5 % | **55,0 %** | **+47,5 pp** | 1 Run | 18 Runs |
| Zoltan A | HARD | 5,0 % | **10,0 %** | **+5,0 pp** | 1 Run | 25 Runs |

### Multi-Tier-Perk-Kurven (800 Runs, `0★ → 60★ → 140★ → 240★ → 367★`)
- **Kestrel A (NORMAL):** `30,0 % → 30,0 % → 45,0 % → 52,5 % → 67,5 %`
- **Kestrel A (HARD):** `5,0 % → 10,0 % → 20,0 % → 17,5 % → 27,5 %`
- **Stealth A (NORMAL):** `5,0 % → 5,0 % → 15,0 % → 32,5 % → 32,5 %`
- **Mantis A (NORMAL):** `7,5 % → 22,5 % → 17,5 % → 32,5 % → 40,0 %`

**Fazit zur Grindiness:** Alle 7 Schiffe sind bereits im **Purist Mode (`0★`)** auf EASY & NORMAL schlagbar; gleichzeitig öffnen die Fleet Perks als optionale „Handreichung“ über ca. **15–25 Runs** (`R_first = 1 Run`) auch schwierige Schiffe (`stealth_a`, `mantis_a`) und den **HARD-Modus** für jedes einzelne Schiff.

---

## 5. Optionale nächste Feintuning-Ansätze (falls gewünscht)
- **`zoltan_a` NORMAL/HARD Treibstoff-Abrieb:** `zoltan_a` hat noch ~15–20 % `OUT_OF_FUEL`-Anteil, weil `halberd_beam + leto_missile` gegen 2-Schild-Gegner bei leerer Raketenmunition länger braucht (weniger Kämpfe → weniger Fuel-Drops). Ein kleiner Start-Boost (`missiles: 12` statt `10`) oder `leto_missile → artemis_missile` würde das sanft glätten.
- **Fleet-Perk-Obergrenze für starke Schiffe:** Auf `kestrel_b` / `engi_a` NORMAL heben Max-Perks die Win-Rate auf `80 %+` (`+55..+65 pp`). Falls das zu großzügig wirkt, ließe sich `scrap_yield` von `+5 %/Stufe` auf `+4 %/Stufe` oder `reserve` von `+15/Stufe` auf `+12/Stufe` leicht drosseln.
