# Grafik- & Visualisierungskonzept — Ausstattung, Shop & Spielwelt (Phase 5)

Dieses Konzept baut unmittelbar auf der bereits implementierten **SVG-Art-Pipeline** (`P4-0` bis `P4-7`: `src/engine/svg/Svg.ts`, `SvgRaster.ts`, `src/game/art/*`, `ArtPalette.ts`, `Theme.ts`) auf.

**Leitidee:** Alles, was der Spieler kaufen, finden, verbessern oder kommandieren kann, bekommt **eine kanonische SVG-Darstellung** in `src/game/art/`. Genau dieselbe Grafik erscheint konsistent im **Shop**, im **Loot/Event**, in der **Schiffsübersicht**, im **Combat-HUD** und — als wichtigster Anker — **sichtbar montiert am und im eigenen (sowie gegnerischen) Schiff**.

---

## 1. Ist-Stand nach Phase 4 (worauf wir aufbauen)

Bereits als SVG-Grafiken über `SvgRaster` umgesetzt:
- **Schiffsrumpf & Decks** (`ShipArt.ts`, `ShipHull.ts`, `HullStyle.ts`) — aktuell jedoch mit **2 starren Platzhalter-Kanonen** neben dem `WEAPONS`-Raum, unabhängig von der echten Bewaffnung.
- **Schildblase** (`ShieldArt.ts`), **Feuer & Hüllenbruch** (`HazardArt.ts`).
- **8 Crew-Rassen × 2 Fraktionen × 3 Lauf-Frames** (`CrewArt.ts`), genutzt auf dem Schiff und als Portrait im Kampf-Roster.
- **12 System-Icons** (`SystemIconArt.ts`) — flache 24×24-Monochrom-Symbole in Räumen & Power-Panel.
- **5 Ressourcen-Piktogramme** (`HudArt.ts`: `FUEL`, `MISSILE`, `DRONE`, `SCRAP`, `HULL`) — bislang nur in der Top-Bar, nicht im Shop/Loot/Event.
- **5 Drohnen-Typen × 2 Fraktionen** (`DroneArt.ts`) — ohne Mark-I/II-Unterscheidung und ohne Shop-/HUD-Einbindung.
- **3 Projektil-Typen** (`ShotArt.ts`: Laser, Ion, Rakete) — ohne Flak, Asteroid oder Beam-Grafik.
- **Sternenkarten-Beacons & Rebellen-Flottenfront** (`BeaconArt.ts`).

**Wo heute noch reine Text-Listen oder Platzhalter dominieren:**
- **Shop (`StoreScreen`)**: 100 % Text-Pills für Ressourcen, Waffen und Systeme.
- **Schiffsübersicht (`ShipOverviewScreen`)**: 3 Text-Spalten ohne Schiffsabbildung, ohne Waffen-Grafiken, ohne Crew-Portraits.
- **Schiffs-Bewaffnung (`ShipArt`)**: Gekaufte und ausgerüstete Waffen erscheinen nicht am Schiff; Räume zeigen keine sichtbare Einrichtung/Hardware.
- **Hangar (`HangarScreen`)**: Schiffs-Miniatur zeigt keine konkreten Startwaffen/Raumeinrichtung; rechte Spalte zeigt Waffen und Crew nur als Text.
- **Combat Weapon Bar (`WeaponBarRenderSystem`)**: Slots zeigen nur Waffennamen + Ladebalken.
- **Events (`EventScreen`) & Victory (`VictoryScreen`)**: Reiner Text ohne Szenen-Vignetten, Item-Karten oder Crew-Portraits.

---

## 2. Leitprinzipien für visuelle Kohärenz

1. **Ein Bild, viele Orte („Single Visual Source“):** Jede Waffe, jedes System-Modul, jedes Augment, jede Drohne, jede Crew-Rasse und jede Ressource wird genau **einmal** als reine, DOM-freie SVG-Funktion in `src/game/art/` definiert und überall wiederverwendet:
   `Shop-Karte` ≙ `Loot-Karte` ≙ `Ship-Overview / Cargo` ≙ `Combat-HUD` ≙ `Montiert am/im Schiff`.
