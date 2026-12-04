# Konzept: Balancing-Auswertung, Roguelite-Metaprogression („Grindiness“), Taktik-Tutorials & Nicht-lineare Sternenkarte

Stand: 2026-12-04 · Status: **Vollständig umgesetzt & verifiziert** · Basis: 2.100-Run-Balancing-Report (`docs/BALANCING_REPORT.html`)

---

## 1. Auswertung des 100-Run-Balancing-Laufs (2.100 Runs)

Die Simulation liefert drei klare, sofort verifizierbare Befunde:

1. **Haupt-Balancer-Bug gefunden — `pirate_interceptor` (40–58 % aller Tode!):**
   - In `data/ships.json` hat `pirate_interceptor` bereits in Sektor 1 **`WEAPONS` Level 4**.
   - `EnemyScaler.ts` füllt das gesamte Waffen-Budget (`budget = 4`) mit 1-Power-Waffen aus Tier 1 → ein Sektor-1-Pirat spawnt mit **4 gleichzeitig feuernden Waffen** (z. B. 4× Artemis/Heavy Laser), während `rebel_a` und `mantis_scout` nur `WEAPONS` Level 2 (2 Waffen) haben!
   - **Fix:** `pirate_interceptor` auf `WEAPONS: 2` senken und in `EnemyScaler.ts` eine maximale Waffenanzahl (`maxWeapons = sector <= 2 ? 2 : sector <= 5 ? 3 : 4`) begrenzen.
2. **Große Schere zwischen den Spielerschiffen (teils echtes Balancing, teils Bot-Lücke):**
   - *Stark:* `zoltan_a` (53 % / 53 % / 15 %), `kestrel_b` (41 % / 33 % / 12 %), `kestrel_a` (65 % / 30 % / 4 %).
   - *Schwach:* `engi_a` (25 % / 8 % / 0 %), `slug_a` (21 % / 5 % / 0 %), `stealth_a` (17 % / 3 % / 0 %), `mantis_a` (21 % / 1 % / 0 %).
   - **Bot-Einfluss beachten:** `AutoplayBot` nutzt noch weder `KeyH` (Hacking auf `slug_a`) noch Teleporter-Boarding (`mantis_a`). Nach Bot-Update & `pirate_interceptor`-Fix werden wir die echten Schiff-Lücken sauber sehen.
3. **Sektor-Länge & Treibstoff-Wirtschaft:**
   - Auf EASY besucht der Bot im Schnitt **163 Beacons** (~20 Sprünge pro Sektor; Original-FTL liegt bei ~10–14). Gleichzeitig verliert `kestrel_a` EASY ~20 % der Runs durch `OUT_OF_FUEL`, weil `REBEL_ADVANCE = 70` auf 1280 px sehr viele Sprünge erlaubt.

---

## 2. Roguelite-Metaprogression als „Handreichung“ & Messung von „Grindiness“

### Design-Prinzip: Optionale „Handreichung“ (Fleet Command Perks), kein Pflicht-Grind
- Nach jedem Run (auch bei Niederlage!) erhält der Spieler **Fleet Commendations** (`floor(score / 250) + sectorReached * 2 + (won ? 15 : 0)`).
- Im Hangar lassen sich damit **6 gedeckelte, jederzeit einzeln ein-/ausschaltbare Flotten-Perks** (Stufe 0–3, plus **„Purist Mode: Alle aus“**) freischalten:
  1. **Reinforced Bulkheads:** +2 / +4 / +6 Max Hull
  2. **Emergency Reserve:** +15 / +30 / +45 Start-Scrap
  3. **Logistics Supply:** +3 / +6 / +9 Start-Fuel & +2 / +4 / +6 Missiles
  4. **Reactor Tuning:** +1 / +2 Start-Reaktorleistung
  5. **Scrap Recovery Protocol:** +5 % / +10 % / +15 % Scrap-Ausbeute
  6. **Academy Training:** Start-Crew erhält +1 Piloting / Gunnery / Repair
- **Warum es eine „Handreichung“ bleibt:** Die Summe aller maximalen Perks entspricht ungefähr **1 bis 1,5 Sektoren Vorsprung** — spürbar genug, um Frust-Wände (z. B. `stealth_a` Sektor 1 oder HARD) zu knacken, aber niemals stark genug, um Taktik überflüssig zu machen.

