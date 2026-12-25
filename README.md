# THE DIVINE LEGACY: QUEST FOR THE ANCIENT WEAPON

Cross-platform 3D mythological adventure, puzzle-solving, trap survival, and cooperative multiplayer game.

> **TEN HOURS. TEN LEVELS. ONE ANCIENT WEAPON. HUMAN INTELLIGENCE IS THE PLAYER'S ONLY SUPERPOWER.**

## Architecture & Strict Source/Generated Separation

- `Source/` — All manually maintained source code, 3D client, frontend UI, avatar module, authoritative backend, multiplayer WebSocket server, SQLite database layer, 17-language localization, security, analytics, game design docs, and automated tests.
- `Generated/` — Automatically produced build outputs (`FrontendBuild/`, `BackendBuild/`), SQLite runtime database (`DatabaseGenerated/`), logs, and test reports. Never mixed with `Source/`.
- `Build/` — Platform-specific release outputs (`Windows/`, `Android/`, `iOS/`).
- `Deployment/` & `Infrastructure/` — Non-Docker deployment and process configurations.

## Quick Start

```bash
npm install
npm run dev
```

- **3D Game Client & UI**: `http://localhost:5173`
- **Authoritative Backend & WebSocket Multiplayer**: `http://localhost:4000`
- **Run Automated Tests**: `npm test`
- **Validate Structure**: `npm run validate:structure`
- **Production Build**: `npm run build`

## Core Systems Implemented

1. **Opening Cinematic** — 3D animated full-screen opening narrative with multilingual subtitles and Web Audio atmospheric score.
2. **Human-Only 3D Character Controller** — Walk, run, sprint (with stamina), crouch, jump, climb/vault, swim, interact; zero superpowers.
3. **3D Human Avatar Creator (`Source/Frontend/Avatar/`)** — Original Male Hero & Female Heroine with 10 presets, face/skin/eye/hair/body/outfit/footwear/accessory customization, live interactive 3D Three.js preview (rotate, zoom, front/side/back views, animation previews), save/reload, and multiplayer sync.
4. **Complete 10-Level Playable 3D Campaign** — All 10 unique 3D chambers (`Level 01: The Forgotten Entrance` through `Level 10: The Ancient Weapon Sanctuary`), interactive traps, logical puzzles (no auto-revealed solutions), 5-tier hidden clue discovery (Easy → Legendary), timers, checkpoints, and Journal.
5. **Solo & Team Multiplayer** — Independent Solo progression with global player discovery + Team Mode with secure `DIVINE-XXXXX` join codes, synchronized Team Lobby, real-time WebSocket position/animation/puzzle/trap/timer sync, and server-authoritative validation.
6. **Communication & 17-Language Localization** — Real-time Team/Global/Direct text chat, WebRTC voice channels with Push-to-Talk & Mute, 17 world languages (including RTL Arabic) with mythological term preservation.
7. **AI Assistant & Voice Narration** — Male & Female selectable narrator voices, tiered fairness-enforced hint policy (never reveals answers), and pluggable Gemini API adapter with deterministic local fallback.
8. **Security & Persistence** — SQLite (`node:sqlite`), scrypt password hashing, HMAC-signed sessions, Google OAuth 2.0 adapter, rate limiting, and server-authoritative anti-cheat.