2. **Stiltreue mit `ArtPalette.ts` & `Theme.ts`:**
   - **Spielobjekte** (Waffen, Raum-Hardware, Außenmodule, Drohnen, Projektile, Event-Vignetten) nutzen `ArtPalette.ts` (klare dunkle Outlines `#141a20`–`#2b323b`, metallische Verlaufskörper, Fraktions-Akzente).
   - **UI-Karten, Rahmen, Badges & Texte** nutzen strikt `Theme.ts` (`COLOR`, `font()`, `SvgPlate`), damit `ThemeUsage.test.ts` dauerhaft grün bleibt.
3. **Cache-Disziplin (`SvgRaster`, max. 600 Einträge):**
   - Niemals kontinuierliche Float-Werte (z. B. `charge = 0.43`) in den SVG-Key aufnehmen.
   - Stattdessen **wenige diskrete SVG-Basis-Zustände** rastern (z. B. `off` / `lit` pro Waffe) und fließende Effekte (Lade-Glühen, Rückstoß-Versatz, Mündungsblitz, Pulsieren) leichtgewichtig per Canvas 2D darüberlegen.
4. **Lesbarkeit vor Dekoration:** Innenraum-Hardware sitzt an den Raumwänden/-rändern mit gedämpfter Sättigung, sodass Crew-Figuren, System-Icon, Feuer/Breach und Power-Pips in der Raummitte jederzeit klar lesbar bleiben.

---

## 3. Vollständige Inventarliste: Was durch Grafiken dargestellt werden sollte & wie es integriert wird

### Block A — Ausrüstung: Im Shop sichtbar UND direkt am/im Schiff montiert (Kernziel)

#### A1. Alle 15 Waffen als individuelle SVG-Waffenmodule (`src/game/art/WeaponArt.ts`)
Statt 2 generischer grauer Platzhalter-Stäbe in `ShipArt.ts:99-106` bekommt jede Waffe aus `data/weapons.json` eine eigene, sofort erkennbare Silhouette (Basisgröße z. B. `48×24 px`, nach `+x` ausgerichtet wie `ShotArt`, für Gegner gespiegelt):

| Familie | Waffen (`data/weapons.json`) | Charakteristische Silhouette & Details |
|---|---|---|
| **Laser (5)** | `burst_laser_1`, `burst_laser_2`, `burst_laser_3`, `heavy_laser_1`, `flak_1` | `BL1`: kompakter Zwillingslauf; `BL2`: 3-Rohr-Cluster mit Kühlrippen; `BL3`: breiter 5-Rohr-Batteriekopf; `Heavy`: gedrungener schwerer Einzellauf mit Mündungsbremse; `Flak`: weiter Trichter-/Mörserlauf mit Schrott-Magazin. |
| **Raketen (5)** | `leto_missile`, `artemis_missile`, `hermes_missile`, `pegasus_missile`, `breach_missile` | `Leto`: 1-Zellen-Rohr; `Artemis`: 2-Zellen-Kastenwerfer mit Warnstreifen; `Hermes`: schwerer Pod mit Zieloptik; `Pegasus`: Doppel-Salven-Zwilling; `Breach`: gepanzerter Bohrkopf-Werfer mit gelb-schwarzer Gefahrenmarkierung. |
| **Beams (3)** | `mini_beam`, `halberd_beam`, `glaive_beam` | `Mini`: kompakter Fokus-Emitter; `Halberd`: lange Fokusschiene mit 2 Kondensatorspulen; `Glaive`: massiver 3-Spulen-Strahler mit breitem Prisma. |
| **Ion (2)** | `ion_blast_1`, `ion_blast_2` | `Ion I`: offene Induktions-Spule mit cyan leuchtendem Kern; `Ion II`: größere Doppel-Ring-Tesla-Spule. |

- **Dynamische Zustände direkt am Schiff:**
  - *Ausgeschaltet (`!isPowered`):* abgedunkelt, leicht in die Halterung eingefahren.
  - *Laden (`isPowered`, `charge < maxCharge`):* Energie-Spule/LED an der Waffe glüht proportional zum Ladefortschritt auf.
  - *Feuerbereit (`charge >= maxCharge`):* helles Mündungsleuchten.
  - *Schuss (`WeaponFired`-Event):* kurzer mechanischer Rückstoß (`-4 px` entlang der Laufachse) + kurzer Mündungsblitz.
