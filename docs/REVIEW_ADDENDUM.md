# Code-Review-Analyse — Ergänzung zu `REVIEW_TASKS.md` (2026-12-03)

Dieses Dokument ergänzt [REVIEW_TASKS.md](./REVIEW_TASKS.md) (Stand nach Abschluss von Phase 1 und Phase 2, Commit `3ba63ca`) um alle **darüber hinaus gefundenen** Bugs, Lücken in bestehenden P1/P2-Fixes, Daten-Integritätsprobleme, Architektur-/Performance-Schwächen und Testlücken.

Bereits in `REVIEW_TASKS.md` erledigte Punkte (P1-1 bis P1-19, P2-1 bis P2-6) sowie die dort bereits offenen UI-/Visual-Tasks (P3-1 bis P3-4, Housekeeping) werden **nicht wiederholt** — außer dort, wo ein P1/P2-Fix nachweislich noch Lücken hat oder die technische Ursache eines P3-Punktes geklärt wurde.

---

## Vorab-Hinweis: Aktueller Working-Tree-Zustand (WIP P3-1)

Auf Branch `review/phase-1-fixes` liegen aktuell uncommittete Änderungen für **P3-1** (`src/engine/ui/Theme.ts`, `UIRenderer.ts`, `UITypes.ts`, `PanelWidgets.ts`, `Renderer.ts`, `main.ts`, `package.json`):

- `npx tsc --noEmit` schlägt derzeit mit **25 Fehlern in 10 Dateien** fehl (`CombatHudLayout.ts`, `PowerPanelRenderSystem.ts`, `WeaponBarRenderSystem.ts`, `TutorialSystem.ts`, `EventScreen.ts`, `HangarScreen.ts`, `SectorMapScreen.ts`, `ShipOverviewScreen.ts`, `StarMapScreen.ts`, `StoreScreen.ts`), weil `alpha` und `lightBg` aus `SciFiPanelOptions` sowie alte Exporte (`BUTTON_DISABLED`, `DIM_COLOR`, `ROW_F`, `TITLE_F`) aus `PanelWidgets.ts` entfernt wurden.
- Zur Laufzeit zeichnet `UIRenderer.drawSciFiPanel` bereits immer dunkel (`rgba(22,31,47,0.94)`), sodass noch nicht migrierter dunkler Text (`#001830`) in `WeaponBarRenderSystem`, `StarMapScreen`, `HangarScreen` und `SectorMapScreen` dunkel-auf-dunkel kaum lesbar ist.
- Alle **41 Testdateien / 240 Tests** (`npm test`) laufen grün.

Die folgenden Punkte beziehen sich auf den eigentlichen Code- und Datenbestand unabhängig von diesem halbfertigen P3-1-Umbau.

---

## Übersicht nach Priorität

| Kategorie | Anzahl | Bedeutung |
| --- | ---: | --- |
| **K — Muss behoben werden (Kritisch)** | 8 | Hard-Softlocks, permanente Spielfehler, WebGL-Abstürze, kaputte Event-Daten |
| **H — Sollte behoben werden (Hoch)** | 20 | Schwere Kampf-, KI-, Simulations-, Kampagnen-, Input- und Render-Bugs |
| **M — Sollte/Könnte verbessert & optimiert werden (Mittel)** | 14 | Mechanik-Genauigkeit, Balancing/Exploits, 60-FPS-Performance, Deploy & Testlücken |
| **N — Könnte optimiert & aufgeräumt werden (Niedrig)** | 4 | Detail-Polish, Dead Code, Architektur-Hygiene, Doku & Tooling |

---

## 1. Muss behoben werden (Kritisch — Game-Breaker & Blocker)

### K-1. Hard-Softlock am Sektor-8-EXIT — Kampagne nicht gewinnbar
- **Dateien:** `src/game/world/SectorGenerator.ts:21,28-39`, `src/game/logic/StarMapNavigation.ts:80`, `src/game/scenes/StarMapScene.ts:57`, `src/game/scenes/SectorSelectionScene.ts:18-30`, `src/game/ui/SectorMapScreen.ts:53,202-214`, `src/engine/GameState.ts:5-14`, `data/sectors.json:47-56`
- **Ursache:** Sektor 8 (`the_last_stand`) wird mit `nextNodeIds: []` erzeugt. Beim Sprung auf den EXIT-Beacon wechselt `StarMapScene.arrive()` bedingungslos nach `SECTOR_MAP_SELECTION`. Dort ist `reachable` leer und es existiert weder ein Zurück- noch ein Kampagnensieg-Button. Außerdem wurde `rebel_flagship_phase_1` in P1-12 entfernt, `data/sectors.json:55` referenziert nicht existierende Events (`event_boss_phase_1`, `event_federation_help`), `StoryTemplate.finaleEvent` wird nirgends ausgewertet und `GameState` kennt keinen Kampagnen-Sieg-Screen.
- **Auswirkung:** Das Spiel friert beim Erreichen des Sektor-8-Ausgangs dauerhaft ein; ein Run kann nie gewonnen werden.

### K-2. Subsystem-Stromfalle: `PILOTING` wird nach 1 Schaden, 1 Ion-Treffer, Ion Storm oder Zoltan-Durchgang für den Rest des Runs unbestrombar
- **Dateien:** `src/game/world/ShipFactory.ts:27,178-187`, `src/game/logic/PowerPanel.ts:41,69`, `src/game/logic/SystemDamage.ts:60-72`, `src/game/logic/IonStorm.ts:12-15,40-50`, `src/game/systems/ZoltanPowerSystem.ts:53-57`, `src/game/logic/ShipUpgrades.ts:23-33`, `src/game/systems/EvasionSystem.ts:50-51`, `src/game/systems/FtlDriveSystem.ts:38`
- **Ursache:** `PowerPanel.ts:41` behandelt `PILOTING`, `SENSORS` und `DOORS` als reaktorunabhängige Subsysteme (`SUBSYSTEM_TYPES`) und blendet sie im Power-Panel aus. `ShipFactory` bestromt `PILOTING` beim Spawn aber trotzdem aus dem Reaktor. Sobald `PILOTING` 1 Schaden, 1 Ion-Treffer, einen Ion Storm (`POWER_LOSS_ORDER` enthält `'PILOTING'`) oder einen durchlaufenden Zoltan abbekommt, fällt `currentPower` auf `0` (zurück in den Reaktor). Reparatur, Ion-Abbau und Upgrades erhöhen nur `maxCapacity`, nie `currentPower`.
- **Auswirkung:** Da es keine UI zum Wiedereinschalten von `PILOTING` gibt, sinken Ausweichchance (`EvasionSystem`) und FTL-Ladung (`FtlDriveSystem`) **für den gesamten restlichen Run dauerhaft auf 0 %** (außer ein Zoltan steht permanent im Cockpit).
- **Lösungsrichtung:** Subsysteme wie im Original konsequent vom Reaktor entkoppeln: `PILOTING`, `SENSORS` und `DOORS` ziehen keinen Reaktorstrom, ihre wirksame Stufe entspricht direkt ihrer unbeschädigten, nicht-ionisierten Kapazität (`maxCapacity`), und `IonStorm`/`ZoltanPowerSystem` fassen sie nicht an.

### K-3. Kein spielbares Schiff kann im Store jemals ein System kaufen
- **Dateien:** `data/ships.json:15-23,212-218`, `src/game/logic/StorePurchase.ts:17,51-65`
- **Ursache:** `StorePurchase.purchaseBlock()` sperrt Systemkäufe mit `'NO_ROOM'` (`FULL`), wenn `findEmptyRoom()` keinen Raum ohne `SystemComponent` findet. Beide spielbaren Schiffe haben jedoch **keinen einzigen freien Raum**:
  - `kestrel_a`: 7 Räume, alle 7 belegt (`PILOTING`, `SHIELDS`, `WEAPONS`, `MEDBAY`, `ENGINES`, `OXYGEN`, `CLOAKING`).
  - `slug_cruiser`: 5 Räume, alle 5 belegt (`PILOTING`, `SHIELDS`, `WEAPONS`, `ENGINES`, `OXYGEN`).
