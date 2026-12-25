import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { initDatabase } from '../Database/Schema/DatabaseConnection.js';
import { createApp } from './createApp.js';
import { MultiplayerHub } from '../Multiplayer/Server/MultiplayerHub.js';

const PORT = Number(process.env.SERVER_PORT || 4000);
const db = initDatabase();

let hub: MultiplayerHub | null = null;
const app = createApp(db, () => hub);

// In production, serve built Vite frontend from Generated/FrontendBuild/
const frontendBuildDir = path.resolve(process.cwd(), 'Generated/FrontendBuild');
if (process.env.NODE_ENV === 'production' && fs.existsSync(frontendBuildDir)) {
  app.use(express.static(frontendBuildDir));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/ws')) {
      res.sendFile(path.join(frontendBuildDir, 'index.html'));
      return;
    }
    next();
  });
}

const server = http.createServer(app);
hub = new MultiplayerHub(server, db);

server.listen(PORT, () => {
  console.log(`[THE DIVINE LEGACY] Authoritative Server listening on http://localhost:${PORT} (WS: /ws)`);
});

process.on('SIGINT', () => {
  hub?.close();
  server.close(() => process.exit(0));
});