- **Integration (6 Stellen aus einer Quelle):**
  1. **Außen-Hardpoints am Schiff (`ShipHull.ts` + neues `WeaponMountRenderSystem`):** `ShipHull` liefert **4 echte Hardpoints** (2 oben, 2 unten, symmetrisch verteilt am Rumpf, passend zu `MAX_WEAPONS = 4`) statt 2 starrer Balken. `WeaponMountRenderSystem` rendert pro ausgerüsteter `[Weapon]`-Entity genau deren `WeaponArt` an Slot 0–3 — **sowohl beim Spieler als auch beim Gegner** (man sieht dem Gegner sofort an, ob er einen Glaive Beam oder eine Breach Missile trägt!). Außerdem feuert `CombatSystem` künftig exakt von der **Mündung des jeweiligen Hardpoints** statt aus der Mitte des `WEAPONS`-Raums.
  2. **Shop (`StoreScreen`):** Produktkarten mit Waffen-SVG, Typ-Badge (Laser/Rakete/Beam/Ion) und kompakten Stat-Piktogrammen (Energie, Schaden, Schusszahl, Cooldown).
  3. **Schiffsübersicht (`ShipOverviewScreen`):** Ausgerüstete Slots (1–4) & Cargo zeigen die Waffen-SVGs + eine **Live-Schiffsvorschau**, an der jede `EQUIP`/`UNEQUIP`-Aktion sofort sichtbar wird.
  4. **Hangar (`HangarScreen`):** Start-Waffen direkt an der Schiffs-Miniatur montiert + Thumbnails in der rechten Spalte.
  5. **Combat Weapon Bar (`WeaponBarRenderSystem`):** Mini-Waffen-Grafik links im jeweiligen Waffen-Slot (leuchtet synchron mit Power/Charge).
  6. **Loot (`VictoryScreen` & `EventScreen`):** Gefundene Waffen erscheinen als vollwertige Item-Karte.

---

#### A2. Schiffssysteme: Sichtbare Raum-Einrichtung + Außenmodule am Rumpf + Shop-Module
Heute unterscheiden sich Räume nur durch ein flaches 24×24-Icon; ein im Shop gekauftes System sieht im Laden wie reiner Text aus und verändert den Rumpf äußerlich gar nicht.

- **1) Raum-Interieur (`src/game/art/RoomInteriorArt.ts`):**
  Top-down-Geräte/Konsolen an den Raumwänden (gedämpfte Metall-/Decktöne, damit Crew & Pips lesbar bleiben), die beim Kauf eines Systems **sofort im ehemals leeren Raum entstehen** und optional ab Upgrade-Stufe 3/5 zusätzliche Spulen/Konsolen erhalten:
  - `PILOTING`: Steuerpult & geschwungene Bug-Holokonsole.
  - `SHIELDS`: Schild-Generator-Bänke mit blauen Energiespulen.
  - `WEAPONS`: Feuerleit-Konsole & seitliches Munitions-Rack.
  - `ENGINES`: Triebwerks-Konverter & Energie-Leitungen Richtung Heck.
  - `OXYGEN`: Druckluft-Tanks & Lüftungs-Scrubber-Gitter.
  - `MEDBAY`: Medizin-Pod / Heilfeld-Gitter am Boden (leuchtet bei Power Lv 1–3 zunehmend intensiv grün).
  - `CLOAKING`: Phasen-Feld-Emitter-Ring / Tarn-Projektor.
  - `TELEPORTER`: **4 markante Teleporter-Pads im Boden** (pulsieren cyan wenn bereit, grau im Cooldown, heller Strahl beim Beamen).
  - `DRONE_CONTROL`: Drohnen-Kontrollpult & kleine Wartungsschiene.
  - `SENSORS` / `DOORS` / `HACKING`: Radar-Konsole / Sicherheits-Schaltpult / Hacking-Terminal.
  - *Leerer Raum (noch kein System gekauft):* Schlichte Wartungs-Bodenplatten/Kisten-Kontur, der sofort „bebaubar“ wirkt.
- **2) Sichtbare Außen-Anbauten am Schiffsrumpf (`src/game/art/HullAddonArt.ts`):**
  Bestimmte installierte Systeme hinterlassen **außen am Rumpf** sichtbare Hardware (über `shipArtKey` im Schiff-SVG mitgecached oder als eigener Layer direkt nach `HullRenderSystem`):
  - `CLOAKING` → Phasen-Kühlrippen / Tarn-Emitter-Streifen an den Rumpfflanken.
  - `DRONE_CONTROL` → Drohnen-Startbucht / Hangarklappe am Heck.
  - `SHIELDS` → 2–4 kleine Schild-Emitter-Kuppeln am Rumpf (wachsend mit Shield-Level).
  - `SENSORS` → Sensor-Antennen-Array an der Bugspitze.
  - `ENGINES` (Level-Skalierung) → Sichtbar größerer/hellerer Triebwerks-Glow je nach Ausbaustufe/Power.