- **Auswirkung:** Jedes im Store angebotene System (`TELEPORTER`, `DRONE_CONTROL`, `CLOAKING`, `MEDBAY`, `SHIELDS`) ist permanent `FULL`. Teleporter und Drohnenkontrolle sind im normalen Spielverlauf unerreichbar.

### K-4. Systematische Schema-Fehler in `data/events.json` brechen stillschweigend dutzende Events, Quests, Story-Beats & Belohnungen
- **Dateien:** `data/events.json`, `src/game/data/EventTemplate.ts:5-87`, `src/game/logic/EventChoices.ts:35-65`, `src/game/logic/RewardApplier.ts:45-62`, `src/game/ui/EventScreen.ts:143-156`
- **Verifizierte Befunde:**
  1. **8 Events mit Top-Level-`triggerCombatWithShipId` ignoriert:** `sq_beat_3`, `sq_beat_8`, `ss_beat_4`, `sbait_beat_2`, `so_beat_2`, `sz_beat_3`, `distress_colony_rescue`, `puzzle_derelict_fail` tragen `triggerCombatWithShipId` auf Event- statt Choice-Ebene. `EventChoices.ts:48` prüft nur `choice.triggerCombatWithShipId` → Klick auf „Defend yourself!“ landet kommentarlos auf der Sternenkarte ohne Kampf.
  2. **18 Choices mit `nextEvent` statt `nextEventId`:** u. a. alle 4 Antworten von `puzzle_derelict_start` (das gesamte Alien-Rätsel tut nichts) sowie `sq_beat_2[1]`, `sq_beat_5[1]`, `sb_beat_1[1]`, `ss_beat_1[1]`, `ss_beat_5[1]`, `sr_beat_1[1]`, `st_beat_1[1]`, `st_beat_2[1]`, `sbait_beat_4[1]`, `so_beat_1[1]`, `sp_beat_1[1]`, `sz_beat_1[1]`, `sa_beat_1[1]`, `distress_colony_rescue[1]`.
  3. **8 Choices mit `reward` UND `nextEvent`:** Selbst nach Korrektur des Schlüssels gibt `EventChoices.ts:62-63` `REWARD` zurück, bevor `nextEventId` geprüft wird — der Folge-Event wird verworfen.
  4. **7 Choices mit `setFlags` (Array) statt `setFlag` (String):** `sq_beat_1[1]`, `sq_beat_7[1]`, `sb_beat_5[1]`, `sb_beat_7[1]`, `ss_beat_5[1]`, `sr_beat_5[1]`, `quest_smuggler_start[0]` speichern ihre Story-Flags nie in `run.narrativeFlags`.
  5. **7 Choices mit `reward.droneParts` verloren:** `EventReward` und `RewardApplier.applyEventReward()` (sowie `EventScreen`) kennen kein `droneParts` (`abandoned_station[0]`, `fire_station_engi[0]`, `spiders_success[0]`, `sq_beat_4[1]`, `sr_beat_3[1]`, `so_beat_4[1]`, `quest_smuggler_finish[0]`).
  6. **2 Choices mit ungültigem `"weapons": 1` statt `weaponId`:** `sb_beat_3[1]` und `puzzle_derelict_success[0]` vergeben keine Waffe.
  7. **11 Choices mit unbehandeltem `triggersMap: true`:** `sq_beat_5_scan[0]` sowie alle 10 Story-Finales (`sq_finale`–`sa_finale`).
- **Auswirkung:** Ein Großteil der geschriebenen Story-, Rätsel- und Distress-Inhalte funktioniert nicht wie beabsichtigt. Empfehlung: JSON-Schema-Validierungstest (analog zu `ShipTemplates.test.ts`) für alle `data/*.json` hinzufügen.

### K-5. WebGL2-Context-Leak bis zum Browser-Limit in `BackgroundGenerator`, `PlanetGenerator` und `ShipGenerator`
- **Dateien:** `src/game/world/BackgroundGenerator.ts:164-243`, `src/game/world/PlanetGenerator.ts:187-260`, `src/game/world/ShipGenerator.ts:216-324`, `src/game/ui/HangarScreen.ts:46-49`, `src/game/ui/StarMapScreen.ts:136-145`, `src/game/systems/render/HullRenderSystem.ts:59-67`
- **Ursache:** Im Gegensatz zu `ExplosionGenerator.ts:267-268` und `ShieldGenerator.ts:165-166` (die auf ein 2D-Canvas kopieren und `WEBGL_lose_context` aufrufen) geben diese drei Generatoren das WebGL2-Canvas selbst mit `preserveDrawingBuffer: true` zurück und geben den Context **nie** frei. Bereits nach Spielstart + erstem Kampf sind 4 permanente WebGL2-Contexts aktiv; jeder neue Gegner (`HullRenderSystem`) und jeder Sektorwechsel legt weitere an. Im Hangar regeneriert `HangarScreen.ts:46-49` zudem bei **jedem Resize-Frame** einen neuen WebGL2-Context (1 Sekunde Fensterziehen = 10–30 lebende Contexts).
- **Auswirkung:** Browser begrenzen aktive WebGL-Contexts (typ. 8–16) und zerstören den ältesten Context zwangsweise (`Too many active WebGL contexts`). Schiffshüllen, Planeten oder Sternenkarten-Hintergründe verschwinden plötzlich komplett.
- **Lösungsrichtung:** Nach dem Rendern auf ein normales 2D-`<canvas>` blitten und `gl.getExtension('WEBGL_lose_context')?.loseContext()` aufrufen (oder einen gemeinsamen Offscreen-WebGL2-Scratch-Canvas wiederverwenden).

### K-6. Boarding unvollständig (Lücke in P1-6 / P1-19): kein Nahkampf, keine Sabotage, kein Rück-Teleport, und eigene Boarder sind unsichtbar
- **Dateien:** `src/game/systems/TeleportSystem.ts:38-119`, `src/game/systems/render/CrewRenderSystem.ts:26-30`, `src/game/systems/render/CrewRosterRenderSystem.ts:32-36`, `src/game/systems/CrewSystem.ts:23-63`, `src/game/scenes/CombatScene.ts:51-68`
- **Ursache:**
  1. `CrewRenderSystem.ts:29` überspringt alle Crew-Entities auf Schiffen mit `Faction === 'ENEMY'` statt nach `crewFaction(world, entity)` zu prüfen → **teleportierte Spieler-Boarder (und ihr Auswahlring) sind auf dem Gegnerschiff völlig unsichtbar**; gegnerische Boarder auf dem Spielerschiff würden hingegen wie eigene Crew aussehen.
  2. `CrewRosterRenderSystem.ts:34` filtert ebenfalls nach `Owner.shipEntity !== player.entity` → eigene Boarder verschwinden aus dem Roster, gegnerische Intruder tauchen dort auf.
  3. Kein System implementiert Crew-gegen-Crew-Nahkampf oder System-Sabotage durch Boarder (`CrewRaceStats.combatDamage` und `skills.combat` werden nirgends gelesen).
  4. `TeleportSystem.teleportSelectedCrew()` selektiert nur Crew auf `playerShipEntity` — es gibt keine Rückhol-Funktion für Boarder.
- **Auswirkung:** Boarding ist optisch und spielmechanisch nicht nutzbar (P1-19-Steuerung greift im Blindflug).

### K-7. Gegner-KI weist nach Schaden, Ion-Abbau oder Ion Storm nie wieder Reaktorstrom zu — Ion Storms entwaffnen fast alle Gegner
- **Dateien:** `src/game/systems/EnemyAISystem.ts:42-81`, `src/game/logic/SystemDamage.ts:60-72`, `src/game/logic/IonStorm.ts:12-15,32-49`, `data/ships.json`
- **Ursache:** Gegner-Systeme werden nur einmalig beim Spawn in `ShipFactory.ts:178-187` bestromt. Wenn `syncCapacity` oder `applyIonStorm` Energie in den gegnerischen Reaktor zurückbucht, ruft `EnemyAISystem` niemals `allocatePower` auf. Zudem entzieht `IonStorm.ts:12-15` als erstes Kernsystem `'WEAPONS'`.
- **Auswirkung:**
  1. Ein einziger 1-Ion-Treffer schaltet den getroffenen Gegner-Systembalken für den **gesamten restlichen Kampf** ab (1 Ion auf `OXYGEN` erstickt die Gegner-Crew; 1 Ion auf `PILOTING` hält die gegnerische Ausweichchance dauerhaft auf 0 %).
  2. Von der Gegner-Crew reparierte Systeme bleiben dauerhaft bei `0` Strom.
  3. In jedem Ion Storm verlieren `rebel_a`, `rebel_fighter`, `auto_scout`, `mantis_scout` und `auto_assault` sofort ihren Waffenstrom und können keinen einzigen Schuss abgeben.

