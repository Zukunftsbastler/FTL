# Erweiterte Codebase-Analyse & Review-Ergänzung (2026-12-03)

Dieses Dokument ergänzt das bestehende Code-Review in [`docs/REVIEW_TASKS.md`](./REVIEW_TASKS.md) (Stand nach Abschluss von Phase 1 & Phase 2, vor Phase 3 & Housekeeping).

Alle hier aufgeführten Punkte wurden **direkt am aktuellen Quelltext und den JSON-Spieldaten verifiziert** und decken ausschließlich **neue Befunde** ab — einschließlich Folge-Lücken und unvollständiger Randfälle aus bereits abgeschlossenen P1/P2-Aufgaben. Bereits in Phase 3 (`P3-1` bis `P3-4`) und im Housekeeping von `REVIEW_TASKS.md` erfasste Punkte werden nicht wiederholt.

---

## 0. Aktueller Build- & Test-Status (Arbeitsbaum)

- **Unit-Tests (`npm test`):** 41 Testdateien, **240 / 240 Tests grün** (2,37 s).
- **TypeScript (`npx tsc --noEmit`):** Schlägt im aktuellen Arbeitsbaum mit **25 Fehlern in 10 Dateien** fehl. Ursache sind uncommittete WIP-Änderungen zu `P3-1` (`Theme.ts`, `UIRenderer.ts`, `UITypes.ts`, `PanelWidgets.ts`, `Renderer.ts`, `main.ts`, `package.json`), bei denen `alpha`/`lightBg` aus `SciFiPanelOptions` sowie alte Exporte aus `PanelWidgets.ts` entfernt wurden, während 10 Consumer-Dateien noch nicht migriert sind. *(Wird im Folgenden nicht als Codebase-Bug gezählt, sollte aber vor weiteren Arbeiten sauber abgeschlossen oder gestasht werden.)*

---

## 1. Prioritäten-Übersicht

| Dringlichkeit | Kategorie | Kurzbeschreibung | IDs |
|---|---|---|---|
| **MUSS** *(Kritisch)* | Blocker, Softlocks, kaputte Kernmechaniken, WebGL-Leaks | Permanenter Piloting-Ausfall, passive Gegner nach Schaden/Ion, Sektor-8-Softlock, unkäufliche Store-Systeme, 30+ kaputte Events, WebGL2-Context-Leak, unspielbares Boarding, kaputter Random-Event-Pool | **E1 – E8** |
| **SOLLTE** *(Hoch)* | Schwere Gameplay-, KI-, Daten-, Input- & UI-Funktionsbugs | Story-Vermischung & fehlende Finales, gegnerische 0-Raketen-Waffen, unsichtbare Store-Systeme, wirkungsloses Cloak-Ausweichen, Power-Exploits, Beam-Bugs, Pause-/Tutorial-Lecks, Game-Over-Lücken, FTL-Escape-Leaks, Input-Bugs, Daten-/Economy-Fehler, Star-Map-Resize-Softlock, HUD-Clipping & Click-Blocking | **E9 – E22** |
| **SOLLTE / KÖNNTE** *(Mittel)* | Simulations-Edge-Cases, State-Hygiene, Perf, Resilienz, Web | Waffen-/Drohnen-/KI-/Repair-/O2-/XP-Details, Cross-Scene-State-Leaks, `LayoutEngine`-/`Renderer`-Bugs, 60-FPS-Engpässe & Boot-Stalls, WebGL-Fallbacks, `window.__ftl`-Devhook & Deployment-Portabilität | **E23 – E31** |
| **KÖNNTE** *(Niedrig)* | Test-Abdeckung, Architektur-Hygiene, CI/Tooling, Doku | Ungetestete Kernmodule, flache System-Tests, toter Code & Duplikate, veraltete `MISSING_*.md`, fehlendes Linting/CI | **E32 – E34** |

---

## 2. MÜSSEN korrigiert werden (Kritisch)

### E1. Subsysteme (`PILOTING`, `SENSORS`, `DOORS`) ziehen Reaktorstrom und sind nach Schaden/Ion/Storm dauerhaft tot
- **Dateien:** `src/game/world/ShipFactory.ts:183-187`, `src/game/logic/PowerPanel.ts:41, 69`, `src/game/logic/SystemDamage.ts:60-72`, `src/game/logic/IonStorm.ts:12-15, 32-36`, `src/game/logic/ShipUpgrades.ts:23-33`, `src/game/systems/EvasionSystem.ts:50-51`, `src/game/systems/FtlDriveSystem.ts:38`
- **Ursache:** `ShipFactory` weist beim Spawnen auch Subsystemen (`PILOTING`, `SENSORS`, `DOORS`) regulären Reaktorstrom über `allocatePower` zu. `PowerPanel.ts:41` blendet sie aber als `SUBSYSTEM_TYPES` aus dem Power-Panel aus, sodass der Spieler sie manuell **nicht** mit Strom versorgen kann. Sobald `PILOTING` 1 Punkt physischen Schaden, 1 Ion-Treffer oder einen Ion-Storm-Abzug erhält, setzt `syncCapacity` / `applyIonStorm` `currentPower` auf `0` und gibt den Balken an den Reaktor zurück. Nach Reparatur, Ion-Ablauf oder Sturm-Ende bleibt `currentPower === 0` — auch beim Upgrade über `upgradeSystem()`.
- **Auswirkung:** Ein einziger Laser-Treffer auf `PILOTING` der Kestrel führt dazu, dass das Schiff **für den gesamten restlichen Run** 0 % Ausweichen hat und den FTL-Antrieb nie wieder laden kann (außer ein Zoltan steht dauerhaft im Cockpit).
- **Lösung:** Echte FTL-Subsystem-Semantik einführen: Subsysteme verbrauchen keinen Reaktorstrom, werden von `ShipFactory`, `IonStorm` und `ZoltanPowerSystem` nicht über den Reaktor gespeist, und ihre effektive Leistung entspricht automatisch `maxCapacity` (unbeschädigte, nicht-ionisierte Balken).

### E2. `EnemyAISystem` verteilt nach Reparatur, Ion-Abklingen oder Ion-Storm nie wieder Reaktorstrom
- **Dateien:** `src/game/systems/EnemyAISystem.ts:42-57`, `src/game/logic/SystemDamage.ts:60-72`, `src/game/logic/IonStorm.ts:28-36`
- **Ursache:** Sobald ein gegnerisches System beschädigt, ionisiert oder im Ion-Storm gedrosselt wird, geben `syncCapacity` bzw. `applyIonStorm` die Energie an `reactor.currentPower` zurück. Wenn die gegnerische Crew das System repariert oder Ion nach 5 s abklingt, steigt `sys.maxCapacity` wieder — aber nichts im Spiel weist den freien Reaktorstrom wieder zu.
- **Auswirkung:** Ein einziger `ion_blast_1`-Treffer auf gegnerisches `OXYGEN` schaltet die gegnerische Lebenserhaltung dauerhaft ab, bis die Crew erstickt; ein Ion-Treffer auf `PILOTING` setzt das gegnerische Ausweichen dauerhaft auf 0 %; reparierte `SHIELDS` oder `WEAPONS` bleiben tot.
- **Lösung:** In `EnemyAISystem.update()` pro Frame freie `reactor.currentPower` nach fester Priorität (`OXYGEN → SHIELDS → WEAPONS → ENGINES → PILOTING → MEDBAY → …`) bis `maxCapacity` auf gegnerische Systeme verteilen.

### E3. Hard-Softlock am Ausgang von Sektor 8 (kein Bosskampf, kein Kampagnensieg)
- **Dateien:** `src/game/world/SectorGenerator.ts:28-35`, `src/game/logic/StarMapNavigation.ts:80`, `src/game/scenes/StarMapScene.ts:57`, `src/game/ui/SectorMapScreen.ts:50-53, 202-214`
- **Ursache:** `SectorGenerator.generate()` erzeugt für Level 8 (`the_last_stand`, `BOSS`) einen Knoten mit `nextNodeIds: []`. Beim Erreichen des EXIT-Beacons in Sektor 8 liefert `jumpTo` `{ kind: 'EXIT' }`, und `StarMapScene.arrive()` wechselt bedingungslos auf `SECTOR_MAP_SELECTION`. Dort ist `reachable` leer und es gibt keinen Zurück-, Boss- oder Sieg-Button.
- **Auswirkung:** Ein kompletter Durchlauf endet am Ende von Sektor 8 in einem unlösbaren Softlock; die Kampagne kann nicht gewonnen werden.
- **Lösung:** Beim EXIT in Sektor 8 / `BOSS`-Sektor einen Bosskampf (z. B. Rebel Flagship) auslösen und nach dessen Sieg in einen dedizierten `CAMPAIGN_VICTORY`-Screen wechseln.