- **3) Shop- & Overview-Darstellung (`SystemModuleArt.ts`):**
  Im `StoreScreen` erscheint jedes kaufbare System als technische Modul-Kachel (Hardware-Illustration + `SystemIconArt`-Emblem + Kurzbeschreibung) statt als schlichter Text-Pill.

---

#### A3. Augments — 7 Hardware-Module + sichtbare Effekte am Schiff (`src/game/art/AugmentArt.ts`)
Alle 7 Einträge aus `data/augments.json` bekommen eigene Hardware-Chip-/Modul-SVGs (`36×36 px`) für Shop, Ship Overview (3 Augment-Slots) und kompakte HUD-Badges — und wo spielerisch sinnvoll, **direkt sichtbare Rumpf-/Schiffseffekte**:

| Augment | Modul-Grafik (Shop / Overview / HUD) | Sichtbare Integration am Schiff / im Spiel |
|---|---|---|
| `weapon_pre_igniter` | Glühende Hochleistungs-Kondensatorzelle | Kurzer goldener Zünd-Impuls auf allen Waffen-Hardpoints beim Kampfstart |
| `automated_reloader` | Mechanisches Lade-Zahnrad / Magazin-Modul | Kleines Lade-Symbol am Waffen-Rack |
| `scrap_recovery_arm` | Ausfahrbarer mechanischer Bergungs-Greifarm | **Außen am Rumpf (Heck/Flanke) sichtbar montierter Greifarm** |
| `long_ranged_scanners` | Parabol-Scanner-Dish mit Radar-Bögen | **Sensor-Dish am Bug + Scanner-Ringe & Hazard-Badges auf der Sternenkarte** |
| `zoltan_shield` | Gold-grüner Energiekern im Käfig | **Eigener gold-grüner Super-Schild-Ring außerhalb des blauen Standard-Schildes** |
| `engi_medbot_dispersal` | Schwarm kleiner weiß-grüner Nano-Heilbots | **Feine grüne Heil-Funken in allen Schiffsräumen bei aktiver Medbay** |
| `stealth_weapons` | Abgeschirmter Phasen-Laufaufsatz | Dezenter cyan Phasen-Ring an den Waffenmündungen im Cloak |

---

#### A4. Drohnen-Schematics & Drohnen-Rack (`src/game/art/DroneArt.ts`)
`DroneArt.ts` rendert bereits die 5 Drohnen-Grundtypen im Kampf, aber:
- **Mark-I- vs. Mark-II-Varianten ergänzen:** `combat_drone_2` (Doppellauf + goldener Akzentring) und `defense_drone_2` (vergrößerte Doppel-Antenne + Akzentring) optisch klar von Mark I abheben.
- **Kohärente Mehrfachnutzung:**
  - Im **Shop** (Drohnen-Schematics mit exakt dem `DroneArt`-SVG auf der Produktkarte).
  - In der **Ship Overview** (Drohnen-Slots neben Waffen/Cargo).
  - Im **Combat-HUD** als kleines **Drohnen-Rack** analog zu `WeaponBarRenderSystem` (mit Busleitung aus der `DRONE_CONTROL`-Spalte), sodass der Spieler aktive/bereite Drohnen samt Grafik und Stromkosten sieht, statt blind `D` zu drücken.

---

#### A5. Ressourcen & Verbrauchsgüter als echte Item-Grafiken (`src/game/art/ItemArt.ts`)
Die 18×18-Linien-Icons in `HudArt.ts` bleiben perfekt für schmale HUD-Tabs und inline Reward-Previews. Für **Shop-Karten** (`StoreScreen`) und **Loot-Karten** (`VictoryScreen`) kommen vollfarbige, plastische `32×32`-SVG-Objekte dazu:
- **Fuel +1 / +3:** Einzelner gelber Treibstoff-Kanister bzw. 3er-Kanister-Pack.
- **Missiles +3:** Raketen-Kassette mit 3 sichtbaren Sprengköpfen.
- **Drone Parts +2:** Geöffnete Drohnen-Ersatzteilkiste mit Zahnrad/Platine.
- **Hull Repair +2:** Gepanzerte Rumpfplatte mit Schweißbrenner/Schraubenschlüssel.
- **Scrap:** Metallschrott-/Platinenbündel im warmen Gold-Ton (`COLOR.scrap`).