### K-8. Crew-Totalverlust auf der Sternenkarte, in Events oder bei Hull-Kill-Sieg löst kein `GAME_OVER` aus (Lücke in P1-5)
- **Dateien:** `src/game/scenes/StarMapScene.ts:23-26`, `src/game/scenes/EventScene.ts:35-44,64-67`, `src/game/scenes/VictoryScene.ts:24-27`, `src/game/systems/VictorySystem.ts:114-120`
- **Ursache:**
  1. `StarMapScene.update()` lässt `oxygen` und `crew` weiterlaufen — auf einem Bildschirm ohne Schiffsdarstellung, ohne Tür-/Stromsteuerung und ohne `RepairSystem` (Feuer/Breach unlöschbar, Medbay heilt nicht) — prüft aber nie auf 0 lebende Crew.
  2. `EventScene.playerDestroyed()` prüft nur `player.ship.currentHull <= 0`, nicht aber Crew-Verlust durch `loseCrewMember` (`spiders_fail`) oder `crewDamage` (`madman_sabotage`).
  3. Ist das letzte lebende Spieler-Crewmitglied als Boarder auf dem Gegnerschiff und dessen Hülle fällt auf 0, löst `VictorySystem` `VICTORY` aus, `VictoryScene` löscht den Boarder in `destroyEnemyShip()` und wechselt mit **0 Crew** auf die Sternenkarte.
- **Auswirkung:** Crew kann ungesehen auf der Sternenkarte ersticken/verbrennen; danach navigiert der Spieler mit einem Geisterschiff (0 Crew) weiter, bis der nächste Kampf in Frame 1 sofort `GAME_OVER` auslöst.

---

## 2. Sollte behoben werden (Hoch — Gameplay-, Logik- & Architekturfehler)

### Kampf, Waffen, Drohnen, Tarnung & KI

#### H-1. FTL-Escape leakt Gegner-Schiff/Projektile/Boarder, umgeht `GAME_OVER`, ignoriert Piloting/Engines/Fuel und verletzt P1-2
- **Dateien:** `src/game/scenes/CombatScene.ts:39,42,75,79-88`, `src/game/systems/FtlDriveSystem.ts:54-56`, `src/game/ui/FtlButton.ts:30-38`
- **Ursache:**
  1. Bei `FtlJumpRequest` wird `victory.destroyEnemyShip(world)` nicht aufgerufen → Gegner-Schiff, Räume, Crew, Projektile, Explosionen und zurückgelassene Boarder bleiben in `STAR_MAP`/`STORE`/`EVENT` aktiv (und werden dort von `oxygen`/`crew` weiter simuliert).
  2. Durch die 1-Frame-Event-Verzögerung läuft `FtlJumpRequest` (Zeile 80) **vor** `victory.checkCombatEnd` (Zeile 87), und `canFtlEscape()` prüft weder Hülle > 0 noch lebende Crew, noch funktionierendes `PILOTING`/`ENGINES` oder `fuel > 0`. Ein in Frame N+1 zerstörtes Spielerschiff flüchtet mit 0 Hülle auf die Sternenkarte.
  3. `ftlButton.update` läuft am Ende des Frames **nach** `TargetingSystem` und `SelectionSystem` → Klick auf `FTL ESCAPE` wird im Zielmodus geschluckt bzw. deselektiert ausgewählte Crew (P1-2-Verletzung).

#### H-2. Kampfzustand leakt über Gefechtsgrenzen & Schiffe starten mit `0` Schilden
- **Dateien:** `src/game/logic/EncounterSetup.ts:26-67`, `src/game/world/ShipFactory.ts:192-197`, `src/game/systems/HazardSystem.ts:42-48`, `src/game/systems/OxygenSystem.ts:54,126-137`, `src/game/systems/ParticleSystem.ts:19`, `src/game/systems/render/CombatFxRenderSystem.ts:25`, `src/game/systems/render/ShieldRenderSystem.ts:27`
- **Ursache:** `EncounterSetup.startEncounter()` setzt weder `WeaponComponent.charge`, `SystemComponent.ionDamage`/`ionTimer`, `CloakComponent`-Timer, `TeleporterComponent.recharge`, `ShieldComponent.currentLayers`, `HazardSystem`-Timer (`asteroidTimer`/`solarTimer`) noch private VFX-Pools (`ParticleSystem.pool`, `CombatFxRenderSystem.beams`, `ShieldRenderSystem.flashTimers`, `OxygenSystem.fireDamageProgress`) zurück. `ShipFactory` initialisiert Schilde zudem mit `currentLayers: 0`.
- **Auswirkung:** Gegner spawnen ohne Schilde (Pre-Igniter trifft immer ungeschützt), der Spieler schleppt fast geladene Waffen („Gratis-Pre-Igniter“), eingefrorene Ion-/Cloak-/Teleporter-Timer, erschöpfte Schilde und alte Funken/Beams in den nächsten Kampf.

#### H-3. Unbestromte Waffen können feuern; Waffen & Beams feuern während der taktischen Pause (`Space`); 1-Frame-Pause-Overshoot
- **Dateien:** `src/game/systems/CombatSystem.ts:85,105-112`, `src/game/systems/TargetingSystem.ts:39-41`, `src/game/systems/WeaponCommandSystem.ts:12-23`, `src/game/scenes/CombatScene.ts:31,60-62`, `src/main.ts:156-160`, `src/game/logic/EncounterSetup.ts:61-66`
- **Ursache:**
  1. `CombatSystem.ts:105` prüft `weapon.charge >= weapon.maxCharge && targetRoomEntity !== undefined` ohne `weapon.isPowered` zu prüfen; `WeaponMath.ts:26` behält Ladung bei Stromverlust. Auch `TargetingSystem`/`WeaponCommandSystem` validieren weder Power noch gültigen Gegner-Raum.
  2. Im Pause-Modus (`Space`) ist nur `Time.deltaTime === 0`, aber `weaponCommands`, `combat` und `projectiles` laufen weiter → jede geladene Waffe (oder Pre-Igniter) feuert **sofort beim Zielen in der Pause**; Beams fügen in der Pause sofort Schaden zu und können sogar `VICTORY` auslösen. Synchronisierte Salven sind nicht planbar.
  3. `main.ts:156-157` ruft `Time.tick()` vor `router.update()` auf → im Pause-Klick-Frame läuft die gesamte Simulation noch einen vollen Frame weiter.

#### H-4. Ausweichwurf erfolgt bereits beim Abschuss (Cloaking gegen anfliegende Schüsse wirkungslos) + `0.05`-Hit-Floor
- **Dateien:** `src/game/systems/ProjectileSystem.ts:71-74,130-145`, `src/game/systems/CloakingSystem.ts:18,85`
- **Ursache:** `evaluateAccuracy` würfelt in Frame 1 direkt nach dem Spawn statt beim Erreichen des Zielschiffs/Schilds, und klemmt `hitChance` auf `>= 0.05`, obwohl `EVASION_CAP = 1.0`.
- **Auswirkung:** Reaktives Aktivieren von Cloaking (`C`) oder Umlegen von Energie in `ENGINES` gegen anfliegende Raketen/Laser hat null Effekt; `"MISS"`-Text erscheint schon beim Abschuss über dem Ziel; selbst bei 100 % Ausweichchance treffen 5 % aller Schüsse.