### E4. Beide spielbaren Schiffe haben 0 leere Räume — alle Store-Systeme dauerhaft unkäuflich (`FULL`)
- **Dateien:** `data/ships.json:15-23` (`kestrel_a`: 7/7 Räume belegt), `data/ships.json:212-218` (`slug_cruiser`: 5/5 Räume belegt), `src/game/logic/StorePurchase.ts:17, 63-65`, `src/game/world/StoreGenerator.ts:11-17`
- **Ursache:** `StorePurchase.purchaseBlock()` verlangt `findEmptyRoom(world, player) !== null`. Da kein spielbares Schiff einen leeren Raum besitzt, sind alle Store-Systeme (`Teleporter`, `Drone Control`, `Cloaking Drive`, `Medbay`, `Shield Booster`) dauerhaft mit `FULL` blockiert. Zudem fehlen `SENSORS` und `DOORS` auf allen Spielerschiffen und in `StoreGenerator.SYSTEM_OFFERS`.
- **Auswirkung:** `TELEPORTER` und `DRONE_CONTROL` sind im regulären Spiel zu 100 % unerreichbar; über 12 Blue Options in `data/events.json` (`SENSORS` ×7, `DOORS` ×4, `TELEPORTER` ×1) können nie ausgelöst werden.
- **Lösung:** Spielbaren Schiffen in `data/ships.json` 3–4 leere, per Tür angebundene Räume geben (und `SENSORS`/`DOORS` ins Schiffstemplate bzw. Store-Angebot aufnehmen).

### E5. Systematische Schema-Brüche in `data/events.json` zerstören 30+ Events, Kämpfe, Story-Ketten, Flags & Belohnungen
- **Dateien:** `data/events.json`, `src/game/data/EventTemplate.ts:5-18, 43-87`, `src/game/logic/EventChoices.ts:35-65`, `src/game/logic/RewardApplier.ts:45-106`, `src/game/ui/EventScreen.ts:136-157`
- **Verifizierte Brüche zwischen JSON und Code:**
  1. **8× `triggerCombatWithShipId` auf Event-Root statt auf Choice:** `sq_beat_3` (L811), `sq_beat_8` (L908), `ss_beat_4` (L1179), `sbait_beat_2` (L1565), `so_beat_2` (L1713), `sz_beat_3` (L2002), `distress_colony_rescue` (L2254), `puzzle_derelict_fail` (L2315). `resolveEventChoice` prüft nur `choice.triggerCombatWithShipId` → Kämpfe werden still übersprungen.
  2. **18× `nextEvent` statt `nextEventId`:** `sq_beat_2`, `sq_beat_5`, `sb_beat_1`, `ss_beat_1`, `ss_beat_5`, `sr_beat_1`, `st_beat_1`, `st_beat_2`, `sbait_beat_4`, `so_beat_1`, `sp_beat_1`, `sz_beat_1`, `sa_beat_1`, `distress_colony_rescue` sowie **alle 4 Antworten von `puzzle_derelict_start`**. Alle Ziel-IDs existieren, werden aber ignoriert → Modal schließt kommentarlos.
  3. **7× `setFlags: string[]` statt `setFlag: string`:** `sq_beat_1`, `sq_beat_7`, `sb_beat_5`, `sb_beat_7`, `ss_beat_5`, `sr_beat_5`, `quest_smuggler_start` (`has_smuggler_data`). Keines dieser Flags wird je gesetzt → nachgelagerte Story-/Quest-Abzweigungen bleiben dauerhaft gesperrt.
  4. **7× `reward.droneParts` & 2× `reward.weapons` komplett ignoriert:** `abandoned_station`, `fire_station_engi`, `spiders_success`, `sq_beat_4`, `sr_beat_3`, `so_beat_4`, `quest_smuggler_finish` (`droneParts`) sowie `sb_beat_3`, `puzzle_derelict_success` (`weapons: 1`). Weder im Typ `EventReward` noch in `applyEventReward` oder `EventScreen.rewardPreview` verarbeitet.
  5. **11× `triggersMap: true` ignoriert:** `sq_beat_5_scan` und alle 10 Story-Finales.
- **Lösung:** `data/events.json` gegen das TypeScript-Schema normalisieren (bzw. `droneParts`, `weapons`, `setFlags` sauber implementieren) und einen Vitest-Validierungstest ergänzen, der alle Keys und Ziel-Referenzen von `events.json` strikt prüft.

### E6. Live-WebGL2-Context-Leak in Welt-Generatoren & beim Fenster-Resize (Context-Eviction → verschwindende Schiffe/Planeten)
- **Dateien:** `src/game/world/BackgroundGenerator.ts:164-243`, `src/game/world/PlanetGenerator.ts:186-260`, `src/game/world/ShipGenerator.ts:216-324`, `src/game/ui/HangarScreen.ts:46-49`, `src/game/ui/StarMapScreen.ts:136-145`, `src/game/systems/render/HullRenderSystem.ts:21, 59-67`
- **Ursache:** Anders als `ExplosionGenerator` und `ShieldGenerator` (die auf ein 2D-Canvas blitten und `gl.getExtension('WEBGL_lose_context')?.loseContext()` aufrufen) geben diese drei Generatoren das WebGL2-Canvas mit `preserveDrawingBuffer: true` direkt zurück und **geben den WebGL2-Kontext niemals frei**.
  - Jeder bekämpfte Gegner (`HullRenderSystem`), jeder neue Planet (`RandomPlanet`) und jeder neue Sektor (`StarMapScreen`) allokiert weitere lebende WebGL2-Kontexte (`WeakMap` reagiert nicht auf GPU-Kontext-Limits).
  - Besonders drastisch: `HangarScreen.ts:46-49` generiert `BackgroundGenerator.generate(...)` beim Fenster-Ziehen **in jedem einzelnen Resize-Frame** neu → 10–30 lebende WebGL2-Kontexte in einer Sekunde.
- **Auswirkung:** Browser begrenzen aktive WebGL-Kontexte hart (Safari ~8, Chrome ~16). Beim Überschreiten werden älteste Kontexte zwangsentleert (`Too many active WebGL contexts. Oldest context will be lost.`) — Schiffsrumpf, Planet oder Sternenkarten-Hintergrund werden plötzlich komplett schwarz/transparent.
- **Lösung:** Ausgabe per `ctx2d.drawImage(glCanvas, 0, 0)` auf ein normales 2D-Canvas kopieren und den WebGL2-Kontext in einem `try/finally` sofort via `WEBGL_lose_context.loseContext()` freigeben (oder einen einzelnen geteilten Offscreen-WebGL2-Scratch-Kontext wiederverwenden). Auf dem `HangarScreen` beim Resize skalieren bzw. debouncen.

### E7. Boarding-Mechanik funktional & visuell unvollständig (Folge-Lücken nach P1-6 / P1-19)
- **Dateien:** `src/game/systems/CrewSystem.ts:23-63`, `src/game/systems/TeleportSystem.ts:46-119, 143-162`, `src/game/systems/render/CrewRenderSystem.ts:26-30`, `src/game/systems/render/CrewRosterRenderSystem.ts:32-36`, `src/game/systems/render/RoomRenderSystem.ts:121-133`, `src/game/systems/render/CrewStyle.ts:2-9`
- **Vier zusammenhängende Lücken:**
  1. **Kein Nahkampf & keine Sabotage:** Kein System löst Crew-gegen-Crew-Nahkampf oder System-Sabotage durch ungestörte Boarder aus. `CrewRaceStats.combatDamage` (Mantis `1.5`, Engi `0.5`) und `crew.skills.combat` werden im gesamten Code nirgends gelesen.
  2. **Eigene Boarder sind unsichtbar:** `CrewRenderSystem.ts:29` überspringt weiterhin jede Crew mit `world.get(owner.shipEntity, Faction)?.id === 'ENEMY'`. Da `Owner.shipEntity` seit P1-6 den aktuellen Aufenthaltsort markiert, sind teleportierte Spieler-Boarder auf dem Gegnerschiff unsichtbar (inkl. Selektionsring), obwohl P1-19 sie selektier- und steuerbar macht.
  3. **Roster & Repair-Balken vertauscht:** `CrewRosterRenderSystem.ts:34` und `RoomRenderSystem.ts:122-133` prüfen `Owner.shipEntity` statt `crewFaction(world, entity)`. Teleported Spieler-Crew verschwindet aus dem Roster; gegnerische Boarder erscheinen im Spieler-Roster und zeigen grüne Reparaturbalken. Zudem fehlen `LANIUS` und `CRYSTAL` in `CrewStyle.ts:2-9`.
  4. **Einbahnstraßen-Teleporter:** `TeleportSystem` kennt keinen Rück-Teleport (Boarder können vor Hull-Kill oder FTL-Sprung nicht gerettet werden) und verstreut mehrere ausgewählte Crew-Mitglieder über verschiedene Zufallsräume (`line 94`).