---

### Block B — Lebendige Schiffs-, Kampf- & Crew-Grafiken

#### B1. Crew-Portraits überall + Tätigkeits-Animationen (`src/game/art/CrewArt.ts`)
- **Sofort-Integration bestehender Grafik:** Das bereits exzellente `CrewArt`-Portrait (heute nur im Kampf-Roster) direkt auch in **`ShipOverviewScreen`** (Crew-Spalte), **`HangarScreen`** (Start-Crew), **`VictoryScreen`** (neue Crew) und im **Shop** (falls anheuerbare Crew ergänzt wird) anzeigen.
- **Neue Tätigkeits-Overlays im Kampf (`CrewActionArt.ts`):**
  - *Reparieren:* Animierte Schweißfunken / Schraubenschlüssel-Pose.
  - *Feuerlöschen:* Heller CO₂-/Schaumstrahl Richtung Flamme.
  - *Nahkampf (Boarding):* Kurze Schuss-/Klauen-Schlagblitze zwischen kämpfenden Crew-Mitgliedern + klarer roter/grüner HP-Balken über Kämpfenden.
  - *Bemannte Station (Manning):* Kleines Konsolen-Aktiv-Leuchten + Skill-Rang-Sternchen (Bronze/Silber/Gold) am Portrait.
  - *Teleport-Effekt:* Vertikale cyan Beaming-Lichtstreifen beim Weg- und Rückbeamen.

#### B2. Fehlende Projektile, Beams, Asteroiden & Umwelt-Hazards (`ShotArt.ts`, `HazardArt.ts`, `CombatFxRenderSystem`)
- **Flak-Projektil (`flak_1`):** Rotierende Schrott-Trümmerwolke (3–4 kleine Metallsplitter) statt grünem Laser-Bolt.
- **Waffen-Differenzierung bei Schüssen:** Breiterer Heavy-Laser-Bolt; markante Raketen-Spitzen (`breach_missile` mit Bohrkopf).
- **Asteroiden (`ASTEROIDS`):** 2–3 rotierende SVG-Felsbrocken mit Kratern & Hitzeschweif (aktuell rendert `HazardSystem` Asteroiden noch als rote Laser!).
- **Beam-Strahl:** Mehrschichtiger Energiestrahl (breiter Glow + weißglühender Kern + Funken-Schnittspur über die getroffenen Räume, skaliert nach `mini_beam` / `halberd_beam` / `glaive_beam`) plus **Ziel-Schnittlinien-Vorschau** beim Zielen.
- **Fadenkreuz (`CombatFxRenderSystem`):** Sauberes SVG-Reticle (farbcodiert nach Waffentyp: grün Laser, rot Rakete, cyan Ion, gelb Beam) statt 4 einfacher Rechtecke.
- **Umwelt-Hazard-Kulisse & HUD-Warnsymbol:**
  - *Hintergrund im Kampf:* Glühende Sonne am Rand (mit sichtbarem Korona-Aufbau kurz vor einem `SOLAR_FLARE`!), langsam vorbeiziehende Hintergrund-Asteroiden, violett-blaue Nebelwolken mit periodischen Ion-Blitzen bei `ION_STORM`.
  - *Top-Bar Hazard-Badge:* Kompaktes SVG-Warnsymbol (Sonne / Asteroid / Blitz / Nebel) neben der Enemy-Platte mit Tooltip.

#### B3. Schiffs-Zustände, Schaden & Fraktions-Identität (`ShipArt.ts`, `HullStyle.ts`, `DoorRenderSystem`)
- **Fortschreitender Hüllenschaden (Overlay):** Ab `< 66 %` und `< 33 %` Hülle sichtbare Risse, verkohlte Einschlagspuren und feine Rauch-/Funken-Partikel über dem Rumpf (als leichter Overlay-Layer ohne Cache-Explosion).
- **Türen nach Stufe & Typ (`DoorRenderSystem`):**
  - Luftschleusen (`SPACE`) mit klarer gelb-schwarzer Gefahrenmarkierung und kurzem Luft-Sog-Effekt beim Öffnen.
  - Blast-Doors (Stufe 2/3) visuell verstärkt (doppelter Stahlriegel / Metallrahmen).