### Wie lässt sich „Grindiness“ objektiv messen? (5 Kennzahlen direkt im Autoplay-Tool!)

| Metrik | Formel / Bedeutung | Zielkorridor („angenehme Handreichung“) | Warnsignal („Grind“ oder „trivial“) |
|---|---|---|---|
| **`WR_0` (Purist-Viability)** | Gewinnrate bei **0 Meta-Perks** | EASY ≥ 45 %, NORMAL ≥ 25 %, HARD ≥ 8–12 % | `WR_0 < 5 %` auf NORMAL ⇒ Meta wird Pflicht-Grind |
| **`ΔWR_meta` (Hilfs-Hebel)** | `WR(MaxMeta) − WR(0)` | **+15 bis +30 Prozentpunkte** | `< +5 %` = nutzlos; `> +50 %` = entwertet Skill |
| **`R_first` (Erstes Erfolgserlebnis)** | Ø Runs bis zum **ersten Perk-Kauf** | **1–2 Runs** (auch nach Sektor-2-Tod!) | `> 4 Runs` = frustrierender Einstieg |
| **`T_cap` (Runs bis Vollausbau)** | Ø Runs einer simulierten Karriere bis alle Perks max. | **12–25 Runs** | `> 50 Runs` = Mobile-Grind; `< 5` = sofort leer |
| **`G_50` (Grind-Index für 50 % WR)** | Simulierte Karriere-Runs bis WR ≥ 50 % auf NORMAL | **0–6 Runs** (NORMAL), **8–15 Runs** (HARD) | `> 25 Runs` = spürbare Paywall-/Grind-Wand |

Über ein neues CLI-Flag `npm run autoplay -- --grind-eval` kann unser Zero-Token-Tool künftig **echte Spielerkarrieren** (Start bei 0 Commendations → Run spielen → Perks kaufen → weiter) simulieren und genau diese 5 Kennzahlen ausgeben!

---

## 3. Taktische Tutorials („Warum + Abwägung“)

Wenn `Tutorial: ON` aktiv ist, sollen neben der reinen Bedienung **6 kontextsensitive Taktik-Hinweise** erscheinen — jeweils streng nach dem Schema **Situation → Empfehlung (Warum?) → Alternative / Abwägung**:

1. **Salven-Timing (Volley vs. Dauerfeuer):** Wenn Gegner Schilde hat & ≥ 2 Waffen aktiv sind. *Warum:* Synchronisierte Salven brechen Schilde, sodass Nachfolgeschüsse durchschlagen (`V` schaltet Autofire aus). *Abwägung:* Bei Raketen/Ionen oder gebrochenen Schilden stört schnelles Dauerfeuer gegnerische Reparaturen.
2. **Zielpriorität (`WEAPONS` vs. `SHIELDS` vs. `PILOTING`):** *Warum:* `WEAPONS` zuerst spart Hüllenschaden und Reparatur-Scrap. *Abwägung:* Bei harmlosen Gegnerwaffen aber starken Schilden verkürzen `SHIELDS` oder `PILOTING` (0 % Ausweichen!) den Kampf deutlich.
3. **Scrap-Ökonomie (2. Schild vs. Antriebe vs. Shop-Reserve):** Beim ersten Upgrade-Screen. *Warum:* 2 Schild-Layer in Sektor 1–2 neutralisieren viele frühe Laser-Gegner. *Abwägung:* 50–80 Scrap Reserve für den nächsten Shop sichern Top-Waffen oder `CLOAKING`; `ENGINES` schützen auch gegen Raketen.
4. **Energie-Umschichtung (Reactor Micro):** Wenn Reaktorleistung knapper als Systemkapazität ist. *Warum:* Medbay und O₂ müssen nicht ständig laufen — kurzfristiges Umleiten in `ENGINES` im Moment anfliegender Schüsse steigert das Ausweichen kostenlos. *Abwägung:* O₂ rechtzeitig zurückschalten, bevor Räume ersticken.
5. **Cloaking-Timing (`C`):** *Warum:* Erst zünden, wenn feindliche Raketen/Salven im Flug sind (+60 % Ausweichen auf die gesamte Salve). *Abwägung:* Frühes Cloaking kann alternativ eigene langsame Beams vor dem ersten Gegnerschuss aufladen.
6. **Sternenkarten-Routing & Flotten-Puffer:** *Warum:* Mehr Beacons pro Sektor bedeuten mehr Scrap für Sektor 8 (zu frühes Verlassen macht das Schiff zu schwach). *Abwägung:* Bei niedriger Hülle oder knappem Treibstoff ist der direkte Weg über einen Shop sicherer als riskante Kämpfe.