- **Lösung:** Crew-Nahkampf & Sabotage (inkl. `combat`-XP) implementieren; in allen drei Render-Systemen auf `crewFaction(world, entity) === 'PLAYER'` umstellen; Rück-Teleport und Zielraum-Wahl (oder gemeinsamer Zielraum mit getrennten Kacheln) ergänzen.

### E8. `stageRandomEvent` zieht uniform aus allen 162 Events (inkl. Story-Beats, Finales, Sub-Events & Debug-Event)
- **Dateien:** `src/game/logic/EventDeck.ts:25-30`, `data/events.json:716` (`story_test_jump2`)
- **Ursache:** Von 162 Einträgen in `data/events.json` sind nur **29** echte, eigenständige Top-Level-Events; **94** sind Story-Intros/-Beats/-Finales und **39** Folge-/Ausgangs-Sub-Events oder Quest-Enden (wie `spiders_lose`, `puzzle_derelict_fail`, `quest_smuggler_finish`, `story_test_jump2`). `stageRandomEvent` zieht blind aus dem gesamten Array.
- **Auswirkung:** Rund **82 %** aller normalen Event-Beacons (und Out-of-Fuel-`WAIT`-Events) werfen den Spieler kontextlos in fremde Story-Finales, Quest-Belohnungen oder reine Straf-Events (z. B. sofortiger Crew-Tod ohne vorherige Auswahl).
- **Lösung:** Top-Level-Events explizit markieren (oder Story-/Sub-Event-/Quest-Ziel-IDs ausschließen), `story_test_jump2` entfernen und den Pool am aktuellen Sektor (`eventPool`) ausrichten.

---

## 3. SOLLTEN korrigiert / verbessert werden (Hoch)

### E9. `NarrativeSystem` mischt alle 10 Stories in einen Run, löst Finales nie aus und vernichtet Beats auf geschützten Beacons
- **Dateien:** `src/game/systems/NarrativeSystem.ts:35-110`, `src/game/logic/StarMapNavigation.ts:89-90`
- **Ursache:**
  1. Schritt 3 (`NarrativeSystem.ts:60-67`) durchläuft nach der aktiven Story alle übrigen 9 Stories in `ALL_STORY_IDS`. Da alle Stories Beats bei Sprung 2/3/4 haben, feuern im selben Run Beats völlig anderer Stories ohne Intro.
  2. `story.finaleEvent` aus `data/stories/*.json` wird nirgends im Code gelesen — kein Story-Bogen erreicht je regulär sein Finale. `RANDOM_MAP_INJECT` liefert fest `false`.
  3. In `StarMapNavigation.ts:89-90` wird `NarrativeSystem.intercept(run)` **vor** `!isProtectedNode(node)` aufgerufen. `intercept` trägt `__beat_…` sofort in `run.narrativeFlags` ein; landet der Sprung auf einem Store/Distress-Beacon, wird der Beat verworfen und ist dauerhaft verloren.
- **Lösung:** `!isProtectedNode(node)` vor `intercept()` prüfen; Schritt 3 entfernen (oder auf dedizierte Ambient-Events begrenzen); Auslöser für `activeStory.finaleEvent` ergänzen.

### E10. `EnemyScaler`: Raketenwaffen ohne Munition, unbegrenzte Waffenzahl & nutzlose System-Injektionen
- **Dateien:** `src/game/logic/EnemyScaler.ts:41-86`, `data/ships.json:79, 158, 309, 367`, `src/game/systems/CombatSystem.ts:132-144`
- **Ursache:**
  1. Vier der sechs Gegner-Templates (`rebel_a`, `rebel_fighter`, `mantis_scout`, `auto_assault`) haben `startingResources.missiles: 0`. `EnemyScaler` tauscht ihre Waffen gegen zufällige Tier-Waffen aus (in Sektor 1–2 sind 2 von 5 Tier-1-Waffen Raketen: `leto_missile`, `artemis_missile`), ohne Munition hinzuzufügen. `CombatSystem` bricht den Schuss bei `missiles < missileCost` ab → gegnerische Raketenwerfer feuern nie.
  2. Die Schleife `while (usedPower < budget)` begrenzt weder die Waffenanzahl (`MAX_WEAPONS = 4`) noch System-Level (8), sodass späte Gegner 6–8 Waffen tragen können.
  3. Ab Sektor 2/3 injiziert `addSystemRoom` `DRONE_CONTROL` und `CLOAKING` ohne den Reaktor entsprechend zu erhöhen — und weder `CloakingSystem` noch `DroneControlSystem` oder `EnemyAISystem` nutzen gegnerisches Cloaking oder gegnerische Drohnen.
- **Lösung:** Bei Raketenwaffen `startingResources.missiles` auffüllen (z. B. `>= 6 + effectiveSector * 2`), Waffenanzahl auf 4 deckeln und `CLOAKING`/`DRONE_CONTROL` erst injizieren, wenn Gegner-KI + Reaktor sie tatsächlich bedienen.