#### H-5. Aktive Drohnen ignorieren Stromverlust/Schaden/Ion in `DRONE_CONTROL` (Lücke in P1-14); Defense-Drohnen & Gegner-Drohnen unvollständig
- **Dateien:** `src/game/systems/DroneControlSystem.ts:57-62,81-112,124,168-314`, `data/drones.json:8,28,38`, `src/game/logic/EnemyScaler.ts:81-83`
- **Ursache:**
  1. `systemPower(..., 'DRONE_CONTROL')` wird nur beim Deploy geprüft, nie im Update-Loop → Spieler kann Drohnen starten und sofort alle 3 Balken aus `DRONE_CONTROL` abziehen; Drohnen arbeiten für 0 Strom weiter (selbst bei zerstörtem/ionisiertem System).
  2. `EXTERNAL_DEFENSE` hat keine Projektil-Abfanglogik; `defense_drone_1`/`2` referenzieren das nicht existierende `drone_defense_laser` in `data/weapons.json`; `fireDroneProjectile` ignoriert `drone.weaponId`; nur 2 hartcodierte Drohnentypen sind deploybar; `ownerFaction` wird ignoriert und Gegner spawnen nie Drohnen.

#### H-6. Cloaking-Strom wird nicht gesperrt, Zerstörung beendet Tarnung nicht, und Gegner-Cloaking ist komplett inaktiv
- **Dateien:** `src/game/systems/CloakingSystem.ts:45-87`, `src/game/systems/PowerAllocationSystem.ts:12-24`, `src/game/logic/EnemyScaler.ts:84-86`, `src/game/systems/CombatSystem.ts:147,233`
- **Ursache:** Nach Aktivierung von `CLOAKING` (z. B. 3 Balken = 15 s) können alle 3 Balken sofort zurück in Schilde/Waffen verschoben werden, während der Cloak voll weiterläuft. Auch Zerstörung/Ionisierung beendet ihn nicht. Zudem überspringt `CloakingSystem.ts:46` alle `'ENEMY'`-Schiffe, obwohl `EnemyScaler` ab Sektor 3 `CLOAKING`-Räume einbaut.

#### H-7. `EnemyScaler` vergibt Raketenwaffen an Schiffe mit `0` Raketen; `fireWeapon` löscht Ladung vor Munitionsprüfung & verbraucht Ressourcen vor Zielprüfung
- **Dateien:** `src/game/logic/EnemyScaler.ts:52-77`, `data/ships.json:79,158,309,367`, `src/game/systems/CombatSystem.ts:132-144,160-162`
- **Ursache:** `rebel_a`, `rebel_fighter`, `mantis_scout`, `auto_assault` starten mit `missiles: 0`, bekommen aber von `EnemyScaler` häufig `leto_missile`/`artemis_missile` ohne Munition. In `fireWeapon` wird `weapon.charge = 0` (L132) **vor** der Munitionsprüfung (L139) gesetzt, und Raketenabzug/Cloak-Break (L143–153) erfolgen **vor** Prüfung, ob der Zielraum noch existiert (L162).

#### H-8. Zoltan-Bonusstrom in `WEAPONS` kann Spielerwaffen nicht einschalten
- **Dateien:** `src/game/logic/PlayerWeapons.ts:25-36` (vgl. `src/game/systems/CombatSystem.ts:62`)
- **Ursache:** `freeWeaponPower()` liest `sys.currentPower` statt `systemPower(world, player.entity, 'WEAPONS')`. Ein Zoltan im Waffenraum zählt im Kampf, wird aber von UI/Targeting/`WeaponCommandSystem` blockiert.

---

### Schiffssimulation, Crew & Siegbedingungen

#### H-9. Permanente Crew-Fusion durch Tile-Stacking + reine Tile-Selektion
- **Dateien:** `src/game/systems/MovementSystem.ts:52-69`, `src/game/systems/SelectionSystem.ts:48-76`, `src/game/systems/VictorySystem.ts:124-159`, `src/game/world/ShipFactory.ts:290-338`
- **Ursache:** `MovementSystem` schickt alle ausgewählten Crewmitglieder auf dieselbe Kachel; `returnBoardersHome` setzt alle zurückkehrenden Boarder auf dieselbe Teleporter-Kachel; `spawnCrewMember` spawnt Rekruten auf demselben Punkt (bei geraden Raummaßen sogar auf der Kachelgrenze). Da `SelectionSystem` ausschließlich per Kachel-Gleichheit selektiert (kein Klick-Cycling, kein Klick im Crew-Roster, keine Hotkeys), lassen sich zwei überlagerte Crewmitglieder **nie wieder trennen**.

#### H-10. Crew & Boarder laufen durch geschlossene/verriegelte Türen; `DOORS`-System wirkungslos
- **Dateien:** `src/utils/Pathfinder.ts:46-47,62-68`, `src/game/systems/MovementSystem.ts:76-124`, `src/game/systems/DoorSystem.ts:31-63`, `src/game/components/DoorComponent.ts:9-20`
- **Ursache:** Weder `Pathfinder` noch `MovementSystem` prüfen `door.isOpen`. Türen halten keine Boarder auf, eigene Crew öffnet geschlossene Türen beim Durchgang nicht, `DoorComponent` besitzt keine Blast-Door-HP, und `DoorSystem` prüft kein `DOORS`-System (auch Upgrades in `SystemUpgrades.ts` haben keinen Effekt).

#### H-11. Gleichzeitiger Hüllen-Tod und letzter Gegner-Crew-Tod vergibt fälschlich `CREW_KILL` und rettet Boarder (Lücke in P1-5 / P1-6)
- **Dateien:** `src/game/systems/VictorySystem.ts:71-91`, `src/game/systems/ProjectileSystem.ts:90-103`
- **Ursache:** `checkCombatEnd()` prüft `isEnemyCrewDead` (L72) **vor** `!isEnemyAlive` (L83). Zerstört derselbe Treffer sowohl den letzten Hüllenpunkt als auch das letzte Gegner-Crewmitglied, gibt es zu Unrecht den +25 % Crew-Kill-Bonus und `returnBoardersHome` rettet Boarder von einem explodierten Schiff.

---

### Engine, Input & Tutorial-Steuerung

#### H-12. Blockierendes Tutorial-Modal leakt Tastatur-Hotkeys & lässt `EnemyAISystem` weiterlaufen (Lücke in P1-2) + 3 weitere Tutorial-Bugs
- **Dateien:** `src/game/systems/TutorialSystem.ts:140-154`, `src/game/scenes/CombatScene.ts:31,60`, `src/game/systems/TutorialTriggerSystem.ts:68-75,107-109`, `src/game/ui/StarMapScreen.ts:147-155`, `src/game/logic/RunSetup.ts:44-67`
- **Ursache:**
  1. `TutorialSystem` konsumiert nur Mausklicks (`consumeMouse`), keine Tasten → hinter offenem Modal lösen `Space` (Pause), `C` (Cloak), `T` (Teleport) und `D` (Drohne starten, verbraucht Drohnenteil) aus; außerdem prüft `CombatScene.ts:60` bei `enemyAI.update` nur `!this.paused`, nicht `isTutorialOpen(world)`.
  2. `tut_fleet` feuert in Frame 1 von Sektor 1, wenn `rebelFleetX === -250 <= 0` → `StarMapScreen` setzt keinen `fleet`-Anchor, das Modal beschreibt eine unsichtbare Flotte.
  3. `tut_sensors` empfiehlt Sensor-Upgrades, obwohl kein Schiff `SENSORS` besitzt und kein Store sie verkauft.
  4. `startNewRun()` leert `Tutorial.open`/`Tutorial.queue` nicht → aufgestaute Kampf-Tutorials erscheinen auf `GAME_OVER`, im Hangar und im nächsten Run.

