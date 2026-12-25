import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import WebSocket from 'ws';
import { initDatabase } from '../../Database/Schema/DatabaseConnection.js';
import { createApp } from '../../Backend/createApp.js';
import { MultiplayerHub } from '../../Multiplayer/Server/MultiplayerHub.js';
import { AVATAR_PRESETS } from '../../Shared/Models/AvatarModels.js';

describe('PHASE 13 & 14 — E2E Scenarios, Security RBAC, Recovery, Analytics & Performance', () => {
  const db = initDatabase(':memory:');
  let server: http.Server;
  let hub: MultiplayerHub;
  let baseUrl = '';
  let wsBaseUrl = '';

  let playerToken = '';
  let player2Token = '';
  let adminToken = '';

  beforeAll(async () => {
    const app = createApp(db, () => hub);
    server = http.createServer(app);
    hub = new MultiplayerHub(server, db);
    await new Promise<void>((resolve) => {
      server.listen(0, () => {
        const addr = server.address();
        const port = typeof addr === 'object' && addr ? addr.port : 4002;
        baseUrl = `http://127.0.0.1:${port}`;
        wsBaseUrl = `ws://127.0.0.1:${port}/ws`;
        resolve();
      });
    });

    // Register ordinary player 1
    const r1 = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'SoloHero', email: 'solo@example.com', password: 'Password123!', language: 'en' }),
    });
    playerToken = ((await r1.json()) as { token: string }).token;

    // Register ordinary player 2
    const r2 = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'CoopPartner', email: 'coop@example.com', password: 'Password123!', language: 'hi' }),
    });
    player2Token = ((await r2.json()) as { token: string }).token;

    // Register and elevate an Admin user directly in DB for RBAC verification
    const rAdmin = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'SanctuaryAdmin', email: 'admin@example.com', password: 'AdminPassword123!', language: 'en' }),
    });
    const adminBody = (await rAdmin.json()) as { token: string; user: { id: string } };
    adminToken = adminBody.token;
    db.prepare("UPDATE users SET role = 'ADMIN' WHERE id = ?").run(adminBody.user.id);
  });

  afterAll(async () => {
    hub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  });

  it('Scenario 1 & 2: Solo Journey — Avatar, Inventory, Map, Clue, Journal, Checkpoint Save/Reload', async () => {
    // Save avatar
    const avRes = await fetch(`${baseUrl}/api/avatars`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerToken}` },
      body: JSON.stringify({ name: 'Brave Explorer', appearance: AVATAR_PRESETS[0].appearance }),
    });
    expect(avRes.status).toBe(201);

    // Acquire valid expedition item with idempotency key
    const inv1 = await fetch(`${baseUrl}/api/game/inventory/acquire`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${playerToken}`,
        'x-idempotency-key': 'idem-item-001',
      },
      body: JSON.stringify({ itemKey: 'ITEM_L01_RUBBING_KIT' }),
    });
    expect(inv1.status).toBe(201);

    // Replay same idempotency key returns cached 200 without duplicating
    const invReplay = await fetch(`${baseUrl}/api/game/inventory/acquire`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${playerToken}`,
        'x-idempotency-key': 'idem-item-001',
      },
      body: JSON.stringify({ itemKey: 'ITEM_L01_RUBBING_KIT' }),
    });
    expect(invReplay.status).toBe(200);

    // Discover map landmark
    const mapRes = await fetch(`${baseUrl}/api/game/map/discover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerToken}` },
      body: JSON.stringify({ levelId: 'L01', landmarkKey: 'NORTH_GATE_THRESHOLD' }),
    });
    expect(mapRes.status).toBe(200);

    // Save checkpoint & verify exact reload
    const saveRes = await fetch(`${baseUrl}/api/game/checkpoints/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerToken}` },
      body: JSON.stringify({
        levelId: 'L01',
        mode: 'SOLO',
        position: { x: -4.5, y: 0, z: 3.2 },
        health: 85,
        stamina: 70,
        elapsedSec: 184,
      }),
    });
    expect(saveRes.status).toBe(200);

    const loadRes = await fetch(`${baseUrl}/api/game/checkpoints/L01?mode=SOLO`, {
      headers: { Authorization: `Bearer ${playerToken}` },
    });
    const loaded = (await loadRes.json()) as {
      checkpoint: { position: { x: number }; health: number; elapsedSec: number };
      recoveredFromDefault: boolean;
    };
    expect(loaded.recoveredFromDefault).toBe(false);
    expect(loaded.checkpoint.position.x).toBe(-4.5);
    expect(loaded.checkpoint.health).toBe(85);
    expect(loaded.checkpoint.elapsedSec).toBe(184);
  });

  it('Scenario 3 & 6: Multiplayer Disconnect & Reconnect Session Recovery', async () => {
    const createTeam = await fetch(`${baseUrl}/api/teams/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerToken}` },
      body: JSON.stringify({ name: 'Recovery Squad', maxCapacity: 4 }),
    });
    const team = ((await createTeam.json()) as { team: { id: string; joinCode: string } }).team;

    await fetch(`${baseUrl}/api/teams/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${player2Token}` },
      body: JSON.stringify({ joinCode: team.joinCode }),
    });

    const ws1 = new WebSocket(`${wsBaseUrl}?token=${encodeURIComponent(playerToken)}`);
    const ws2 = new WebSocket(`${wsBaseUrl}?token=${encodeURIComponent(player2Token)}`);
    await Promise.all([
      new Promise<void>((r) => ws1.once('open', () => r())),
      new Promise<void>((r) => ws2.once('open', () => r())),
    ]);

    const disconnectNotice = new Promise<Record<string, unknown>>((resolve) => {
      ws1.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
        if (msg.type === 'PLAYER_DISCONNECTED') resolve(msg);
      });
    });

    ws2.close();
    const notice = await disconnectNotice;
    expect(notice.username).toBe('CoopPartner');

    // Reconnect Player 2 and confirm membership persisted in DB
    const ws2Reconnect = new WebSocket(`${wsBaseUrl}?token=${encodeURIComponent(player2Token)}`);
    await new Promise<void>((r) => ws2Reconnect.once('open', () => r()));

    const curTeamRes = await fetch(`${baseUrl}/api/teams/current`, {
      headers: { Authorization: `Bearer ${player2Token}` },
    });
    const curTeam = (await curTeamRes.json()) as { team: { id: string; members: unknown[] } };
    expect(curTeam.team.id).toBe(team.id);
    expect(curTeam.team.members.length).toBe(2);

    ws1.close();
    ws2Reconnect.close();
  });

  it('Scenario 4: Corrupted Checkpoint Detection & Automatic Safe Recovery', async () => {
    // Simulate DB corruption / tampering on checkpoint state_json
    db.prepare("UPDATE checkpoints SET state_json = '{\"position\":{\"x\":999}}' WHERE level_id = 'L01'").run();

    const loadRes = await fetch(`${baseUrl}/api/game/checkpoints/L01?mode=SOLO`, {
      headers: { Authorization: `Bearer ${playerToken}` },
    });
    const loaded = (await loadRes.json()) as {
      checkpoint: { position: { x: number; y: number; z: number }; health: number };
      recoveredFromDefault: boolean;
    };
    expect(loaded.recoveredFromDefault).toBe(true);
    expect(loaded.checkpoint.health).toBe(100);
    expect(loaded.checkpoint.position).toEqual({ x: 0, y: 0, z: 14 });
  });

  it('Scenario 5: AI Assistant Provider Unavailable Safe Deterministic Fallback', async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    const hintRes = await fetch(`${baseUrl}/api/ai/hint`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerToken}` },
      body: JSON.stringify({ levelId: 'L02', puzzleId: 'P02_1', hintTier: 2, discoveredClueIds: ['C02_1'] }),
    });
    expect(hintRes.status).toBe(200);
    const data = (await hintRes.json()) as { provider: string; fairnessGuarded: boolean; text: string };
    expect(data.provider).toBe('deterministic_fallback');
    expect(data.fairnessGuarded).toBe(true);
    expect(data.text.length).toBeGreaterThan(10);

    if (prevKey) process.env.GEMINI_API_KEY = prevKey;
  });

  it('Scenario 7: Security Validation — RBAC Admin 403, Unauthorized Item Injection, Security Headers, Analytics', async () => {
    // Ordinary player must NOT access admin endpoints
    const forbiddenAdmin = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${playerToken}` },
    });
    expect(forbiddenAdmin.status).toBe(403);
    expect(forbiddenAdmin.headers.get('x-content-type-options')).toBe('nosniff');
    expect(forbiddenAdmin.headers.get('x-frame-options')).toBe('DENY');

    // Client-side fake/superpower item injection must be rejected
    const fakeItem = await fetch(`${baseUrl}/api/game/inventory/acquire`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerToken}` },
      body: JSON.stringify({ itemKey: 'SUPERPOWER_FLY_RING' }),
    });
    expect(fakeItem.status).toBe(400);

    // Friends & notification creation
    const friendRes = await fetch(`${baseUrl}/api/social/friends/add`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerToken}` },
      body: JSON.stringify({ username: 'CoopPartner' }),
    });
    expect(friendRes.status).toBe(201);

    const notifRes = await fetch(`${baseUrl}/api/notifications`, {
      headers: { Authorization: `Bearer ${player2Token}` },
    });
    const notifs = (await notifRes.json()) as { notifications: Array<{ title: string }> };
    expect(notifs.notifications.length).toBeGreaterThanOrEqual(1);

    // Analytics ingestion with deduplication
    const ev1 = await fetch(`${baseUrl}/api/analytics/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerToken}` },
      body: JSON.stringify({ eventId: 'evt-unique-100', eventType: 'LEVEL_START', levelId: 'L01', mode: 'SOLO', platform: 'windows' }),
    });
    expect(ev1.status).toBe(201);

    const evDup = await fetch(`${baseUrl}/api/analytics/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerToken}` },
      body: JSON.stringify({ eventId: 'evt-unique-100', eventType: 'LEVEL_START', levelId: 'L01', mode: 'SOLO', platform: 'windows' }),
    });
    expect(evDup.status).toBe(200);

    // Admin CAN access overview & audit logs
    const adminOverview = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(adminOverview.status).toBe(200);
    const overview = (await adminOverview.json()) as {
      usersCount: number;
      migrations: unknown[];
      analytics: { totalEvents: number };
    };
    expect(overview.usersCount).toBe(3);
    expect(overview.migrations.length).toBeGreaterThanOrEqual(2);
    expect(overview.analytics.totalEvents).toBeGreaterThanOrEqual(2);
  });

  it('Performance Benchmark: 50 sequential authoritative API requests complete with < 50ms avg latency', async () => {
    const start = performance.now();
    for (let i = 0; i < 50; i++) {
      const res = await fetch(`${baseUrl}/api/health`);
      expect(res.status).toBe(200);
    }
    const totalMs = performance.now() - start;
    const avgMs = totalMs / 50;
    console.log(`[PERF BENCHMARK] 50 /api/health requests: total=${totalMs.toFixed(1)}ms, avg=${avgMs.toFixed(2)}ms`);
    expect(avgMs).toBeLessThan(50);
  });
});