- **Fraktions-/Rassen-Farbpaletten (`ArtPalette.ts`):** Über `PLAYER`/`ENEMY` hinaus eigene Schiffs-Akzentpaletten für **Rebel** (orange-weiß), **Pirate** (dunkelgrau + Warnstreifen), **Mantis** (grün-kantig), **Slug** (oliv-violett) und **Auto-Drone** (anthrazit + rotes Sensor-Auge).
- **Cloaking-Visualisierung:** Statt nur blauer Rechtecke auf Räumen das gesamte Schiff mit Phasen-Transparenz (`globalAlpha ~ 0.45`) und cyan Kontur-Schimmer zeichnen.

---

### Block C — Menüs, Navigation, Events & Live-Schiffsvorschau

#### C1. Gemeinsame `ShipPreview`-Komponente (Hangar, Ship Overview **und** Shop-Hover!)
Eine zentrale Hilfsfunktion `drawConfiguredShip(renderer, config, bounds)` rendert jedes Schiff **exakt mit seiner echten Ausstattung** (Rumpf + Außenmodule + montierte Waffen an den 4 Hardpoints + eingerichtete Systemräume + Crew):
- **In `ShipOverviewScreen`:** Großer oberer/zentraler Bereich als **Live-Spiegel des eigenen Schiffs** — jedes `EQUIP`, `UNEQUIP`, System-Upgrade oder neu gekaufte Modul ändert das Schiff direkt vor den Augen des Spielers.
- **In `HangarScreen`:** Start-Waffen, Start-Räume und Start-Crew sofort auf der Schiffs-Vorschau sichtbar; kleine Schiffs-Thumbnails zusätzlich in der linken Auswahl-Liste.
- **Im `StoreScreen` (besonders starker UX-Hebel!):** Eine kompakte **Live-Schiffs-Miniatur** im Shop (z. B. oberhalb oder neben den Angebots-Spalten):
  - Hovert der Spieler über eine **Waffe** im Shop, blinkt der freie Waffen-Hardpoint am Schiff auf und zeigt eine **Geister-Vorschau der Waffe** direkt montiert am Rumpf!
  - Hovert der Spieler über ein **System** (z. B. *Teleporter* oder *Cloaking*), leuchtet genau der leere Ziel-Raum im Schiff auf und blendet eine Vorschau der Einrichtung/Außenmodule ein!
  - Nach dem Klick auf `BUY` (und ggf. automatischem Einbau bei Systemen) rastet das Teil mit kurzem Highlight sichtbar am Schiff ein.

#### C2. Event- & Story-Illustrationen (`src/game/art/EventArt.ts`)
Statt 162 Einzelbilder zu pflegen, genügen **10–12 modulare Szenen-Banner (`616×110 px`)** als Header im `EventScreen`:
- **Dynamischer Automatismus bei Schiffs-Begegnungen:** Hat ein Event ein `triggerCombatWithShipId` (auf Event oder Choice), wird automatisch die **echte `drawConfiguredShip`-Miniatur des Gegnerschiffs** vor einer Weltraum-Vignette eingeblendet!
- **Modulare Szenen-Vignetten** (zuordenbar per optionalem `event.illustration` mit automatischem Fallback nach `type`/`hazard`):
  1. Handelsstation / Dock (`openStore` / Händler)
  2. Treibendes Raumschiff-Wrack / Derelict
  3. Brennende Station / Notruf-Bake (`DISTRESS`)
  4. Solar-Flare-Sonne / Asteroidenfeld / Ionensturm-Nebel (`hazard`)
  5. Alien-Monolith / Rätsel-Anomalie (`QUEST` / Puzzle)
  6. Quarantäne-/Stasis-Pod & Story-Szenen (`STORY`)
  7. Ruhiger Sektor / Planeten-Horizont (`NEUTRAL` / `FRIENDLY`)
- **Inline-Grafiken in Choice-Buttons:**
  - Blue Options zeigen links im Button das auslösende **System-Icon** (`SystemIconArt`) oder **Crew-Portrait** (`CrewArt`).
  - Reward-Previews ersetzen Text-Listen (`+15 scrap, +2 fuel`) durch kleine `HudArt`-Piktogramme + Zahlen.