#### H-13. Input-System: Hängende Tasten/Buttons bei Fokusverlust oder Off-Canvas-Release, veraltete Klick-Koordinaten, Pre-Load-Pufferung
- **Dateien:** `src/engine/Input.ts:27-55`, `src/main.ts:64,122-177`
- **Ursache:**
  1. Keine `window`-`blur`-/`visibilitychange`-Listener → gehaltene Tasten/Maustasten bleiben beim Tab-/Fensterwechsel dauerhaft gedrückt.
  2. `mouseup` hängt am `canvas` statt an `window` → Loslassen außerhalb des Canvas (oder über `.legal-link`) lässt die Maustaste dauerhaft eingerastet.
  3. `mousedown` aktualisiert `mouseX`/`mouseY` nicht → Touch-/Stylus-Klicks oder Klicks ohne vorheriges `mousemove` treffen `(0, 0)` bzw. die letzte alte Position.
  4. `new Input(canvas)` registriert Listener bereits vor `await loadAssets()` → Klicks/Tasten während des Ladens feuern verzögert auf Frame 1 im Hangar.

---

### Kampagne, Sternenkarte, Events, Stories & Augments

#### H-14. `NarrativeSystem.intercept()` mischt alle 10 widersprüchlichen Stories in einen Run; Story-Beats gehen auf geschützten Beacons dauerhaft verloren
- **Dateien:** `src/game/systems/NarrativeSystem.ts:60-67,89-93`, `src/game/logic/StarMapNavigation.ts:89-90`, `data/stories.json`
- **Ursache:**
  1. `intercept()` prüft nach `activeStory` zusätzlich alle anderen 9 geladenen Stories als „General story pool“. Weil jede Story `JUMP_COUNT`- und `DISTANCE_TO_EXIT`-Beats hat, brechen 6–10 verschiedene Hauptplots durcheinander in denselben Run ein (`data/stories.json` selbst ist toter Ballast).
  2. `StarMapNavigation.jumpTo()` ruft `NarrativeSystem.intercept(run)` auf, **bevor** `!isProtectedNode(node)` geprüft wird. `intercept()` markiert den Beat sofort als verbraucht (`__beat_...` in `narrativeFlags`), danach wird er auf `STORE`/`DISTRESS`-Beacons verworfen und ist für den Run verloren.

#### H-15. `data/sectors.json` & `EventDeck`: 15/19 Event-IDs fehlen, Sektor-Parameter ignoriert, Zufalls-Events ziehen Story-Finales & Debug-Events, Sektor 1 ignoriert `sectorTree[0]`
- **Dateien:** `data/sectors.json:1-57`, `src/game/logic/StarMapGenerator.ts:38-58,87-106`, `src/game/logic/StarMapNavigation.ts:30-34,92-96`, `src/game/logic/EventDeck.ts:25-30`, `src/game/logic/RunSetup.ts:70-74`
- **Ursache:**
  1. 15 der 19 Event-IDs in `data/sectors.json` existieren nicht in `data/events.json` (z. B. `event_trader_meet`, `event_mantis_attack`, `event_boss_phase_1`).
  2. `sector.eventPool`, `sector.storeCount` und `sector.nebulaChance` (selbst `uncharted_nebula` mit `1.0` bekommt nur ~10 % Nebel) werden komplett ignoriert. In `mantis_homeworlds` (`0.8 + 0.12 + 0.15 = 1.07`) und `the_last_stand` überschreitet die Wahrscheinlichkeitssumme `1.0`.
  3. `stageRandomEvent()` wählt gleichverteilt aus **allen 162 Einträgen** von `data/events.json` — inklusive verwaisten Outcome-Sub-Events (`derelict_damage`, `spiders_fail`), Sektor-8-Story-Finales (`sq_finale`) und dem Debug-Event `story_test_jump2`.
  4. `RunSetup.startNewRun()` übergibt `sectorTree[0]` nicht an `enterSector()`, sodass Sektor 1 einen zufälligen anderen Sektortyp bekommt als auf der Sektorkarte angezeigt.

#### H-16. Ursache von P3-3 (`[DISTRESS]`-Dominanz) geklärt; `revealMap` löscht Kanten auf der Sternenkarte; Quests überleben Sektorwechsel
- **Dateien:** `src/game/logic/StarMapGenerator.ts:68,78`, `src/game/logic/StarMapNavigation.ts:112-114`, `src/game/ui/StarMapScreen.ts:158-167`, `src/game/scenes/SectorSelectionScene.ts:24-29`
- **Ursache:**
  1. **P3-3-Ursache:** `StarMapGenerator.ts:68` setzt nur `DISTRESS`-Beacons initial auf `'VISIBLE'`, alle anderen auf `'HIDDEN'` (direkte Nachbarn werden `'ADJACENT'` = `'???'`). Dadurch sind bei Sektorstart fast alle beschrifteten Beacons auf der Karte `DISTRESS`.
  2. **`revealMap`-Bug:** `StarMapScreen.drawEdges()` zeichnet nur Kanten mit Endpunkt `VISITED` oder `ADJACENT`. `revealAllNodes()` setzt unbesuchte Knoten auf `'VISIBLE'` — damit verschwinden sogar zuvor sichtbare Kanten von `ADJACENT`-Knoten.
  3. **Quest-Leak:** `run.activeQuests` wird beim Sektorwechsel nie geleert → unerledigte Quests kapern im Folgesektor denselben Knotenindex `nodeId`.

#### H-17. Event-Hazards (`ASTEROIDS`, `SOLAR_FLARE`, `ION_STORM`) greifen im Kampf nicht; `NEBULA` ohne Funktion
- **Dateien:** `data/events.json:255,326,366`, `src/game/scenes/EventScene.ts:33-39`, `src/game/systems/HazardSystem.ts:37,52,59-63`, `src/game/logic/StarMapNavigation.ts:70`
- **Ursache:** `EventScene` verwirft `run.currentEvent` vor dem Kampfstart, und `HazardSystem` liest ausschließlich den Hazard des Sternenkarten-Knotens. `asteroid_miner`, `solar_flare_combat` und `nebula_ambush` zeigen im Event ein Hazard-Banner, starten dann aber einen normalen Kampf ohne Hazard. `NEBULA` hat zudem keinerlei Spieleffekt (verlangsamt auch nicht die Rebellenflotte).

#### H-18. Augment-System im Spiel unerreichbar + ID-Typo + `scrap_recovery_arm`-Bugs + fehlendes `zoltan_shield`
- **Dateien:** `data/augments.json:1-61`, `src/game/ui/StarMapScreen.ts:104`, `src/game/logic/RewardApplier.ts:51-55,109-120`, `src/game/systems/AugmentSystem.ts:26,50-61`, `src/game/world/ShipFactory.ts:100`, `src/game/world/StoreGenerator.ts`
- **Ursache:**
  1. Kein Schiff, Store, Event oder Kampf-Drop vergibt jemals ein Augment (`ship.augments` bleibt immer `[]`).
  2. `StarMapScreen.ts:104` prüft `'long_range_scanners'`, `data/augments.json:29` definiert aber `'long_ranged_scanners'` (mit `d`).
  3. `RewardApplier.applyEventReward()` multipliziert auch **negative** Scrap-Kosten mit `(1 + arms * 0.1)` (Spieler zahlt 10 % *mehr*), während `applyCombatReward()` den Scrap Recovery Arm komplett vergisst.
  4. `zoltan_shield` ist nicht implementiert; `engi_medbot_dispersal` addiert sich innerhalb der Medbay auf die Medbay-Heilung (6 HP/s statt nur außerhalb).

#### H-19. 12 dauerhaft unerreichbare Blue Options + Prüfung auf `maxCapacity` statt `level`
- **Dateien:** `data/events.json`, `src/game/logic/EventChoices.ts:72-80,119`
- **Ursache:** 11 Blue Options verlangen `SENSORS` oder `DOORS` (weder auf Schiffen noch im Store vorhanden), `giant_alien_spiders[1]` verlangt `drone:boarding_drone` (wird von `EventChoices` stets als `false` ausgewertet). Zudem prüft `hasSystem()` auf `sys.maxCapacity >= minLevel` statt `sys.level` — vorübergehender Schaden/Ion versteckt fälschlich installierte Blue Options.

---

### Rendering & HUD-Korrektheit (über P3 hinaus)

