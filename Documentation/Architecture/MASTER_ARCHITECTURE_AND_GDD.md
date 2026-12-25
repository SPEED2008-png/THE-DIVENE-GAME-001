# THE DIVINE LEGACY: QUEST FOR THE ANCIENT WEAPON
## Complete 10-Hour Campaign Design & Architecture Specification

### 1. Core Design Pillars
- **Human-Only Gameplay**: Ordinary human adventurers. No superpowers, magic, flying, teleportation, or superhuman strength. Intelligence, observation, memory, physical timing, and cooperation are the only tools.
- **No Direct Solution Disclosure**: Objectives explain *what* to discover, never *how* to solve it.
- **5-Tier Clue Discovery**: Easy (A) → Moderate (B) → Hard (C) → Expert (D) → Legendary (E).
- **Solo & Team Parity**: Every mandatory puzzle is solvable in Solo mode; Team mode introduces cooperative mechanisms, divided vantage points, and synchronized switches.
- **Server-Authoritative Integrity**: All puzzle solutions, trap outcomes, timers, team memberships, and rewards are validated by the authoritative backend.

### 2. Opening Cinematic Script (10-Beat Narrative)
1. **The Approaching Catastrophe**: Seismic fractures split the horizon; atmospheric anomalies darken the sky.
2. **Threat to Humanity**: Ancient observatories and modern telemetry converge on an impending global extinction event.
3. **Discovery of the Ancient Record**: Archaeologists uncover a weathered copper-and-stone chronicle referencing a forgotten sanctuary.
4. **The Legendary Protective Weapon**: The record speaks of an ancient protective instrument forged to shield the world from cosmic collapse.
5. **Lord Vishnu's Safeguarding**: According to the game's original fictional mythology, Lord Vishnu safeguarded this weapon inside a hidden subterranean sanctuary.
6. **Ten Years of Concealment**: For approximately ten years, the sanctuary's chambers were sealed and calibrated with intricate human-solvable trials.
7. **The Divine-Avatar Trials**: Each chamber reflects the symbolism, wisdom, and principles of a divine avatar—testing observation, humility, endurance, and logic.
8. **Understanding Every Trial**: Reaching the sanctuary is not enough; seekers must decipher inscriptions, water systems, shifting earth, dualities, and massive mechanisms.
9. **Overcoming Ancient Traps & Puzzles**: Rising floods, collapsing floors, crushing monoliths, and shadow labyrinths punish haste and reward careful reasoning.
10. **The Quest Begins**: Ordinary humans step into the Forgotten Entrance—armed only with intellect, courage, and teamwork—to uncover the weapon before time runs out.

### 3. Complete 10-Hour Campaign Schedule

| Hour | Level ID | Level Name | Theme & Avatar Inspiration | Core Traps | Core Puzzles | Difficulty |
|------|----------|------------|----------------------------|------------|--------------|------------|
| 1 | `L01` | The Forgotten Entrance | Ancient inscriptions & numerical mystery | Pressure plates, collapsing stone, timed gate | Inscription sequence, numerical pillar ratio, seal alignment | Easy |
| 2 | `L02` | The Flooded Sanctuary | Matsya-inspired water survival & flow | Rising water, floodgates, slippery ledges | Water-channel balancing, hidden sluice valve, submerged reflection route | Easy–Moderate |
| 3 | `L03` | The Sunken Earth Chamber | Varaha-inspired shrinking floor & swamp | Shrinking floor tiles, swamp pits, wall hazards | Floor stability observation, ceiling carving match, safe elevation route | Moderate |
| 4 | `L04` | The Divided Path | Narasimha-inspired duality & tile logic | Lethal tiles, shifting walls, timed reversals | Dual-symbol pairing, safe-tile parity deduction, dynamic pathing | Moderate |
| 5 | `L05` | The Moving Mountain | Kurma-inspired rotational mechanics | Crushing stone rings, rotating platforms | Directional arrow vectoring, stationary pivot discovery, gear locking | Moderate–Hard |
| 6 | `L06` | The Hall of Hidden Knowledge | Memory, tablets & archive deduction | Moving stone shelves, false compartments, timed lock | Cross-room tablet reconstruction, non-visual symbol grouping | Hard |
| 7 | `L07` | The Labyrinth of Shadows | Light, mirrors & spatial reasoning | Shifting corridors, light-triggered gates, pitfall traps | Rotating mirror alignment, shadow-projection code, corridor mapping | Hard |
| 8 | `L08` | The Broken Temple | Multi-stage interconnected machinery | Collapsing bridge, counterweight lifts, water-gear combo | Bridge counterweight repair, multi-chamber pressure linkage | Very Hard |
| 9 | `L09` | The Final Guardian's Trial | Combined survival & cross-level mastery | Multi-stage floor + crushing + flood sequence | Cross-level emblem synthesis, timed dual-mechanism survival | Expert |
| 10 | `L10` | The Ancient Weapon Sanctuary | Integrated mystery & weapon discovery | Sanctuary containment seals, false triggers, final countdown | Complete 10-trial chronicle alignment & final sanctuary vault | Legendary |

### 4. Source-to-Generated Traceability Matrix

| Generated Output | Source Input | Tool / Command | Version Controlled? |
|------------------|--------------|----------------|---------------------|
| `Generated/FrontendBuild/` | `Source/Frontend/`, `Source/GameClient/`, `Source/Shared/` | `npm run build:client` (Vite) | No |
| `Generated/BackendBuild/` | `Source/Backend/`, `Source/Multiplayer/`, `Source/Database/` | `npm run build:server` (`tsc`) | No |
| `Generated/DatabaseGenerated/divine_legacy.sqlite` | `Source/Database/Migrations/` | Runtime SQLite initializer | No |
| `Generated/TestReports/` | `Source/Tests/` | `npm test` (Vitest) | No |