#### C3. Sternenkarte, Sektorkarte, Victory & Game Over
- **Sternenkarte (`StarMapScreen`):**
  - Eigenes `QUEST`-Beacon-Emblem in `BeaconArt.ts` (ergänzend zu `STORE`/`COMBAT`/`DISTRESS`/`EXIT`).
  - Kleine **Hazard-Mini-Icons** direkt an gescannten Beacons (besonders bei `Long-Ranged Scanners`).
  - Weiche SVG-Nebelwolken hinter Nebel-Beacons.
- **Sektorkarte (`SectorMapScreen`):** Thematische Sektor-Embleme auf den Knoten (Zivil-Schild, Feind-Klingen/Fadenkreuz, Nebel-Wirbel, Boss-Flaggschiff-Silhouette auf Sektor 8) statt leerer Farbpunkte.
- **Victory (`VictoryScreen`):** Visuelle Loot-Kacheln (Ressourcen-Piktogramme, konkretes `WeaponArt` bei Waffen-Fund, konkretes `CrewArt`-Portrait bei neuem Crew-Mitglied) statt 6 reiner Textzeilen.
- **Game Over (`GameOverScreen`):** Gebrochene, brennende Silhouette des eigenen Spielerschiffs als SVG-Vignette über der Auswertung.

---

## 4. Technische Architektur-Integration (minimalinvasiv in bestehende ECS-Struktur)

| Neuer / geänderter Baustein | Verantwortung | Betroffene Dateien |
|---|---|---|
| **`WeaponArt.ts`** | 15 SVG-Waffenmodule (`off` / `lit`), wiederverwendet in Schiff, Shop, Overview, HUD, Loot | `src/game/art/WeaponArt.ts`, `ArtSprites.ts` |
| **4 Hardpoints in `ShipHull.ts`** | Ersetzt die 2 starren Platzhalter-Kanonen aus `ShipArt.ts` durch 4 koordinierte Hardpoints (Slot 0–3, Position + Schussrichtung) | `src/game/art/ShipHull.ts`, `ShipArt.ts` |
| **`WeaponMountRenderSystem`** | Neuer Render-Layer (nach `HullRenderSystem`, vor `ShieldRenderSystem`): zeichnet ausgerüstete `[Weapon]`-Entities an Slot 0–3 inkl. Lade-Glow & Rückstoß; teilt Mündungsposition mit `CombatSystem` | `src/game/systems/render/WeaponMountRenderSystem.ts`, `RenderSystem.ts`, `CombatSystem.ts` |
| **`RoomInteriorArt.ts` + `HullAddonArt.ts`** | Raum-Hardware (12 Systeme + Leer-Raum) & Rumpf-Anbauten (`CLOAKING`, `DRONE_CONTROL`, `SHIELDS`, `SENSORS`, `scrap_recovery_arm`, `long_ranged_scanners`) | `src/game/art/RoomInteriorArt.ts`, `HullAddonArt.ts`, `RoomRenderSystem.ts`, `HullRenderSystem.ts` |
| **`ConfiguredShipRenderer`** | Gemeinsamer Vorschau-Helper (Rumpf + Addons + Waffen + Räume + Crew + optionale Shop-Hover-Vorschau) | `src/game/art/ConfiguredShip.ts`, `HangarScreen.ts`, `ShipOverviewScreen.ts`, `StoreScreen.ts` |
| **`ItemArt.ts` + `AugmentArt.ts`** | Shop-/Loot-Grafiken für Ressourcen-Packs, System-Module & alle 7 Augments | `src/game/art/ItemArt.ts`, `AugmentArt.ts`, `StoreScreen.ts`, `VictoryScreen.ts`, `ShipOverviewScreen.ts` |
| **`EventArt.ts` + Hazard/Shot-Erweiterung** | Modulare Event-Vignetten, Flak/Asteroid/Beam-Grafiken, Kampf-Hazard-Kulisse & Crew-Action-Overlays | `src/game/art/EventArt.ts`, `ShotArt.ts`, `HazardArt.ts`, `CombatFxRenderSystem.ts`, `BackgroundRenderSystem.ts`, `EventScreen.ts` |

---

## 5. Umsetzungs-Reihenfolge & Status (Phase 5 — inkrementell & mod-freundlich)

