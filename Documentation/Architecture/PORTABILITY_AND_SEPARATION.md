# Source-to-Generated & Cross-Engine Portability Guide

## 1. Strict Directory Boundaries
- **Source/** contains 100% of authored TypeScript, React, Three.js, SQL, JSON localization, and Markdown design files.
- **Generated/** contains compiled JS, Vite bundles, SQLite database files, logs, and test reports.
- **Build/** contains platform-packaged outputs for Windows (Electron/PWA), Android (Capacitor/WebView), and iOS (Capacitor/WKWebView).
- **Zero Docker**: All services run natively on Node.js 22+ with built-in `node:sqlite`.

## 2. Unity / Godot Portability Mapping
All gameplay rules, puzzle definitions, trap state machines, clue tiers, and API contracts live in `Source/Shared/` as pure JSON/TypeScript schemas so they can be consumed identically by:
- **Web / Three.js Client** (Primary playable build in `Source/GameClient/`)
- **Unity (C#)** via `System.Text.Json` + REST/WebSocket client pointing at `/api/*` and `/ws`
- **Godot (GDScript/C#)** via `HTTPRequest` + `WebSocketPeer` pointing at `/api/*` and `/ws`