### E11. Store-Systemkauf unvollständig (`room.system` fehlt, kein `ShieldComponent`, kein Duplikat-/Vollhüllen-Schutz)
- **Dateien:** `src/game/logic/StorePurchase.ts:13-19, 41, 51-61`, `src/game/systems/render/RoomRenderSystem.ts:64-77`, `src/game/systems/ShieldSystem.ts:20`, `src/game/world/StoreGenerator.ts:16`
- **Ursache:**
  1. `installSystem()` hängt zwar eine `SystemComponent` an den Raum, setzt aber nie `room.system = type`. Da `RoomRenderSystem.ts:64` darauf prüft, bleiben gekaufte Systeme im Raum komplett unsichtbar (kein Name, keine Balken, kein Schadensstatus).
  2. Beim Kauf von `SHIELDS` („Shield Booster") wird kein `ShieldComponent` an `player.entity` angehängt → `ShieldSystem` ignoriert das Schiff.
  3. `purchaseBlock()` prüft weder, ob das System bereits vorhanden ist, noch `ship.currentHull >= ship.maxHull` bei Hull-Repair (Klick auf „Hull Repair +2" bei voller Hülle zieht 4 Scrap ab für 0 Heilung). Zudem fehlt eine Verkaufsfunktion für überschüssige Frachtwaffen.
- **Lösung:** In `installSystem()` `room.system = type` setzen und bei `SHIELDS` ggf. `ShieldComponent` anlegen; `purchaseBlock()` um `'OWNED'` und `'FULL_HULL'` erweitern.

### E12. `ProjectileSystem` würfelt Treffer/Ausweichen beim Abschuss statt am Ziel — Cloaking gegen anfliegende Schüsse wirkungslos
- **Dateien:** `src/game/systems/ProjectileSystem.ts:70-74, 130-156`
- **Ursache:** `evaluateAccuracy()` läuft im allerersten Frame nach Spawn des Projektils. Aktiviert der Spieler `CLOAKING` (+60 % Evasion), nachdem der Gegner bereits gefeuert hat (die zentrale Cloak-Taktik in FTL), ändert das nichts mehr an den fliegenden Schüssen. Zudem erzwingt `Math.max(0.05, ...)` in Zeile 134 selbst bei 100 % Evasion eine 5-%-Resttrefferchance.
- **Lösung:** Ausweichwurf erst bei Erreichen des gegnerischen Schild-/Rumpf-Perimeters durchführen (mit sofortigem Miss-Overshoot) und bei `evasion >= 1.0` echte 0 % Trefferchance zulassen.

### E13. Energie-Exploits & Zoltan-Waffen-Bug (`Cloaking`, `Drones`, `WeaponMath`, `Pre-Igniter`, `PlayerWeapons`)
- **Dateien:** `src/game/systems/CloakingSystem.ts:52-88`, `src/game/systems/DroneControlSystem.ts:89-111, 124`, `src/game/logic/WeaponMath.ts:26`, `src/game/logic/EncounterSetup.ts:60-66`, `src/game/logic/PlayerWeapons.ts:25-36`
- **Ursachen & Auswirkungen:**
  1. **Gratis-Cloak & Gratis-Drohnen:** `CloakingSystem` prüft `systemPower` nur beim Drücken von `C`, `DroneControlSystem` nur beim Deploy (`D`). Danach kann der Spieler alle Energie aus `CLOAKING` bzw. `DRONE_CONTROL` abziehen (oder die Systeme können zerstört werden) — 15 s Cloak und beide Drohnen laufen für 0 Energie weiter.
  2. **Waffen-Juggling-Exploit:** `calculateWeaponCharge` friert bei `!isPowered` die Ladung ein (`return currentCharge`), statt sie abzubauen. Mit 2 Waffenenergie lassen sich mehrere 2-Energie-Waffen nacheinander auf 100 % aufladen und direkt hintereinander abfeuern. Zudem lädt `weapon_pre_igniter` in `EncounterSetup.ts:61-65` auch **nicht** mit Energie versorgte Waffen auf 100 %.
  3. **Zoltan-Energie für Waffen blockiert:** `PlayerWeapons.freeWeaponPower()` liest `sys.currentPower` statt `systemPower(world, player.entity, 'WEAPONS')`. Ein Zoltan im Waffenraum kann daher keine Waffe einschalten (`not-allowed`), obwohl `CombatSystem` die Zoltan-Energie anerkennt.
- **Lösung:** Cloak-Energie während Aktivität/Cooldown sperren und Cloak bei `power <= 0` abbrechen; Drohnen pro Frame gegen aktuelles `systemPower('DRONE_CONTROL')` pausieren/abschalten; entpowerte Waffenladung abbauen und `weapon_pre_igniter` auf `userPowered` begrenzen; in `PlayerWeapons.ts` `systemPower()` nutzen.

### E14. Beam-Waffen: unbegrenzte Schiffsbreite, Doppelreihen-Clipping und fehlende Effekte/XP
- **Dateien:** `src/game/systems/CombatSystem.ts:222-287`, `src/game/systems/render/CombatFxRenderSystem.ts:55-64`, `src/game/vfx/ExplosionGenerator.ts:126-132`
- **Ursache:**
  1. `fireBeam` trifft **jeden** Raum des Zielschiffs, dessen Y-Bereich `beamY` enthält — ohne Begrenzung der Strahllänge. Auf 5-Raum-Reihenschiffen (`rebel_a`, `rebel_fighter`, `pirate_interceptor`, `mantis_scout`, `auto_assault`) verursacht ein 1-Energie-`mini_beam` 5 Hüllen- + 5 Systemschaden; ein `halberd_beam` macht 10 Hüllenschaden (One-Shot).
  2. Die inklusiven Grenzen `beamY < roomTop || beamY > roomBottom` (Z. 268) treffen auf `auto_scout` (wo `beamY` exakt auf der Kante `y = 1 * TILE_SIZE` liegt) beide Reihen (alle 4 Räume) gleichzeitig.
  3. `fireBeam` ignoriert `tpl.damage.crew`, `tpl.fireChance` (`mini_beam`: 0,1), `tpl.breachChance`, emittiert kein `RoomHit` (die vor-gerenderte 36-Frame-`'BEAM'`-Explosion ist toter Code), vergibt keine Gunnery-XP und zeichnet visuell nur eine Linie zum einzelnen Zielraum statt des Sweeps.
- **Lösung:** Strahllänge begrenzen (z. B. 2–4 Kacheln oder echte Linien-Schnittprüfung), halboffenes Intervall `[roomTop, roomBottom)` verwenden, Crew-/Feuer-/Breach-Effekte, `RoomHit`-Events und Gunnery-XP ergänzen.

### E15. Taktische Pause (`Space`) & blockierende Tutorial-Modals undicht (Folge-Lücken nach P1-2)
- **Dateien:** `src/main.ts:146-160`, `src/game/scenes/CombatScene.ts:31, 60-61`, `src/game/systems/TutorialSystem.ts:140-154`, `src/engine/IInput.ts`, `src/engine/Input.ts`
- **Ursache:**
  1. **1-Frame-Nachlauf bei Pause:** `main.ts:156` ruft `Time.tick()` mit dem alten `router.isPaused()` auf, *bevor* `CombatScene.ts:31` `Space` verarbeitet → beim Pausieren läuft noch ein voller Simulationsframe durch.
  2. **Feuern während Pause:** `CombatScene.ts:61` ruft `s.combat.update(world)` auch bei `this.paused === true` (`dt === 0`) auf. Wird einer bereits vollgeladenen Waffe (z. B. Pre-Igniter oder Beam) in der Pause ein Ziel zugewiesen, feuert sie sofort während der Pause (inkl. Cloak-Abbruch, Munitionsabzug und sofortigem Beam-Schaden).
  3. **Tutorial-Modal leakt Hotkeys & Gegner-KI:** `TutorialSystem.handleInput()` konsumiert nur Mausklicks (`consumeMouse`), nicht Tastatureingaben. Während ein blockierendes Tutorial offen ist, bleiben `Space` (Pause), `C` (Cloak), `T` (Teleport) und `D` (Drohnen + Drohnenteil-Verbrauch) aktiv, und `CombatScene.ts:60` führt `enemyAI.update(world)` weiter aus (`if (!this.paused)` ohne `!isTutorialOpen(world)`).
- **Lösung:** `consumeAllKeys()`/`consumeKey()` auf `IInput` ergänzen und im Tutorial aufrufen; Simulations-/AI-/Combat-Updates in `CombatScene` auf `!paused && !isTutorialOpen(world)` gaten; Pause-Toggle vor `Time.tick()` auswerten oder `dt = 0` im selben Frame erzwingen.

### E16. Crew-Tod außerhalb von Combat & nach Hull-Kill mit Boardern löst kein `GAME_OVER` aus (Folge-Lücke nach P1-5)
- **Dateien:** `src/game/scenes/EventScene.ts:36, 43, 64-67`, `src/game/scenes/StarMapScene.ts:24-25`, `src/game/scenes/VictoryScene.ts:23-28`, `src/game/systems/VictorySystem.ts:103-121`
- **Ursache:**
  - `EventScene.playerDestroyed()` prüft nur `currentHull <= 0`, nicht ob `loseCrewMember` / `crewDamage` die letzte Crew getötet hat.
  - `StarMapScene.update()` tickt `oxygen` und `crew` (Crew kann auf der Karte ersticken/verbrennen), prüft aber nie auf 0 lebende Spieler-Crew.
  - Zerstört der Spieler die gegnerische Hülle, während sein letztes Crew-Mitglied auf dem Gegnerschiff boardet, gibt es `VICTORY`; beim Einsammeln vernichtet `destroyEnemyShip()` das letzte Crew-Mitglied mit dem Gegnerschiff und kehrt mit 0 Crew zur Sternenkarte zurück.
- **Lösung:** Gemeinsamen `isPlayerDefeated(world)`-Check (Hülle ≤ 0 **oder** 0 lebende Spieler-Crew) in `EventScene`, `StarMapScene`, nach `VictoryScene`-Collect und nach FTL-Escape aufrufen.

### E17. FTL-Escape hinterlässt Gegner-Entitäten in `world`, umgeht `GAME_OVER` und verletzt P1-2-Klickreihenfolge
- **Dateien:** `src/game/scenes/CombatScene.ts:39, 42, 75, 80-88`, `src/game/ui/FtlButton.ts:30-38, 62-76`, `src/game/systems/FtlDriveSystem.ts:54-56`
- **Ursache:**
  1. Bei `FtlJumpRequest` (Z. 80–84) wird `s.victory.destroyEnemyShip(world)` + `s.victory.reset()` nicht aufgerufen → Gegnerschiff, gegnerische Crew, Projektile, Explosionen und zurückgelassene Boarder bleiben über `STAR_MAP`/`STORE`/`EVENT` hinweg in `world` aktiv (und werden von `StarMapScene`s `oxygen`/`crew` weiter simuliert).
  2. Durch 1-Frame-Event-Verzögerung läuft auf Frame N+1 erst die gesamte Kampfsimulation, dann Zeile 80 (`FtlJumpRequest`) **vor** Zeile 87 (`checkCombatEnd`). Stirbt der Spieler auf Frame N+1, flieht er trotzdem mit 0 Hülle / 0 Crew auf die Sternenkarte.
  3. `s.ftlButton.update(world)` läuft erst bei Z. 75 (nach `TargetingSystem` und `SelectionSystem`) und konsumiert Klicks nur bei `ftlCharge >= 1.0`. Ein Klick auf `FTL ESCAPE` bricht daher erst Targeting ab bzw. deselektiert ausgewählte Crew; zudem übermalt der Ladebalken bei Hover den eigenen Tooltip.
- **Lösung:** Bei FTL-Escape `destroyEnemyShip` + `reset` + Defeat-Check ausführen; `checkCombatEnd` vor `FtlJumpRequest` prüfen; `FtlButton` in `handleInput` (vor Welt-Input, immer konsumierend bei Hover) und `draw` (Balken vor Tooltip) trennen.

### E18. `EncounterSetup` resettet Kampfzustand zwischen Gefechten nicht; `VictorySystem`-Priorität bei gleichzeitigem Kill
- **Dateien:** `src/game/logic/EncounterSetup.ts:32-66`, `src/game/systems/VictorySystem.ts:71-91`
- **Ursache:**
  1. `startEncounter()` setzt nur `ftlCharge = 0` und `targetRoomEntity = undefined`, aber **nicht** `Weapon.charge`, `Cloak` (`isActive`, `durationTimer`, `cooldownTimer`), `Teleporter.recharge` oder `System.ionDamage`/`ionTimer`. Ein Spieler kann daher bereits getarnt oder mit 95 % geladenen Waffen in den nächsten Kampf starten (oder mit noch laufendem Cooldown).
  2. Tötet derselbe Treffer das letzte gegnerische Crew-Mitglied und senkt die gegnerische Hülle auf `0`, prüft `VictorySystem.checkCombatEnd` `isEnemyCrewDead` (Z. 72) **vor** `!isEnemyAlive` (Z. 83) → Spieler erhält Crew-Kill-Bonus und gerettete Boarder trotz explodiertem Schiff.
- **Lösung:** In `startEncounter()` Spieler-Waffenladung (vor Pre-Igniter), Cloak-Timer, Teleporter-Cooldown und Ion-Schaden sauber zurücksetzen; in `VictorySystem` Hüllenzerstörung vor Crew-Kill prüfen.

### E19. `Input.ts`: Hängende Tasten/Maustasten, veraltete Klickkoordinaten & Pre-Load-Input-Pufferung
- **Dateien:** `src/engine/Input.ts:25-62`, `src/main.ts:64, 122-177`
- **Ursache:**
  1. Kein `window`-`blur`- oder `document`-`visibilitychange`-Handler → Tab-Wechsel oder Klick auf `/impressum.html` bei gedrückter Taste/Maustaste friert `keysDown`/`buttonsDown` dauerhaft ein.
  2. `mouseup` hängt an `canvas` (Z. 52) statt an `window` → Loslassen außerhalb des Canvas lässt `buttonsDown` dauerhaft `true`.
  3. `mousedown` (Z. 47) aktualisiert `mouseX`/`mouseY` nicht aus `e.clientX`/`e.clientY` → Klicks ohne vorheriges `mousemove` (z. B. nach Fokuswechsel oder per Touch/Stylus) prüfen gegen alte Koordinaten (initial `0, 0`).
  4. `new Input(canvas)` wird vor `await loadAssets()` registriert → Klicks während des Ladens lösen auf Frame 1 im `HangarScreen` aus.
- **Lösung:** `mouseup` an `window` binden; bei `blur`/`visibilitychange` alle Held-Sets leeren; `mouseX`/`mouseY` auch in `mousedown` aktualisieren; `input.update()` einmal nach `loadAssets()` vor Start der Loop aufrufen und eine `destroy()`-Methode für Listener ergänzen.

### E20. Daten-Integrität, Economy-Bugs & Sektor-1-/Quest-Inkonsistenzen
- **Dateien:** `data/sectors.json`, `data/drones.json:28, 38`, `data/augments.json:29`, `data/ships.json:200-249`, `data/events.json:72-86, 1756-1768`, `src/game/ui/StarMapScreen.ts:104`, `src/game/logic/RewardApplier.ts:51-57, 109-120`, `src/game/logic/RunSetup.ts:70-74`, `src/game/logic/StarMapNavigation.ts:30-34, 48-54`, `src/game/logic/EventChoices.ts:62-63`
- **Verifizierte Fehler:**
  1. **`sectors.json`:** 15 von 18 IDs in `eventPool` existieren nicht in `events.json` (`event_trader_meet`, `event_boss_phase_1` etc.); zudem werden `eventPool`, `storeCount` und `nebulaChance` im Code überhaupt nicht ausgewertet.
  2. **`drones.json`:** `defense_drone_1` und `defense_drone_2` referenzieren `"weaponId": "drone_defense_laser"`, die in `weapons.json` nicht existiert.
  3. **`augments.json` Tippfehler & unerreichbar:** `augments.json:29` definiert `"long_ranged_scanners"`, `StarMapScreen.ts:104` prüft aber `'long_range_scanners'` (ohne `d`). Außerdem wird `AssetLoader.getJSON('augments')` nirgends aufgerufen und kein Schiff/Store/Event vergibt jemals ein Augment.
  4. **`scrap_recovery_arm` fehlerhaft:** `applyEventReward` (Z. 54) multipliziert auch **negative** Scrap-Werte (`-20` → `-22` Kosten!), während `applyCombatReward` (Z. 114) das Augment völlig ignoriert.
  5. **Free-Fuel-Exploit & unclamped Ressourcen:** `merchant_fuel[0]` (`scrap: -15, fuel: 4`) und `so_beat_5[0]` (`scrap: -10`) haben kein Scrap-Requirement → bei 0 Scrap gibt es 4 Gratis-Treibstoff. `reward.fuel` und `reward.missiles` werden in `RewardApplier.ts:56-57` nicht auf `>= 0` geclampt. Außerdem schließen sich `reward` und `nextEventId` auf derselben Choice in `EventChoices.ts:62-63` gegenseitig aus.
  6. **`slug_cruiser` Dual-Use-Template:** Ist im Hangar spielbar (`playable: true`), besitzt aber Gegner-Werte (`maxHull: 18` statt `30`, `startingResources.fuel: 0`, keine `MEDBAY`, keine Airlocks, nur `burst_laser_1`) und wird gleichzeitig in `slug_surrender_trick` als Gegner gespawnt.
  7. **Sektor 1 & Quest-Leak:** `RunSetup.ts:74` übergibt `sectorTree[0]` nicht an `enterSector()`, sodass Sektor 1 zufällig abweicht. `enterSector()` leert `run.activeQuests` nicht → offene Quests aus Sektor N feuern auf fremden Beacons mit gleicher numerischer `nodeId` in Sektor N+1; `assignQuestNodes` schließt bereits belegte Quest-Nodes nicht aus.
- **Lösung:** Daten-Referenzen reparieren und per Test absichern; `scrap_recovery_arm` nur bei `scrap > 0` sowie im Combat-Loot anwenden; `merchant_fuel`/`so_beat_5` mit Scrap-Requirement versehen; Ressourcen clampen; `slug_cruiser` trennen; `sectorTree[0]` durchreichen und `activeQuests` bei Sektorwechsel zurücksetzen.

### E21. Star Map: Resize-Softlock, Navigations-Lücken & ignorierte `event.hazard`-Felder
- **Dateien:** `src/game/logic/StarMapGenerator.ts:40-60, 68`, `src/game/logic/StarMapNavigation.ts:14, 70, 78-96`, `src/game/ui/StarMapScreen.ts:101, 127, 136-145, 159`, `src/game/systems/HazardSystem.ts:52`, `src/game/ui/EventScreen.ts:88-93`
- **Ursachen & Auswirkungen:**
  1. **Resize-Softlock:** `generateStarMap` speichert `node.x`/`node.y` in absoluten Pixeln; verkleinert man das Fenster nach Sektoreintritt, wandern `EXIT` und rechte Beacons aus dem Canvas und sind nicht mehr anklickbar. `StarMapScreen.background()` reagiert nicht auf Größenänderungen (schwarzer Rand beim Vergrößern). Zudem macht `REBEL_ADVANCE = 70 px` die Flottengeschwindigkeit um Faktor ~2 von der Monitorbreite abhängig.
  2. **Fehlende/falsche Beacon-Handler in `jumpTo`:** `DISTRESS`-Beacons fallen auf `default` (generisches Event) zurück; `if (node.isExit)` läuft vor `if (node.x <= map.rebelFleetX)` (überrannte EXITs haben keinen Rebellenkampf); `if (wasVisited)` läuft vor `STORE` (besuchte Stores lassen sich nicht erneut betreten); Nebel-Sektoren/-Beacons halbieren den Flottenvormarsch nicht (trotz Sektorbeschreibung).
  3. **Wahrscheinlichkeits-Überlauf:** In `StarMapGenerator.ts:53-57` sind die Schwellen additiv (`hostileChance + 0.12 + 0.15`). In `mantis_homeworlds` (`hostileChance: 0.80`) ergibt sich `1.07 > 1.0` → 0 % normale `EVENT`-Beacons; in `the_last_stand` (`1.0`) sind 100 % `COMBAT`. *(Hinweis zu P3-3: Dass fast alle sichtbaren Beacons `[DISTRESS]` sind, liegt an Z. 68, da außer `EXIT` und Start-Nachbarn ausschließlich `DISTRESS`-Beacons initial `VISIBLE` sind.)*
  4. **`event.hazard` wirkungslos:** `asteroid_miner`, `solar_flare_combat` und `nebula_ambush` zeigen im `EventScreen` ein Hazard-Banner, aber `HazardSystem` liest nur den Knoten-Hazard — auf normalen Beacons startet der Kampf ohne Hazard.
  5. **Kanten bei `VISIBLE`-Beacons fehlen:** `StarMapScreen.ts:159` zeichnet Kanten nur für `VISITED`/`ADJACENT`, nicht für `VISIBLE` (z. B. nach „Reveal Map").
- **Lösung:** Normalisierte `[0, 1]`-Koordinaten & relative Flottengeschwindigkeit nutzen; `jumpTo`-Reihenfolge korrigieren (`rebelFleetX` vor `isExit`, besuchte Stores zulassen, `DISTRESS`-Pool, Nebel-Halbierung); `RunState.encounterHazard` für Event-Hazards ergänzen.

### E22. Kritische UI-/Render-Funktionsbugs (über P3-1..P3-4 hinaus)
- **Dateien:** `src/game/systems/render/PowerPanelRenderSystem.ts:102-114, 125-156`, `src/game/logic/CombatLayout.ts:83-103`, `src/game/scenes/CombatScene.ts:70-76`, `src/game/systems/render/TooltipRenderSystem.ts:86-109`, `src/game/ui/StoreScreen.ts:58-82`, `src/game/ui/ShipOverviewScreen.ts:69, 81-153`, `src/game/ui/EventScreen.ts:73-78`, `src/game/systems/render/CrewRosterRenderSystem.ts:15`
- **Verifizierte Funktionsfehler:**
  1. **Reaktor-Pips 15–25 & Level-8-System-Pips abgeschnitten (Folge-Lücke nach P1-13):** In `drawReactor()` passen nur 7 Zeilen × 2 Spalten = 14 Pips ins 102-px-Panel; aufgewertete Balken 15–25 (und Balken 8 bei Systemen) werden außerhalb des Canvas gezeichnet.
  2. **Weapon Bar blockiert Power-Panel-Klicks (`< 1184 px`):** Bei 8–9 Systemen und 4 Waffen überlappt Waffe 1 die rechten System-Spalten (`TELEPORTER`, `DRONE_CONTROL`, `CLOAKING`). Da `TargetingSystem` vor `PowerPanelInputSystem` läuft und Klicks konsumiert, werden diese Systeme unanklickbar.
  3. **Z-Order-Bruch im Kampf:** `CombatScene.ts:72-75` rendert Projektile (inkl. Asteroiden ab `y = -30`), Explosionen und Partikel **nach** `RenderSystem.update()` — also **über** HUD-Leisten und Tooltips.
  4. **Geheime Gegner-Crew leakt über Tooltip:** `TooltipRenderSystem.crewCard()` (Z. 86–109) filtert nicht nach Fraktion; Überfahren des Gegnerschiffs verrät Position, Name, Rasse, HP und Skills unsichtbarer Gegner-Crew.
  5. **Verschwindende Panels & Footer-Klick-Kollisionen:** Unter `< 756 px` Breite blenden `StoreScreen.ts:71` (SYSTEMS) und `ShipOverviewScreen.ts:134` (CREW) ganze Spalten ersatzlos aus. Ohne Clipping/Scrolling laufen Listen über die Footer-Buttons; weil der Footer-Klicktest zuletzt läuft, überschreibt er den Item-Klick und verlässt den Screen statt zu kaufen/auszurüsten. In `EventScreen.ts:75-78` rutschen lange Events mit `my < 0` und unteren Choice-Buttons aus dem Viewport. `CrewRosterRenderSystem` kappt hart bei 5 Crew-Mitgliedern (während kein Crew-Limit von 8 existiert).
- **Lösung:** Reaktor-Pips mehrspaltig/kompakt skalieren; `WeaponBar.startX` am rechten Rand des Power-Panels clampen; Welt-FX vor HUD-Layern rendern; `crewCard` nach `crewFaction === 'PLAYER'` filtern; proportionale Spalten, Clipping/Pagination und `MAX_CREW = 8` einführen.

---

## 4. SOLLTEN / KÖNNTEN optimiert werden (Mittel)

### E23. Waffen-, Projektil- & Drohnen-Lücken
- **Dateien:** `src/game/systems/CombatSystem.ts:132-162`, `src/game/systems/ProjectileSystem.ts:20, 101-103, 257`, `src/game/systems/CloakingSystem.ts:46, 93-102`, `src/game/systems/DroneControlSystem.ts:58-62, 155-325`, `src/game/systems/ShipLayoutSystem.ts:15, 25`
- **Befunde:**
  1. `CombatSystem.fireWeapon` setzt `weapon.charge = 0` (Z. 132) **vor** der Munitions- und Zielprüfung → leere Raketenwaffen verlieren bei 100 % zyklisch ihre Ladung statt feuerbereit zu warten.
  2. `ProjectileComponent` übernimmt weder `tpl.damage.crew` (stattdessen fest `CREW_HIT_DAMAGE = 15`, obwohl `breach_missile` 60 / `hermes_missile` 45 / `heavy_laser_1` 30 definiert) noch `tpl.damage.system` getrennt von `hull`.
  3. Bereits auf 100 % geladene Gegnerwaffen erhalten trotz aktivem Spieler-Cloak ein Ziel in `EnemyAISystem` und feuern sofort durch den Cloak hindurch.
  4. `DroneControlSystem` ist komplett auf den Spieler und 2 feste Schematics (`combat_drone_1`, `sys_repair_drone`) hartcodiert, ignoriert `drone.weaponId`, hat leere Platzhalter für `EXTERNAL_DEFENSE`, `INTERNAL_COMBAT` und `BOARDING`, und interne Reparaturdrohnen löschen keine Brände/Breaches und wandern beim Fenster-Resize vom Schiff (da `ShipLayoutSystem` Drohnen ausnimmt). Außerdem leakt `spawnDrone` eine leere Entität, wenn `findPlayerShip` nach `createEntity()` `null` liefert (Z. 171–192).

### E24. Autopilot, FTL-Escape-Voraussetzungen & Gegner-Crew-KI
- **Dateien:** `src/game/systems/EvasionSystem.ts:50-58`, `src/game/systems/FtlDriveSystem.ts:38-41, 54-56`, `src/game/systems/EnemyAISystem.ts:194-245, 285-311`
- **Befunde:**
  1. `EvasionSystem` und `FtlDriveSystem` lesen `systemLevel(..., 'PILOTING')` (Upgrade-Obergrenze) statt `systemPower` → ein auf Level 3 aufgewertetes, aber auf 1 Balken beschädigtes Cockpit behält fälschlich Level-3-Autopilot (80 %).
  2. `canFtlEscape()` prüft nur `ftlCharge >= 1.0`, nicht ob `ENGINES` und `PILOTING` noch betriebsbereit/bemannt sind.
  3. Gegner-Crew-KI (`EnemyAISystem`): `findMostDamagedRoom()` ignoriert `hasFire` und `hasBreach` komplett; Reparatur (Priorität 2) steht vor Stations-Halten (Priorität 3), sodass der gegnerische Pilot bei jedem Schaden das Cockpit verlässt (0 % Evasion); fehlende Medbay-Hysterese (Heilung bricht bei 25,1 % HP ab → Ping-Pong); `isSystemPowered` ignoriert `zoltanBonus`; nur 1 Reparaturziel pro Frame.

### E25. `RepairSystem`, `CrewSystem`, `OxygenSystem`, `DoorSystem`, `ShipFactory` & XP-System
- **Dateien:** `src/game/systems/RepairSystem.ts:35, 43-87, 122-156`, `src/game/systems/CrewSystem.ts:31-40, 67-100`, `src/game/systems/OxygenSystem.ts:54, 126-136, 232-243`, `src/game/systems/HazardSystem.ts:127-135`, `src/game/systems/ProjectileSystem.ts:315-346`, `src/game/systems/DoorSystem.ts:57-60`, `src/game/logic/CrewXP.ts:22-32`, `src/game/world/ShipFactory.ts:290-308`, `src/game/logic/ShipUpgrades.ts:36-45`
- **Befunde:**
  1. **Reparieren im Gehen & fehlender Ship-Filter:** `RepairSystem` prüft `Pathfinding.path.length === 0` nicht (Crew löscht/repariert im Durchlaufen). Sowohl `RepairSystem` als auch `CrewSystem` matchen Raum-Pixelgrenzen ohne `Owner.shipEntity`-Filter (Gefahr bei überlappenden Schiffen).
  2. **Feuer-Status & Vakuum-Entzündung:** `OxygenSystem.fireDamageProgress` wird beim Erlöschen oder Schiffstod nie gelöscht (Rest-Fortschritt überlebt bis zum nächsten Brand + Memory-Leak); Vakuum-Löschung setzt `room.fireHealth` nicht auf `0`; `applyFireSpread` und `HazardSystem.tickSolarFlare` prüfen `oxygen.level > 0` nicht (entzünden Vakuumräume für 1 Frame Brandschaden).
  3. **XP- & Rassen-Lücken:** `awardGunneryXP` vergibt XP auch an feindliche Boarder und durchlaufende Crew im Waffenraum; `piloting`, `engineering` und `combat` erhalten nirgends im Code XP; `awardXP` ignoriert den Human-Lernbonus und verwirft Überschuss-XP beim Level-Up; `EXPLODES_ON_DEATH` (Zoltan), `TELEPATHY` (Slug) und `LOCKDOWN` (Crystal) aus `crew_stats.json` sind nicht implementiert.
  4. **Türen, Spawn-Kachel & Ion-Storm-Upgrade:** `DoorSystem.ts:57-60` schaltet die *erste* Tür im 16-px-Radius statt der *nächsten* (an Raumecken überlappen Hit-Kreise um 7,3 px), und geschlossene Türen blockieren/bremsen weder Crew noch Boarder; `ShipFactory.spawnCrewMember` ignoriert `crewData.roomId` und spawnt auf der Kachelkreuzung von 2×2-Räumen; `ShipUpgrades.upgradeReactor` auf einem `ION_STORM`-Beacon aktualisiert `stormLocked` nicht; `SelectionSystem` nutzt unterschiedliche Hitboxen für Hover (14-px-Kreis) vs. Klick (Grid-Kachel).

### E26. Cross-Scene- & Cross-Run-State-Leaks sowie Tutorial-Feinheiten
- **Dateien:** `src/game/scenes/Scene.ts`, `src/game/resources/TargetingState.ts`, `src/game/resources/TutorialState.ts`, `src/game/resources/UiAnchors.ts`, `src/game/systems/ParticleSystem.ts:19`, `src/game/systems/render/CombatFxRenderSystem.ts:25`, `src/game/systems/render/ShieldRenderSystem.ts:27`, `src/game/systems/HazardSystem.ts:42-48`, `src/game/systems/TutorialTriggerSystem.ts:68-71`, `src/game/logic/EventChoices.ts:24-28`
- **Befunde:**
  - `Scene` hat keinen `exit()`-Hook. Beim Verlassen von `COMBAT` oder bei `startNewRun()` werden `Targeting.selectedWeapon`, der `<canvas>`-CSS-Cursor (`crosshair`/`pointer`/`not-allowed`), `Tutorial.open`/`Tutorial.queue`, `UiAnchors`, `ParticleSystem.pool`, `CombatFxRenderSystem.beams`, `ShieldRenderSystem.flashTimers`, `HazardSystem`-Timer sowie `RepairSystem.repairProgress` nicht zurückgesetzt → eingefrorene Partikel/Beams, hängender Zielmodus, festhängender Cursor und Kampf-Tutorials auf `STAR_MAP`/`HANGAR`/`GAME_OVER`.
  - `tut_fleet` feuert beim ersten Öffnen der Sternenkarte, obwohl `rebelFleetX = -250 <= 0` ist (noch keine rote Zone sichtbar, kein `UiAnchors['fleet']`).
  - `EventChoices.isBlueChoice` färbt auch reine Scrap-Zahlungen (`requirementId: "scrap:45"`) als Blue Option ein.

### E27. `LayoutEngine` verwirft `Panel`-Kinder stillschweigend & Flex-/Prozent-Rechenfehler
- **Dateien:** `src/engine/ui/LayoutEngine.ts:47-54, 131-164`, `src/engine/ui/UITypes.ts:6`
- **Ursache:** Zeile 53 kommentiert `// Panel / Spacer / Text with children: treat like Column`, enthält aber keinen `else`-Zweig → Kinder innerhalb eines `Panel` werden still verworfen. Unparsbare `%`-Strings erzeugen `NaN`-Bounds; Kinder mit Nicht-`%`-String-Dimension plus `flexGrow > 0` verzerren `totalFlexGrow` und schieben überschüssigen Platz dem letzten Flex-Kind zu.

### E28. `Renderer`, `UIRenderer` & Screen-Detailfehler
- **Dateien:** `src/engine/Renderer.ts:51-66, 216-329`, `src/engine/ui/UIRenderer.ts:16, 51, 107-118, 167-171, 185`, `src/game/systems/render/BackgroundRenderSystem.ts:19-36`, `src/game/systems/render/RoomRenderSystem.ts:84-101`, `src/game/systems/render/TooltipRenderSystem.ts:143, 151`, `src/game/systems/render/WeaponBarRenderSystem.ts:76`, `src/game/systems/render/CrewSkillSheetRenderSystem.ts:70`, `src/game/ui/EventScreen.ts:145-146`, `src/game/ui/VictoryScreen.ts:71`, `src/game/ui/StoreScreen.ts:82`, `src/game/ui/HangarScreen.ts:97-100, 173-176`, `src/game/ui/SectorMapScreen.ts:136-195`, `src/game/world/ShipIconRenderer.ts:128`
- **Verifizierte Fehler:**
  - `Renderer.drawRect(..., false)` setzt kein `ctx.lineWidth` → übernimmt geleakte Strichstärken (z. B. `8 px` aus `UIRenderer.drawHazardPanel` oder `2 px` aus `drawSciFiPanel`).
  - `Renderer.drawTooltip(x, y, '')` liefert `Math.max(...[]) = -Infinity` (`boxW = -Infinity`); `drawTooltipCard` clampt links (`bx >= 4`) nicht; beide clampen unten (`cssHeight`) nicht; `wrapLines` ignoriert `\n`.
  - `UIRenderer.drawPill` kann bei `h < 0` einen `RangeError` in `roundRect` werfen; `chamferFor` clampt nicht gegen negative Maße.
  - `BackgroundRenderSystem.ts:34-35` zeichnet den Planeten **vor** dem Sternenfeld → Sterne scrollen sichtbar *vor* der Planetenscheibe, und bei Fenstervergrößerung bleiben neue Randbereiche sternenlos.
  - `RoomRenderSystem` zeichnet `FIRE`, `BREACH` und `⚠ DMG` auf exakt dieselben Pixelkoordinaten (überschreiben sich) und zeigt weder `ionDamage` noch `zoltanBonus` im Raum an.
  - `EventScreen.rewardPreview()` rendert `+-1 fuel` / `+-2 missiles` bei negativen Werten; `VictoryScreen` zeigt rohe `reward.weaponId` (`weapon_burst_laser_2`) statt Display-Name; `StoreScreen.ts:82` startet die Item-Pill auf dem linken Panelrand (`x` statt `x + PAD`) und überlappt die Preis-Pill; `HangarScreen` & `SectorMapScreen` zeichnen Tooltips vor späteren Panels/Legenden (werden übermalt), und `HangarScreen` kann bei kleiner Fensterhöhe negativen `previewScale` (kopfüber gespiegeltes Schiff) erzeugen; `TooltipRenderSystem` zeigt `"Damage: 0 (needs repair)"` bei `0 < damageAmount < 0.5` und hat keinen `maxCharge > 0`-Guard; `WeaponBarRenderSystem` clampt `charge / maxCharge` nicht auf `1`; `CrewSkillSheetRenderSystem` wirft `RangeError` bei `level > 2`; `ShipIconRenderer` nutzt `color + '22'` (bricht bei `rgba()`/`#rgb`).
  - **HiDPI-Lücke (nach P1-8):** `BackgroundGenerator`, `ShipGenerator` und `PlanetGenerator` rendern Offscreen-Canvases nur in 1× CSS-Auflösung und werden bei DPR 2 bilinear hochskaliert.

### E29. Performance-Engpässe im 60-FPS-Loop & beim Boot
- **Dateien:** `src/game/systems/EnemyAISystem.ts:218-224`, `src/game/vfx/ExplosionGenerator.ts:255`, `src/game/world/ShipGenerator.ts:86-118, 314`, `src/game/systems/ProjectileRenderSystem.ts:59-95`, `src/game/systems/render/ShieldRenderSystem.ts:80`, `src/game/systems/render/CombatHudLayout.ts:70-73`, `src/engine/ui/UIRenderer.ts:51-53`, `src/game/systems/render/BackgroundRenderSystem.ts:71`, `src/game/systems/render/HullRenderSystem.ts:40-45, 87-96`
- **Befunde:**
  1. **60-FPS-Pathfinder-Rebuild:** Verletzte gegnerische Crew (`< 25 % HP`), die bereits in der `MEDBAY` steht, löst 60× pro Sekunde `findCrewPath` → `new Pathfinder(rooms, doors)` + A\* aus.
  2. **144 synchrone GPU-Stalls beim Start:** `ExplosionGenerator.ts:255` ruft `gl.finish()` innerhalb der 36-Frame-Schleife × 4 Sheets auf (und startet 4 getrennte WebGL2-Kontexte).
  3. **283-Tap-Shader beim Kampfeintritt:** `ShipGenerator.ts:86-118` führt `15×15 + 7×7 + 3×3 = 283` Textur-Lookups pro Fragment aus (der `7×7`-Block liest redundant aus dem `15×15`-Block) plus `gl.finish()`.
  4. **`ctx.shadowBlur` pro Projektil pro Frame:** `shadowBlur = 12–15` (bei DPR 2 effektiv 24–30 px Blur) auf jedem Laser/Ion-Geschoss in `ProjectileRenderSystem`.
  5. **Pause-ignorierende `Date.now()`-Animationen:** `ProjectileRenderSystem.ts:88` und `ShieldRenderSystem.ts:80` nutzen `Date.now()` statt akkumulierter Spielzeit → Schilde/Ion-Ringe animieren in der Pause weiter.
  6. **Redundante Per-Frame-Allokationen:** `CombatHudLayout` löst das komplette Flex-Layout bei konstanter Fenstergröße 60×/s neu; `UIRenderer.drawSciFiPanel` erstellt 540+ `CanvasGradient`s/s (auch bei `fillTop === fillBottom`); `playerPanelSystems()` und `playerWeapons()` werden je 3×/Frame neu abgefragt/sortiert.

### E30. WebGL2-Fallback- & Boot-Resilienz
- **Dateien:** `src/game/vfx/ExplosionGenerator.ts:189-192, 287-292`, `src/game/vfx/ShieldGenerator.ts:115-118, 184-189`, `src/game/world/{Background,Planet,Ship}Generator.ts`, `src/main.ts:97-118, 177`
- **Befunde:**
  - Ohne WebGL2 geben `ExplosionGenerator.makeFallbackSheet()` und `ShieldGenerator.makeFallback()` komplett **leere transparente Canvases** zurück → Schilde und Explosionen sind vollständig unsichtbar.
  - Bei Shader-Compile-/Link-Fehlern geben `BackgroundGenerator`, `PlanetGenerator` und `ShipGenerator` ein ungerendertes leeres Canvas statt `cpuFallback()` zurück (und `ExplosionGenerator`/`ShieldGenerator` vergessen `loseContext()` auf Error-Returns).
  - Schlägt beim Booten ein JSON-Fetch oder `document.fonts.load` fehl, fängt `init().catch()` nur via `console.error` ab → dauerhafter schwarzer Bildschirm ohne Hinweis oder Fallback-Font.

### E31. Sicherheit, Deployment & Web-Hygiene
- **Dateien:** `src/main.ts:80-95, 105-112, 139`, `index.html:6-37`, `public/impressum.html:6, 11, 15, 54`, `vite.config.ts:13-30`, `netlify.toml:8-16`
- **Befunde:**
  1. **Produktions-Devhook:** `src/main.ts:139` exponiert `window.__ftl = ctx` (`// TEMP-DEVHOOK`) mit vollständigem schreibbarem Zugriff auf `world`, `router`, `systems`, `input` und `renderer` auch in Produktions-Builds → hinter `import.meta.env.DEV` verschieben oder entfernen.
  2. **Sub-Path-Deployment & `vite.config.ts`:** Hartcodierte Root-Pfade (`'/data/...'`, `href="/impressum.html"`, `href="/"`) ignorieren `import.meta.env.BASE_URL`; `copyStaticDirs` in `vite.config.ts:18-19` hardcodiert `process.cwd()` und `'dist'` statt `configResolved` (`config.root` / `config.build.outDir`).
  3. **CSP-Härtung & kleine Hygiene:** `netlify.toml` erlaubt `style-src 'unsafe-inline'` (nur wegen des `<style>`-Blocks in `index.html`) und `img-src data:` (nur wegen des toten `cursor-sprite` in `main.ts:80-95`) — beides lässt sich entfernen, um eine strikte `'self'`-CSP zu erreichen. Ein `<meta http-equiv="Content-Security-Policy">`-Fallback für Nicht-Netlify-Hosts fehlt. Titel-Inkonsistenz: `index.html` heißt *„FTL Clone"*, `public/impressum.html` nennt das Spiel *„Void Vanguard"*. *(Positiv: `.env` & `.DS_Store` sind sauber in `.gitignore` und nicht getrackt; zero Tracking/Cookies/externe URLs.)*

---

## 5. KÖNNTEN verbessert werden (Niedrig / Architektur, Tests & Tooling)

### E32. Lücken in der Test-Abdeckung
- **Komplett ungetestete Kernmodule:** `Input.ts` (inkl. `consumeMouse`), `LayoutEngine.ts`, `Renderer.ts`, `AssetLoader.ts`, `NarrativeSystem.ts`, `SectorGenerator.ts`, `StoreGenerator.ts`, `RunSetup.ts`, `EncounterSetup.ts`, `RewardGenerator.ts`, `CrewXP.ts`, `EventDeck.ts`, `ExplosionSystem.ts`, `ParticleSystem.ts`, `TutorialSystem.ts`, `TutorialTriggerSystem.ts`, sowie alle 16 Render-Systeme und 10 UI-Screens.
- **Zu flache Tests bei kritischen Systemen:**
  - `CombatSystem.test.ts` (2 Tests): testet nur Mehrfach-Laser — keine Tests für Beams, Raketenmunition, Cloak-Abbruch oder Auto-Depower.
  - `DroneControlSystem.test.ts` (1 Test): testet nur `recallPlayerDrones` — keine Tests für Deploy, Power-Budget, Kampf- oder Reparaturdrohne.
  - `EnemyScaler.test.ts` (2 Tests) & `EnemyAITargeting.test.ts` (2 Tests): testen weder Skalierungsmathematik/Munition noch Prioritätsgewichte/Crew-KI.
- **Fehlende Daten-Schema-Tests:** Analog zu `ShipTemplates.test.ts` fehlen Validierungstests für `events.json`, `sectors.json`, `drones.json`, `augments.json` und `stories/*.json`, die genau Bugs wie **E5**, **E8** und **E20** sofort im CI abgefangen hätten.

### E33. Architektur-Feinschliff, toter Code & veraltete Docs
- **Toter Code & Duplikate:**
  - `generatePlaceholderAssets()` (`src/main.ts:80-95`), `Renderer.drawSprite()` (`Renderer.ts:68-94`), `AssetLoader.getImage()` (`AssetLoader.ts:45-47`) und `data/stories.json` (enthält nur 1 veraltete Story) werden nirgends genutzt.
  - Die 10 Story-IDs sind 3× getrennt hartcodiert (`main.ts`, `NarrativeSystem.ts`, `RunSetup.ts`).
  - `giant_alien_spiders[1]` nutzt `requirementId: "drone:boarding_drone"`, das laut `EventChoices.ts:72` immer `false` liefert.
  - Veraltete Kommentare in `src/game/scenes/GameSystems.ts:79, 86`.
- **Kleinere Architektur-Sauberkeit:**
  - Layer-Inversion: generisches `src/utils/Pathfinder.ts:1` importiert `GridCoord` aus `src/game/data/GridCoord`.
  - `SceneRouter` ruft `enter()` auf der Start-Scene (`initial`) nie auf (`SceneRouter.ts:13-29`, entgegen Vertrag in `Scene.ts:6`).
  - `VictoryScene` implementiert `isPaused()` nicht (trotz Docstring „frozen combat scene").
  - `World` schützt `EventKey`/`ResourceKey` nicht gegen versehentliche Namenskollisionen; `AssetLoader.getJSON<T>` castet ungeprüft und hat kein `clear()` für Test-Isolation.
- **Veraltete Spezifikations-Dokumente:** Alle sechs `docs/MISSING_*.md`-Dateien (Stand März 2026) beschreiben inzwischen umgesetzte Systeme als fehlend (z. B. Schilde, Evasion, Ion, Rassen-Stats, prozedurale Sternenkarte) und führen neue Agenten in die Irre → archivieren oder aktualisieren.

### E34. Fehlende CI- & Code-Quality-Pipeline
- Keine `.github/workflows/`-CI, kein ESLint/Prettier, keine `typecheck`-, `lint`- oder `test:coverage`-Skripte in `package.json`.

---

## 6. Empfohlene Reihenfolge zur Abarbeitung

1. **Arbeitsbaum stabilisieren:** Begonnenes `P3-1` in den 10 offenen UI-/Render-Dateien fertigstellen (oder separat abschließen), sodass `npx tsc --noEmit` wieder grün ist.
2. **Phase 1.5 — Kritische Spielbarkeits- & Stabilitäts-Fixes (vor Phase 3):**
   - **E6** (WebGL2-Context-Leak + Resize-Storm)
   - **E1 + E2** (Subsystem-Strom & Gegner-Re-Powering)
   - **E4 + E11** (Leere Räume auf Spielerschiffen + Store-System-Installation)
   - **E5 + E8 + E9 + E20** (Event-Schema, Random-Event-Pool, Story-Isolation, Daten-Referenzen + Schema-Test)
   - **E3 + E16 + E17 + E18** (Sektor-8-Ende/Boss, Game-Over-Checks, FTL-Escape-Cleanup, Encounter-Reset)
   - **E7** (Boarding: Sichtbarkeit, Roster, Nahkampf/Sabotage, Rück-Teleport)
3. **Phase 2.5 — Kampf-Feinschliff, Input & Layout-Sicherheit (parallel/vor Phase 3):**
   - **E10 + E12 + E13 + E14 + E15** (Gegner-Munition, Impact-Evasion, Power-Exploits, Beams, Pause/Tutorial-Sperre)
   - **E19 + E21 + E22** (Input-Robustheit, normalisierte Star-Map, Reaktor-/WeaponBar-/Narrow-Viewport-Fixes)
4. **Phase 3 (aus `REVIEW_TASKS.md`) + E23–E34** für visuelles Polishing, Performance, Web-Härtung und Test-/CI-Ausbau.