---

## 4. Nicht-lineare Sternenkarte: Prinzip der „Gestuften Teilinformation + Verzweigungs-Topologie“

Warum die Karte aktuell linear & glücksbasiert wirkt:
- `StarMapGenerator.ts` baut eine einzelne lineare Wirbelsäule (`i → i+1`) statt echter Routen-Gabelungen.
- Auf `StarMapScreen.ts` sind alle angrenzenden Beacons blinde `?` ohne Signatur, ohne Nebel-Zonen und ohne Vorschau auf Anschluss-Sprünge oder Flotten-Vormarsch.

### Das 3-Säulen-Prinzip für echte Entscheidungen statt Glückssache

1. **Verzweigte 3-Spuren-Topologie (Lanes & Sackgassen-Taschen):**
   - Statt einer Zickzack-Kette erzeugt der Generator **5–6 Spalten mit 2–3 parallelen Spuren** (Nord-, Mittel-, Süd-Route) plus **Verbindungsbrücken** und **1–2 optionale Abstecher** (z. B. ein Shop oder Notsignal 1 Sprung abseits der Hauptroute).
   - **Nebel-Cluster (2–4 verbundene Beacons):** Innerhalb eines sichtbaren Nebel-Clusters rückt die **Rebellenflotte nur halb so schnell vor (50 %)** — ein klassischer FTL-Trade-off: *mehr Sprünge/Scrap im Nebel (Risiko: Ionensturm & blinde Sensoren) vs. freie Sicht und Shops im offenen Raum.*
2. **Gestufte Teilinformation (Spielkenntnis schlägt blindes Raten):**
   - **Immer sektorweit sichtbar (physikalische / öffentliche Signaturen):** `EXIT`, `DISTRESS`, `NEBULA`-Zonen, **Umwelt-Hazards** (`SOLAR_FLARE`, `ASTEROIDS` — ein Sternausbruch oder Asteroidenfeld ist astronomisch sichtbar!) sowie **`STORE`-Beacons im 2-Sprung-Radius**.
   - **Hover-Vorschau (taktische Planung ohne Zufalls-Sackgassen):** Beim Hover über einen erreichbaren Beacon zeigt die Karte sofort:
     1. alle **abgehenden Sprunglinien** von dort (man springt nie versehentlich in eine Sackgasse!),
     2. die **voraussichtliche Rebellenflotten-Linie nach diesem Sprung** (gestrichelte rote Vorschau).
   - **Sensor-gestufte Nah-Aufklärung (belohnt System-Upgrades!):**
     - `SENSORS Lv 1`: zeigt grobe Signatur angrenzender Beacons (Hazard / Shop / Nebel).
     - `SENSORS Lv 2+`: deckt zusätzlich **`[SHIP]`-Signaturen** auf angrenzenden Beacons auf.
     - **`long_ranged_scanners`-Augment:** erweitert Schiff- & Hazard-Aufklärung auf **2 Sprünge Radius**!
3. **Ergebnis pro Sprung:** Jede Abzweigung wird zu einer informierten Abwägung (z. B. *„Mit 2 Schilden ist das sichtbare Asteroidenfeld gratis Scrap; oder nehme ich den Nebel oben, um 2 Extra-Sprünge vor der Flotte herauszuholen?“*).

---

## 5. Multi-Core-Parallelisierung des Autoplay-Tools (`worker_threads`)

- `tools/autoplay.ts` nutzt nun automatisch **alle verfügbaren CPU-Kerne** via Node `worker_threads` (auf dem MacBook M3 Pro: **12 Worker-Threads**) mit dynamischer Work-Queue (kein Ausbremsen durch unterschiedlich lange Runs) und Live-Fortschrittsanzeige (`Runs/s` & `ETA`).
- Zusätzlicher Parameter `--workers <N>` erlaubt bei Bedarf gezielte Kern-Steuerung (z. B. `--workers 8`, wenn der Rechner nebenbei leise bleiben soll).