#### H-20. Projektile/Explosionen/Partikel übermalen das HUD; Reaktor-Pips (15–25) & Lv-8-System-Pips laufen aus dem Bildschirm (P1-13-Lücke); `ctx.lineWidth`-Leak
- **Dateien:** `src/game/scenes/CombatScene.ts:70-76`, `src/game/systems/RenderSystem.ts:72-90`, `src/game/systems/render/PowerPanelRenderSystem.ts:58,71,103-156`, `src/engine/Renderer.ts:51-66`, `src/engine/ui/UIRenderer.ts:81,107-118`
- **Ursache:**
  1. `CombatScene` ruft `projectileRender`, `explosionRender` und `particles` **nach** `RenderSystem.update()` (welches bereits alle HUD-Layer und Tooltips zeichnet) → Asteroiden, Explosionen und Funken zeichnen über Top-Bar, Power-Panel und Tooltips.
  2. In `PowerPanelRenderSystem` passen bei `BOTTOM_HUD_H = 110` nur 14 Reaktor-Pips (2×7) und 7 System-Pips ins Panel → nach P1-13-Upgrades gezeichnete Reaktor-Balken 15–25 und System-Stufe 8 werden unten abgeschnitten.
  3. `Renderer.drawRect(..., false)` setzt `ctx.lineWidth` nie zurück; `UIRenderer.drawHazardPanel` hinterlässt `lineWidth = 8`, `drawSciFiPanel`/`HullRenderSystem` `2`, `CombatFxRenderSystem` `3`, wodurch nachfolgende Rahmen-Rechtecke zufällige Strichstärken erben.

---

## 3. Sollte / Könnte verbessert & optimiert werden (Mittel)

### M-1. Szenen- und Run-State-Leaks (`Targeting.selectedWeapon`, CSS-Cursor, `UiAnchors`)
- **Dateien:** `src/game/resources/TargetingState.ts`, `src/game/resources/UiAnchors.ts`, `src/game/scenes/CombatScene.ts:34`, `src/engine/IInput.ts:28`, `src/game/scenes/Scene.ts`
- **Problem:** `Scene` hat keinen `exit()`-Hook. Endet ein Kampf im Zielmodus, bleibt `Targeting.selectedWeapon` aktiv und blockiert im nächsten Kampf den ersten Klick; der `<canvas>`-Cursor bleibt beim Verlassen des Kampfes auf `'crosshair'`/`'pointer'`/`'not-allowed'` hängen (nur `CombatScene` setzt ihn zurück).

### M-2. Spielerwaffen hängen permanent im Autofire; fehlende Waffen-Hotkeys `1–4`
- **Dateien:** `src/game/systems/CombatSystem.ts:173,286`, `src/game/systems/TargetingSystem.ts:46-88`, `src/game/systems/WeaponCommandSystem.ts:16`
- **Problem:** Ein einmal gesetztes `targetRoomEntity` auf einer Spielerwaffe lässt sich nicht mehr löschen (Rechtsklick/Leerraum-Klick/Ausschalten leeren es nicht) — Raketenwaffen feuern automatisch weiter, bis die Munition leer ist. Zudem fehlen FTL-Standard-Hotkeys `1–4` zur Waffenwahl.

### M-3. Beam-Waffen: Unbegrenzte Sweep-Breite, Kanten-Doppeltreffer, fehlender Crew-/Feuer-/Explosions-/XP-Effekt
- **Dateien:** `src/game/systems/CombatSystem.ts:229-287`, `src/game/systems/render/CombatFxRenderSystem.ts:55-64`, `src/game/vfx/ExplosionGenerator.ts:126-132`, `data/weapons.json:143-183`
- **Problem:** `fireBeam` trifft ohne Längenbegrenzung alle Räume auf Höhe `beamY` über das ganze Schiff (Glaive Beam trifft bis zu 5 Räume = 15 Schaden in einem Schuss); inklusive Grenzen (`<=`/`>=`) treffen bei `auto_scout` beide übereinanderliegenden Raumreihen gleichzeitig; `tpl.damage.crew`, `fireChance`, `RoomHit` (das vorbereitete `'BEAM'`-Explosions-Spritesheet bleibt ungenutzt) und Gunnery-XP fehlen; gezeichnet wird nur eine statische Linie zum Klickpunkt statt eines Sweeps.

### M-4. Projektil-Crew-Schaden hartcodiert auf `15`; `WeaponTemplate.damage.system` ignoriert
- **Dateien:** `src/game/systems/ProjectileSystem.ts:20,101-103,257`, `src/game/systems/CombatSystem.ts:195`, `data/weapons.json:51,93,107,121,135`
- **Problem:** Schwere Laser und Raketen (`crew: 30`/`45`/`60` in `weapons.json`) verursachen nur `15` Crew-Schaden; Systemschaden nutzt `damage.hull` statt `damage.system`.

### M-5. Power-/Kapazitäts-Randfälle: Autopilot nutzt rohes `level`, `upgradeSystem` unter Ion/Storm, Zoltan-Frame-Reihenfolge
- **Dateien:** `src/game/systems/EvasionSystem.ts:50-58`, `src/game/systems/FtlDriveSystem.ts:38-40`, `src/game/logic/ShipUpgrades.ts:23-45`, `src/game/scenes/CombatScene.ts:48,53,62,66`
- **Problem:**
  1. Autopilot-Schwellen prüfen `systemLevel()` statt unbeschädigter Kapazität → ein auf 1 Balken beschädigtes Lv-3-Piloting liefert noch 80 % Autopilot.
  2. `upgradeSystem()` erhöht `maxCapacity += 1` direkt statt `syncCapacity()` aufzurufen (korrumpiert `maxCapacity` bei kombiniertem Schaden + Ion); `upgradeReactor()` ruft im Ion Storm `applyIonStorm()` nicht neu auf.
  3. `PowerAllocationSystem` (L48) läuft vor `ZoltanPowerSystem` (L53) → nach Weggang/Tod eines Zoltan blockiert ein veraltetes `zoltanBonus` für einen Frame das manuelle Bestromen.

### M-6. `RepairSystem` verliert ~38 % der Repair-XP + repariert im Laufen; fehlende Rassenfähigkeiten & XP-Kategorien
- **Dateien:** `src/game/systems/RepairSystem.ts:35,43-91`, `src/game/logic/CrewXP.ts:22-32`, `src/game/systems/ProjectileSystem.ts:315-346`, `data/crew_stats.json`
- **Problem:**
  1. Durch IEEE-754-Rundung landet `repairProgress` am Ende einer 1-Balken-Reparatur in ~38 % der Fälle bei `0.9999999999999999` (`Math.floor === 0`) und wird im nächsten Frame gelöscht (XP verloren; bei 2 kooperierenden Crewmitgliedern erhalten beide 0 XP). Zudem prüft `RepairSystem` nicht `path.length === 0` (Reparatur/Heilung im Vorbeilaufen).
  2. `awardXP` wird nie für `piloting`, `engineering` oder `combat` aufgerufen; `CrewXP` verwirft Überschuss-XP beim Level-Up; `awardGunneryXP` feuert auch bei Drohnen-Treffern, unbestromten Waffen, laufender Crew und Boardern.
  3. Rassenfähigkeiten aus `crew_stats.json` (`ZOLTAN`-Todesexplosion, `SLUG`-Telepathie, `CRYSTAL`-Lockdown, `HUMAN`-Lernbonus) sind nicht implementiert.

### M-7. Feuer/Vakuum-Physik, automatisierte Schiffe mit 100 % O2, gleichzeitiges Manning + Reparieren, fehlende Ship-Owner-Filter
- **Dateien:** `src/game/systems/OxygenSystem.ts:113-137,224-244`, `src/game/systems/HazardSystem.ts:128-135`, `src/game/world/ShipFactory.ts:149`, `src/game/logic/StationManning.ts:31-47`, `src/game/systems/CrewSystem.ts:67-100`, `src/game/systems/RepairSystem.ts:107-157`, `src/game/systems/ProjectileSystem.ts:298-307`
- **Problem:**
  1. Feuer breitet sich in 0 %-O2-Räume aus und Solar Flares entzünden Vakuum (bei O2-Stufe ≥ 2 kann ein Vakuum-Feuer sogar weiterbrennen). Automatisierte Schiffe (`auto_scout`, `auto_assault`) spawnen mit 100 % O2 statt 0 % Vakuum und können ~47 s lang brennen.
  2. `StationManning` prüft nicht auf Feuer/Breach/Schaden → eine Crew löscht Feuer und liefert gleichzeitig vollen Manning-Bonus.
  3. `CrewSystem`, `RepairSystem` und `ProjectileSystem.damageCrew` matchen Raum-/Crew-Pixelkoordinaten über **beide** Schiffe ohne `Owner.shipEntity`-Filter (bei überlappenden Schiffen auf schmalen Viewports kommt es zu Cross-Ship-Treffern/Heilung).

