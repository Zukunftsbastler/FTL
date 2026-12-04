# Sicherheitsprüfung & Bestandsaufnahme Meta-Gameplay / Roadmap

Stand: 2026-12-03

---

## 1. Sicherheitsprüfung (Angriffsfläche im Browser)

**Kurzfazit:** Die Annahme stimmt — die Angriffsfläche ist **sehr gering** und die Absicherung bereits auf sehr gutem Niveau.

### Verifizierte Stärken
- **Rein statische Client-Anwendung:** Kein Backend, keine Datenbank, keine Benutzerkonten, keine Formulare, keine Cookies, kein Tracking und derzeit kein `localStorage` / `IndexedDB`.
- **Keine gefährlichen DOM-/Code-Execution-Sinks:** Eine Prüfung von `src/`, `index.html` und `vite.config.ts` zeigt kein `innerHTML`, `outerHTML`, `document.write`, `eval`, `new Function`, `postMessage` und keine Auswertung von URL-Parametern (`window.location`).
- **Minimale Supply-Chain-Fläche (`package.json`):** Einzige Runtime-Abhängigkeit ist `@fontsource/barlow` (lokal mitgebündelte Schriftdateien). Keine Drittanbieter-CDNs oder externen Skripte.
- **Strenge Security-Header (`netlify.toml`):**
  - `Content-Security-Policy`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; media-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
  - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`
  - `Permissions-Policy` sperrt Kamera, Mikrofon, Geolocation, Payment und USB.
- **Sichere SVG-Rasterisierung (`src/engine/svg/Svg.ts`, `SvgRaster.ts`):** SVGs werden über `data:image/svg+xml` in ein `<img>`-Element geladen (Browser unterbinden dabei Skriptausführung und externe Nachladungen). Attributwerte werden in `escapeAttr` escaped (`&`, `"`, `<`).
- **Sauberes Build-Artefakt (`dist/`):** Enthält ausschließlich `index.html`, `impressum.html`, `impressum.css`, `assets/` und `data/`. Weder `tools/` noch `.env` landen im Build (`.env` steht in `.gitignore`, ist nicht in Git getrackt, und `import.meta.env` wird im Code nicht verwendet).

### Kleine Resthinweise (kein akutes Risiko)
1. **Inline-Style in `index.html`:** Nur wegen des kurzen `<style>`-Blocks in `index.html` steht `style-src 'self' 'unsafe-inline'` in `netlify.toml`. Durch Auslagerung in eine eigene CSS-Datei ließe sich auch `style-src` auf `'self'` verschärfen.
2. **Client-seitige Manipulation:** Spielstände oder Highscores im Browser sind lokal vom Nutzer manipulierbar — unkritisch, solange es kein Online-Leaderboard gibt.
3. **DSGVO / `public/impressum.html` bei künftiger Persistenz:** Abschnitt 4 der Datenschutzerklärung sagt aktuell ausdrücklich, dass **nichts** im lokalen Speicher abgelegt wird. Sobald `localStorage` für Metaprogression oder Savegames eingeführt wird, muss dieser Absatz aktualisiert werden (technisch notwendige lokale Speicherung nach § 25 Abs. 2 Nr. 2 TDDDG, weiterhin ohne Server-Übertragung/Tracking).
4. **Späteres Modding (Dritt-JSONs):** Sollten irgendwann fremde Mod-Dateien eingelesen werden, müssen Daten-Strings und Farben vor Verwendung weiter strikt validiert werden.

---

## 2. Bestandsaufnahme: Meta-Gameplay & Metaprogression

**Kurzfazit:** Das eigentliche **Meta-Gameplay über mehrere Runs hinweg ist bislang noch nicht umgesetzt.**

| Bereich (Original-FTL) | Aktueller Stand im Repo | Status |
|---|---|---|
| **Persistentes Spielerprofil (`localStorage`)** | Nicht vorhanden; `RunState` & `Settings` leben nur im Arbeitsspeicher | Fehlt |
| **Save & Continue (Permadeath-Zwischenspeicher)** | Nicht vorhanden; Seiten-Reload verliert den aktuellen Run | Fehlt |
| **Schiffsflotte & Layout-Varianten (A / B / C)** | Nur 2 spielbare Schiffe (`kestrel_a`, `slug_cruiser`) in `data/ships.json`, beide sofort frei | Minimal |
| **Schiff-Freischaltungen (Siege & Sektor-Quests)** | Keine Unlock-Logik oder -Bedingungen | Fehlt |
| **Achievements (Schiff- & globale Erfolge)** | Nicht vorhanden | Fehlt |
| **Score-Berechnung, Run-Auswertung & Highscores** | `GameOverScreen.ts` zeigt nur Sieg/Niederlage + Restart-Button, keine Punkte/Statistiken | Fehlt |

---

## 3. Größte verbleibende Ausbaustufen (Roadmap-Überblick & Status)

0. **[x] Lokales Zero-Token Autoplay- & Balancing-Tool (umgesetzt):**
   - Headless-Bot (`src/game/sim/AutoplayBot.ts`, `src/game/sim/RunSimulator.ts`), CLI-Runner (`tools/autoplay.ts`, `tools/run-autoplay.mjs`, `npm run autoplay`) mit deterministischen Seeds (`--seed`), Matrix-Benchmark (`--matrix`) und eigenständigem Offline-HTML-Report (`docs/BALANCING_REPORT.html`).