1. **[x] P5-1 — Waffen-Grafiken & echte Hardpoints (umgesetzt):**
   `WeaponArt.ts` (alle 15 Waffen + `WeaponType`-Fallback für Mods) + 4 echte Hardpoints in `ShipHull.ts` (`shipHardpoints`) + `WeaponMountRenderSystem` (Spieler & Gegner, Lade-Glow, Rückstoß, Mündungsblitz, Schussursprung direkt an der Mündung in `CombatSystem` via `WeaponFired`-Event) + Mini-Waffen in `WeaponBarRenderSystem`.
2. **[x] P5-2 — Visueller Shop & Live-Schiffsübersicht (umgesetzt):**
   `ItemArt.ts` + `AugmentArt.ts` + `ConfiguredShip.ts` + `PlayerShipPreview.ts`; Umbau von `StoreScreen` auf visuelle Produktkarten (Ressourcen-Packs, Waffen, System-Module) mit **Live-Schiffsbucht & interaktiver Hover-Montagevorschau**; Live-Schiffsbucht + Waffen-Karten + System-Icons + Crew-Portraits in `ShipOverviewScreen`; voll ausgestattete Schiffsvorschau + Thumbnails + Crew-Portraits in `HangarScreen`; illustrierte Loot-Karten in `VictoryScreen`.
3. **[x] P5-3 — Sichtbare Raum-Einrichtung & Rumpf-Anbauten (umgesetzt):**
   `RoomInteriorArt.ts` (alle 12 Systeme + Leer-Raum) in `RoomRenderSystem` + `HullAddonArt.ts` (`CLOAKING`, `DRONE_CONTROL`, `SHIELDS`, `SENSORS`, `scrap_recovery_arm`, `long_ranged_scanners`) in `ShipArt`/`HullRenderSystem` + fortschreitendes Hüllenschaden-Overlay (`< 67 %` / `< 34 %`) + Cloaking-Phasen-Transparenz + differenzierte Gegner-Fraktionspaletten (`hullPalette` in `ArtPalette.ts`).
4. **[x] P5-4 — Augments & Drohnen-Rack (umgesetzt):**
   Augment-Angebote im Store (`StoreInventory.ts`, `StoreGenerator.ts`, `StorePurchase.ts` mit `MAX_AUGMENTS = 3` & Duplikatschutz für nicht-stapelbare Augments, `StoreScreen.ts` mit Icon & Live-Hover-Vorschau am Rumpf in `ConfiguredShip.ts`), Augment-Leiste & aktives Hazard-Warning-Badge im Combat-HUD (`TopBarRenderSystem.ts`), Mark-I/II-Differenzierung in `DroneArt.ts` / `DroneRenderSystem.ts`, kompaktes Drohnen-Rack im Combat-HUD (`DroneRackRenderSystem.ts`, eingebunden in `RenderSystem.ts`).
5. **[x] P5-5 — Kampf-Effekte, Projektile, Hazards & Crew-Aktionen (umgesetzt):**
   Flak-Splitter & rotierende SVG-Asteroiden (`ShotArt.ts`, `CombatSystem.ts`, `HazardSystem.ts`, `ProjectileRenderSystem.ts`), mehrschichtige Beam-Strahlen mit Impact-Flare & konzentrisches Ziel-Fadenkreuz (`CombatFxRenderSystem.ts`), korrigierte Hintergrund-Reihenfolge (Sterne hinter Planet) + Umwelt-Hazard-Kulissen für Solar Flare, Ion Storm & Nebula (`BackgroundRenderSystem.ts`), Crew-Action-Effekte beim Löschen & Schweißen (`CrewRenderSystem.ts`) sowie verstärkte Stahl-Schotts ab Doors Level 2 (`DoorRenderSystem.ts`).
6. **[x] P5-6 — Event-Vignetten, Karten-Embleme & Game-Over-Polish (umgesetzt):**
   `EventArt.ts` (8 thematische Event-Banner + Sieg-/Wrack-Vignetten), erweiterter `EventScreen.ts` (atmosphärisches Banner, konfigurierte Gegner-Schiffsvorschau bei Kampf-Optionen, System-Icon-/Crew-Portrait-Badges auf Blue-Options), `GameOverScreen.ts`-Vignette, `QUEST`-Beacon-Grafik in `BeaconArt.ts` & `StarMapScreen.ts` sowie Fix des `long_ranged_scanners`-Tippfehlers auf der Sternenkarte.