### M-8. Gegner-Crew-AI-Schwächen & Teleporter-Streuung
- **Dateien:** `src/game/systems/EnemyAISystem.ts:203-327`, `src/game/systems/TeleportSystem.ts:73-98,143-162`
- **Problem:**
  1. `EnemyAISystem` schickt alle freien Crewmitglieder auf denselben beschädigten Raum (laufende Crew wird nicht als „unterwegs dorthin“ getrackt), zieht dabei zuerst den **Piloten** ab (0 % Ausweichchance), ignoriert Feuer/Breach ohne Systemschaden sowie `zoltanBonus` in der Medbay.
  2. `TeleportSystem` würfelt pro ausgewähltem Crewmitglied einen zufälligen Zielraum (zerstreut ein Boarding-Team auf mehrere Räume oder stapelt sie auf denselben Pixel) und prüft weder `health > 0` noch `path.length === 0`.

### M-9. Kampagnen-, Store- und Screen-Logik-Bugs (abseits von P3-Optik)
- **Dateien:** `data/events.json:72-85`, `src/game/logic/StorePurchase.ts:13-19,41`, `src/game/ui/StoreScreen.ts:43-46,71,82,92-98`, `src/game/ui/ShipOverviewScreen.ts:118-153`, `src/game/ui/EventScreen.ts:66-94,119-156`, `src/game/ui/StarMapScreen.ts:136-145`, `src/game/logic/StarMapNavigation.ts:80-81`, `data/ships.json:200-249`
- **Problem:**
  1. **Gratis-Treibstoff-Exploit:** `merchant_fuel[0]` (`scrap: -15, fuel: 4`) hat kein `requirementId: "scrap:15"` → bei 0 Scrap gibt es 4 Fuel umsonst.
  2. **Unbegrenzte Crew & Cargo:** Kein Cap (FTL: 8 Crew / 4 Cargo) und kein Scrollen → `ShipOverviewScreen` zeichnet Zeilen über den `Back`-Button (Klick auf `EQUIP` löst `BACK` aus).
  3. **Store-Fehler:** Voll-Hüllen-Reparatur verschwendet 4 Scrap für +0 Hülle; `itemRow()` überlappt Labels und Preise; `< 756 px` Viewport lässt rechte Spalten in Store/ShipOverview komplett verschwinden; `DRONES` fehlt in der Store-Ressourcenleiste.
  4. **`slug_cruiser`:** Als spielbar markiert (`playable: true`), hat aber Gegner-Werte (`maxHull: 18`, `fuel: 0`), keine Medbay und keine Luftschleusen (`SPACE`-Türen).
  5. **`EventScreen`:** Lange Choices (bis 91 Zeichen) laufen aus dem Button in die Vorschau; `modalH` vergisst die `+24 px` des Hazard-Banners (untere Buttons ragen heraus); Preview zeigt `[→ event]`, obwohl `REWARD` ausgeführt wird.
  6. **Star Map:** Hintergrund-Canvas reagiert nicht auf Resize; überholter EXIT-Beacon lässt trotzdem kampflos springen (`isExit` vor `rebelFleetX` geprüft).

### M-10. Funktionale Render-Fehler (nicht in P3 enthalten)
- **Dateien:** `src/game/systems/render/BackgroundRenderSystem.ts:19-36`, `src/game/systems/render/TooltipRenderSystem.ts:86-109`, `src/game/systems/render/RoomRenderSystem.ts:69-113`, `src/game/systems/render/CrewStyle.ts:2-9`, `src/game/systems/render/CombatFxRenderSystem.ts:42-52`, `src/game/systems/HazardSystem.ts:99-100`, `src/game/world/ShipGenerator.ts:186-187`
- **Problem:**
  1. `BackgroundRenderSystem` zeichnet Sterne **nach** dem Planeten → Sterne fliegen quer über die Planetenscheibe; bei Fenstervergrößerung bleibt der rechte/untere Bereich sternlos.
  2. `TooltipRenderSystem.crewCard` filtert nicht nach Sichtbarkeit/Fraktion → Maus-Hover verrät Position und Stats unsichtbarer Gegner-Crew.
  3. `RoomRenderSystem` zeichnet `⚠ DMG`, `FIRE` und `BREACH` auf derselben Koordinate (überschreiben sich) und zeigt weder `ionDamage` noch `zoltanBonus` im Raum.
  4. `CrewStyle` fehlen `LANIUS` und `CRYSTAL` (beide fallen auf Mantis-Grün zurück).
  5. Asteroiden rendern als rote Laser (`visualType: 'LASER'`); es fehlt jedes Kampf-HUD-Signal für `SOLAR_FLARE`/`ION_STORM`/`NEBULA`; gegnerische Raketenwaffen bei 0 Munition hinterlassen ein dauerhaftes rotes Fadenkreuz auf dem Spielerschiff.
  6. Offscreen-Generatoren (`BackgroundGenerator`, `ShipGenerator`, `PlanetGenerator`) rendern mit 1× CSS-Auflösung und werden bei DPR 2 bilinear hochskaliert (P1-8-Lücke).

### M-11. `LayoutEngine`- & `Renderer`-Engine-Bugs
- **Dateien:** `src/engine/ui/LayoutEngine.ts:47-54,131-163`, `src/engine/Renderer.ts:238-243,288-329`
- **Problem:**
  1. `LayoutEngine` verwirft Kinder von `Panel`/`Spacer`/`Text`-Knoten stillschweigend (fehlender `else`-Zweig trotz Kommentar und Doku); ungültige `%`-Strings erzeugen `NaN`; String-Maße mit `flexGrow > 0` verursachen Flex-Drift.
  2. `Renderer.drawTooltip(x, y, '')` liefert `Math.max(...[]) === -Infinity`; `drawTooltipCard` klemmt links nicht auf `>= 4` und beide Tooltip-Methoden klemmen unten nicht gegen `cssHeight`; `wrapLines` ignoriert `\n`.

### M-12. Performance-Hotspots im 60-FPS-Loop
- **Dateien:** `src/game/systems/ProjectileRenderSystem.ts:59-95`, `src/game/systems/EnemyAISystem.ts:218-224,251-269`, `src/game/world/ShipGenerator.ts:86-118,314`, `src/game/systems/render/CombatHudLayout.ts:70-73`, `src/engine/ui/UIRenderer.ts:51-53`, `src/game/systems/render/BackgroundRenderSystem.ts:71`
- **Problem:**
  1. **`ctx.shadowBlur` pro Projektil & Frame** (12–15 px, bei DPR 2 effektiv 24–30 px Blur pro Schuss) — teuer bei Mehrfachsalven + Asteroiden. Durch 2–3 geschichtete Alpha-Strokes ersetzen.
  2. **`EnemyAISystem` baut `Pathfinder` + A\* mit 60 FPS neu**, sobald eine verletzte Gegner-Crew bereits in der Medbay steht (`path.length === 0` → `findCrewPath` liefert `[]` → endloser Retry jeden Frame).
  3. **`ShipGenerator`-Shader** macht `15×15 + 7×7 + 3×3 = 283` Texture-Fetches pro Fragment (der `7×7`-Loop liest Koordinaten doppelt) + blockierendes `gl.finish()` beim Kampfstart.
  4. **Per-Frame-Allokationen:** `CombatHudLayout` löst das Layout jeden Frame neu trotz unveränderter Fenstergröße; `UIRenderer.drawSciFiPanel` erzeugt ~540+ `LinearGradient`-Objekte/Sek.; `BackgroundRenderSystem` baut 150 `rgba(...)`-Strings/Frame; `playerPanelSystems`/`playerWeapons` laufen jeweils 3× pro Frame.