1. **[x] Meta-Progression & Persistenz (umgesetzt):**
   - Lokales Spielerprofil (`src/game/meta/MetaProfile.ts`, `src/game/resources/Profile.ts`) mit automatischem **Save & Continue** pro Sprung (`src/game/meta/RunPersistence.ts`) und Permadeath-Löschung bei Sieg/Niederlage.
   - Ausbau der Spielerschiff-Flotte auf **7 spielbare Schiffe** (`kestrel_a`, `kestrel_b`, `engi_a`, `mantis_a`, `stealth_a`, `slug_a`, `zoltan_a`) in `data/ships.json` inkl. `startingAugments` und klarer Freischaltlogik (`src/game/meta/ShipUnlocks.ts`).
   - **12 Achievements** (`src/game/meta/Achievements.ts`), Run-Metriken, FTL-Score-Formel, Top-10-Highscores (`src/game/meta/RunSummary.ts`) sowie erweiterte Hangar- (`Stats & Achievements`, `Continue Run`, Schloss-Anzeige) und GameOver-Screens.
   - **Impressum aktualisiert:** `public/impressum.html` (Abschnitt 4) dokumentiert nun transparent die rein lokale, serverfreie Speicherung im `localStorage` (§ 25 Abs. 2 Nr. 2 TDDDG).
2. **[x] Audio-System (SFX & Musik — umgesetzt):**
   - Prozedurale Zero-Dependency WebAudio-Engine (`src/engine/audio/AudioEngine.ts`) mit 16 synthetisierten SFX (`laser`, `missile`, `ion`, `beam`, `flak`, `shield_hit`, `hull_hit`, `explosion`, `cloak`, `jump`, `ui_click`, `ui_buy`, `ui_error`, `alarm`, `victory`, `defeat`) und adaptivem Space-Synth-Sequencer (`EXPLORE` / `COMBAT` / `BOSS`).
   - ECS-Bridge (`src/game/systems/AudioSystem.ts`) für Kampf-Events & Hüllen-/O2-Alarme, persistierte Audio-Settings in `MetaProfile`, Sound-Toggle im Hangar sowie globaler Mute-Hotkey (`M`).
3. **[x] 3-Phasen-Endkampf gegen das Rebel Flagship + Zoltan Super-Shield (umgesetzt):**
   - `src/game/logic/FinalBattle.ts` konfiguriert alle 3 eskalierenden Boss-Phasen (Phase 1: klassischer Kreuzer → Phase 2: Drone Surge mit 4er-Salven → Phase 3: 8-HP-Zoltan-Superschild & 6er-Power-Surge) inkl. automatischem Rückzug auf einen Nachbar-Beacon (`retreatFlagshipOnMap`) und Nachschub/Reparatur (+6 Hull) zwischen den Phasen.
   - Vollständige **Zoltan-Super-Shield**-Mechanik in `ShieldComponent.ts`, `ProjectileSystem.ts` (absorbiert auch Raketen & Ionen), `CombatSystem.ts` (absorbiert Beams), `ShieldRenderSystem.ts` (smaragdgrüne Außenbarriere + Pip-Leiste) und `EncounterSetup.ts` (`zoltan_shield`-Augment gibt Spielern 5 HP Superschild pro Kampf; `zoltan_a` startet damit).
   - Boss-Phasen- & Surge-Countdown-Banner im Combat-HUD (`TopBarRenderSystem.ts`).
4. **[x] Shop- & System-Vollständigkeit (umgesetzt):**
   - **Store BUY & SELL (50 % Scrap):** Kaufbare **Crew-Mitglieder** (mit Rassen-Portrait & `MAX_CREW = 8`) und **Drohnen-Schematics** (`MAX_DRONE_SCHEMATICS = 3`, verknüpft mit `DroneControlSystem` & `RunPersistence`, `engi_a` startet mit `combat_drone_1` + `sys_repair_drone`) sowie vollwertiger **SELL-Tab** für Fracht-/ausgerüstete Waffen, Drohnen-Schematics und Augments (`StoreInventory.ts`, `StoreGenerator.ts`, `StorePurchase.ts`, `StoreScreen.ts`, `StoreScene.ts`).
   - **Aktives `HackingSystem`:** Neues `HackingComponent.ts` & `HackingSystem.ts` (Hotkey `H`, kostet 1 Drone Part, stört feindliche Schilde / Waffen / Ausweichen für 4/7/10 s je Power-Level, HUD-Status-Tab in `TopBarRenderSystem.ts`; `slug_a` startet mit Hacking Lv 1).
5. **[x] Pausen-/Optionsmenü & QoL (umgesetzt):**
   - Globales **Options- & Pausen-Overlay** (`src/game/ui/OptionsOverlay.ts`, Taste `ESC`): friert Kampfzeit sauber ein, bietet 10-Stufen-SFX- & Musik-Lautstärkeregler, Audio-Mute (`M`), **Autofire-Toggle** (`V`, inkl. `CombatSystem`-Anbindung & HUD-Anzeige), Tutorial-Schalter, 2-spaltige **Hotkey-Übersicht** sowie **Save & Quit to Hangar**.