### M-13. Deployment, Fehlerbehandlung & Produktions-Hygiene
- **Dateien:** `src/main.ts:102-118,139,177`, `index.html:37`, `public/impressum.html:11,54`, `vite.config.ts:13-30`
- **Problem:**
  1. `Object.assign(window, { __ftl: ctx }); // TEMP-DEVHOOK` (`src/main.ts:139`) legt den kompletten ECS-Zustand auch im Production-Build global auf `window` offen → hinter `if (import.meta.env.DEV)` kapseln oder entfernen.
  2. Schlägt ein `fetch` oder `document.fonts.load` beim Start fehl, bleibt der Canvas kommentarlos schwarz (`init().catch` loggt nur in die Konsole).
  3. Hartcodierte Root-Pfade (`'/data/...'`, `href="/impressum.html"`, `href="/"`) verhindern Sub-Path-Deployments (z. B. GitHub Pages); `vite.config.ts` nutzt `process.cwd()` und festes `'dist'` statt `configResolved`.

### M-14. Wesentliche Lücken in der Test-Suite
- **Komplett ohne Unit-Tests:** `NarrativeSystem`, `SectorGenerator`, `StoreGenerator`, `RunSetup`, `EncounterSetup`, `RewardGenerator`, `CrewXP`, `EventDeck`, `ExplosionSystem`, `ParticleSystem`, `TutorialTriggerSystem`, `TutorialSystem`, `LayoutEngine`, `Input` (inkl. `consumeMouse`), `Renderer`, `AssetLoader`, alle 16 Render-Systeme und alle 10 UI-Screens.
- **Dünne Abdeckung in kritischen Systemen:**
  - `CombatSystem.test.ts` (2 Tests): keine Tests für Beams, Raketen-Munition, Cloak-Break oder Auto-Depower.
  - `DroneControlSystem.test.ts` (1 Test): nur `recallPlayerDrones`; kein Test für Deploy, Teile-Verbrauch, Stromteilung, Kampf-/Reparatur-KI.
  - `EnemyScaler.test.ts` (2 Tests): keine Prüfung der Skalierungslogik/Munition.
  - **Fehlender Daten-Integritätstest:** Analog zu `ShipTemplates.test.ts` fehlt ein Test, der alle Cross-Referenzen über `events.json`, `sectors.json`, `stories/*.json`, `drones.json`, `augments.json` und `weapons.json` prüft (hätte K-3, K-4, H-15, H-18, H-19 sofort abgefangen).

---

## 4. Könnte optimiert & aufgeräumt werden (Niedrig)

### N-1. Kleinere Interaktions- & Layout-Unsauberkeiten
- `DoorSystem.ts:57-61`: Schaltet die *erste* Tür im Suchradius statt die tatsächlich nächste (Kommentar widerspricht Code).
- `SelectionSystem.ts:33-76`: Hover nutzt 14-px-Kreis, Klick nutzt 35×35-Kachel; kein `health > 0`-Check, kein `consumeMouse(0)`.
- `MovementSystem.ts:62-68`: Rechtsklick auf die eigene Kachel stoppt laufende Crew sofort außerhalb der Kachelmitte (z. B. in der Tür).
- `ShipLayoutSystem.ts:25,74-93`: Ruhende interne Repair-Drones und `Projectile.missMarker` werden bei Fenster-Resize nicht mitverschoben.
- `PowerPanelInputSystem.ts:28-30`: Klicks auf Reaktor-Panel oder leere HUD-Bereiche werden nicht konsumiert und deselektieren Crew.

### N-2. Kleinere Logik- & Lebenszyklus-Details
- `EnemyScaler.ts:26,67-73`: Kein `MAX_WEAPONS = 4`-Cap (späte Gegner können 6–8 Waffen bekommen); enthält noch `JSON.parse(JSON.stringify(...)) as ShipTemplate` statt `structuredClone`.
- `VictoryScreen.ts:71`: Zeigt rohe `reward.weaponId` statt `weaponDisplayName(...)`.
- `StorePurchase.ts:13-19,51-61`: `installSystem()` legt bei `SHIELDS` keine `ShieldComponent` an und prüft selbst nicht auf bereits vorhandene Systeme.
- `SceneRouter.ts:13-29`: Ruft `enter()` auf der Startszene nicht auf (abweichend vom `Scene.ts`-Kontrakt).
- `VictoryScene.ts:6-29`: Implementiert `isPaused()` nicht (Hintergrund/Effekte laufen trotz Docstring „frozen combat scene“ weiter).
- `DroneControlSystem.ts:171-192,329-363`: Externe Drohnen kreisen um den ersten Raum (`PILOTING`) statt um das Schiffszentrum; `spawnDrone` leakt eine leere Entity bei frühem `return`; interne Drohnen fliegen durch Wände.

### N-3. Dead Code, Architektur-Hygiene & CSP-Härtung
- **Toter Code:** `generatePlaceholderAssets()` (`src/main.ts:80-95`, `'cursor-sprite'`), `Renderer.drawSprite()` und `AssetLoader.getImage()` werden nirgends genutzt (`assets/` ist leer). Entfernung + Auslagerung des Inline-`<style>` aus `index.html` erlaubt strengere CSP in `netlify.toml` (`style-src 'self'; img-src 'self'` ohne `'unsafe-inline'` und `data:`).
- **Layer-Inversion:** Generische Utility `src/utils/Pathfinder.ts:1` importiert `GridCoord` aus `../game/data/GridCoord`.
- **Typsicherheit / Isolation:** `AssetLoader.getJSON<T>` nutzt unchecked `as T | undefined` und hat kein `clear()`; `World` erkennt keine doppelten Event-/Resource-Key-Namen; globale `window`-Listener (`Input.ts`, `main.ts`) haben kein `dispose()`; veraltete Kommentare in `GameSystems.ts:79,86`; Projektname uneinheitlich (`index.html`: „FTL Clone“ vs. `public/impressum.html`: „Void Vanguard“).

### N-4. Veraltete Dokumentation & fehlendes Tooling/CI
- Alle 6 `docs/MISSING_*.md`-Dateien (Stand März 2026) beschreiben längst umgesetzte Mechaniken (Schilde, Ausweichen, Ion, Feuer, Rassen-HP, Star Map) als fehlend — irreführend für künftige Agenten/Entwickler → archivieren oder durch eine aktuelle Feature-Matrix ersetzen.
- Kein CI-Workflow (`.github/workflows/`), kein ESLint/Prettier, keine `typecheck`-/`lint`-/`test:coverage`-Skripte in `package.json`.

---

## Empfohlene Abarbeitungsreihenfolge

1. **Zuerst:** Aktuellen P3-1-WIP fertigstellen (oder sauber committen), damit `npx tsc --noEmit` wieder grün ist.
2. **Sofort danach (Stabilität & Blocker):**
   - **K-5** (WebGL2-Context-Leak) — verhindert stille Render-Abstürze im Browser.
   - **K-2** (`PILOTING`-Subsystem-Falle) & **K-7** (Gegner-KI-Reaktorstrom) — behebt die zwei größten Gameplay-Brecher.
   - **K-4** (`data/events.json`-Schema + neuer Daten-Integritätstest) & **K-3** (freie Räume auf Spielerschiffen) & **K-1** (Sektor-8-Abschluss).
   - **K-8** (Crew-Wipe Game Over überall) & **H-1 / H-2 / H-3** (FTL-Cleanup, Kampf-State-Reset, Pause/Unpowered-Weapon-Guards).
3. **Danach (Kampf-Tiefe & Kampagne):** **K-6** (Boarding fertigstellen), **H-4 bis H-19** (Evasion-Timing, Drohnen/Cloak, Crew-Fusion, Türen, Narrative/Sektor-Pools, Augments, Input/Tutorial).
4. **Gemeinsam mit Phase 3 (UI/Rendering):** **H-20** (HUD-Layering, Pip-Overflow, `lineWidth`-Leak) und **M-10 bis M-12** (Sterne/Planet, Tooltips, 60-FPS-Performance).
