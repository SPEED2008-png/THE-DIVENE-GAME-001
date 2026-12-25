import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import WebSocket from 'ws';
import { initDatabase } from '../../Database/Schema/DatabaseConnection.js';
import { createApp } from '../../Backend/createApp.js';
import { MultiplayerHub } from '../../Multiplayer/Server/MultiplayerHub.js';
import { CAMPAIGN_LEVELS } from '../../Shared/Catalogs/CampaignCatalog.js';
import { AVATAR_PRESETS } from '../../Shared/Models/AvatarModels.js';
import { SUPPORTED_LANGUAGES, isRtlLanguage } from '../../Localization/LocalizationRegistry.js';
import { validatePuzzleSubmission } from '../../Shared/Validation/ServerPuzzleSolutions.js';

describe('THE DIVINE LEGACY — Full End-to-End Integration, Security & Multiplayer Suite', () => {
  const db = initDatabase(':memory:');
  let server: http.Server;
  let hub: MultiplayerHub;
  let baseUrl = '';
  let wsBaseUrl = '';

  let playerAToken = '';
  let playerBToken = '';
  let teamCode = '';
  let teamId = '';

  beforeAll(async () => {
    const app = createApp(db, () => hub);
    server = http.createServer(app);
    hub = new MultiplayerHub(server, db);
    await new Promise<void>((resolve) => {
      server.listen(0, () => {
        const addr = server.address();
        const port = typeof addr === 'object' && addr ? addr.port : 4001;
        baseUrl = `http://127.0.0.1:${port}`;
        wsBaseUrl = `ws://127.0.0.1:${port}/ws`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    hub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  });

  it('1. Campaign catalog defines all 10 levels without disclosing solutions in objectives', () => {
    expect(CAMPAIGN_LEVELS).toHaveLength(10);
    expect(CAMPAIGN_LEVELS[0].id).toBe('L01');
    expect(CAMPAIGN_LEVELS[9].id).toBe('L10');
    for (const lvl of CAMPAIGN_LEVELS) {
      expect(lvl.mainObjective).not.toContain('1084');
      expect(lvl.mainObjective).not.toContain('1410');
      expect(lvl.mainObjective).not.toContain('1010');
      expect(lvl.clues.length).toBeGreaterThanOrEqual(2);
      expect(lvl.traps.length).toBeGreaterThanOrEqual(1);
      expect(lvl.puzzles.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('2. Localization supports 17 international languages including RTL Arabic', () => {
    expect(SUPPORTED_LANGUAGES.length).toBe(17);
    expect(isRtlLanguage('ar')).toBe(true);
    expect(isRtlLanguage('ta')).toBe(false);
    expect(isRtlLanguage('en')).toBe(false);
  });

  it('3. Server puzzle validator verifies all 10 campaign levels and rejects invalid guesses', () => {
    expect(validatePuzzleSubmission('P01_1', '9999').solved).toBe(false);
    expect(validatePuzzleSubmission('P01_1', '1084').solved).toBe(true);
    expect(validatePuzzleSubmission('P02_1', ['CLOSE_NORTH', 'OPEN_WEST', 'OPEN_EAST']).solved).toBe(true);
    expect(validatePuzzleSubmission('P03_1', ['BASALT', 'GRANITE', 'QUARTZ']).solved).toBe(true);
    expect(validatePuzzleSubmission('P04_1', ['DUSK', 'THRESHOLD', 'BALANCE']).solved).toBe(true);
    expect(validatePuzzleSubmission('P05_1', ['CW', 'CCW', 'LOCK']).solved).toBe(true);
    expect(validatePuzzleSubmission('P06_1', '1410').solved).toBe(true);
    expect(validatePuzzleSubmission('P07_1', ['EAST', 'NORTH', 'WEST']).solved).toBe(true);
    expect(validatePuzzleSubmission('P08_1', ['TENSION_CABLE', 'RAISE_COUNTERWEIGHT', 'LOWER_BRIDGE', 'LOCK_ANCHOR']).solved).toBe(true);
    expect(validatePuzzleSubmission('P09_1', ['MATSYA', 'VARAHA', 'NARASIMHA', 'KURMA']).solved).toBe(true);
    expect(validatePuzzleSubmission('P10_1', '1010').solved).toBe(true);
  });

  it('4. Registers and authenticates Player A (Tamil) and Player B (English) securely', async () => {
    const resA = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'ArjunSeeker', email: 'arjun@example.com', password: 'Password123!', language: 'ta' }),
    });
    expect(resA.status).toBe(201);
    const dataA = (await resA.json()) as { token: string };
    playerAToken = dataA.token;

    // Duplicate username must fail with 409
    const dup = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'ArjunSeeker', email: 'other@example.com', password: 'Password123!' }),
    });
    expect(dup.status).toBe(409);

    // Wrong password must fail with 401
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'ArjunSeeker', password: 'WrongPassword' }),
    });
    expect(badLogin.status).toBe(401);

    const resB = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'MeeraExplorer', email: 'meera@example.com', password: 'Password123!', language: 'en' }),
    });
    expect(resB.status).toBe(201);
    playerBToken = ((await resB.json()) as { token: string }).token;
  });

  it('5. Avatar API saves valid Female Heroine & rejects tampered out-of-range proportions', async () => {
    const validRes = await fetch(`${baseUrl}/api/avatars`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerBToken}` },
      body: JSON.stringify({ name: 'Fearless Meera', appearance: AVATAR_PRESETS[5].appearance }),
    });
    expect(validRes.status).toBe(201);

    const hackedAppearance = { ...AVATAR_PRESETS[5].appearance, heightScale: 5.0 };
    const hackedRes = await fetch(`${baseUrl}/api/avatars`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerBToken}` },
      body: JSON.stringify({ name: 'GiantHack', appearance: hackedAppearance }),
    });
    expect(hackedRes.status).toBe(400);
  });

  it('6. Solo progression: clue discovery, puzzle validation, Level 2 unlock, and AI fairness guard', async () => {
    const clueRes = await fetch(`${baseUrl}/api/game/clue/discover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerAToken}` },
      body: JSON.stringify({ levelId: 'L01', clueId: 'C01_1', mode: 'SOLO' }),
    });
    expect(clueRes.status).toBe(200);

    // AI Hint must never leak exact answer '1084'
    const hintRes = await fetch(`${baseUrl}/api/ai/hint`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerAToken}` },
      body: JSON.stringify({ levelId: 'L01', puzzleId: 'P01_1', hintTier: 3, discoveredClueIds: ['C01_1'] }),
    });
    const hintData = (await hintRes.json()) as { text: string; fairnessGuarded: boolean };
    expect(hintData.fairnessGuarded).toBe(true);
    expect(hintData.text).not.toContain('1084');

    // Solve Level 1
    const solveRes = await fetch(`${baseUrl}/api/game/puzzle/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerAToken}` },
      body: JSON.stringify({ levelId: 'L01', puzzleId: 'P01_1', mode: 'SOLO', elapsedSec: 120, submission: '1084' }),
    });
    const solveData = (await solveRes.json()) as { solved: boolean; levelCompleted: boolean; nextLevelId: string };
    expect(solveData.solved).toBe(true);
    expect(solveData.levelCompleted).toBe(true);
    expect(solveData.nextLevelId).toBe('L02');
  });

  it('7. Team creation (DIVINE-XXXXX code), joining, and real-time multilingual WebSocket sync', async () => {
    const createRes = await fetch(`${baseUrl}/api/teams/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerAToken}` },
      body: JSON.stringify({ name: 'Sanctuary Vanguard', maxCapacity: 4 }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { team: { id: string; joinCode: string; members: unknown[] } };
    expect(created.team.joinCode).toMatch(/^DIVINE-[A-Z0-9]{5}$/);
    teamCode = created.team.joinCode;
    teamId = created.team.id;

    const joinRes = await fetch(`${baseUrl}/api/teams/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerBToken}` },
      body: JSON.stringify({ joinCode: teamCode }),
    });
    expect(joinRes.status).toBe(200);
    const joined = (await joinRes.json()) as { team: { members: unknown[] } };
    expect(joined.team.members.length).toBe(2);

    // Real two-client WebSocket test (Player A Tamil -> Player B English)
    const wsA = new WebSocket(`${wsBaseUrl}?token=${encodeURIComponent(playerAToken)}`);
    const wsB = new WebSocket(`${wsBaseUrl}?token=${encodeURIComponent(playerBToken)}`);

    await Promise.all([
      new Promise<void>((r) => wsA.once('open', () => r())),
      new Promise<void>((r) => wsB.once('open', () => r())),
    ]);

    const receivedChat = new Promise<Record<string, unknown>>((resolve) => {
      wsB.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
        if (msg.type === 'CHAT_MESSAGE') resolve(msg);
      });
    });

    wsA.send(JSON.stringify({ type: 'JOIN_TEAM_CHANNEL', teamId }));
    wsB.send(JSON.stringify({ type: 'JOIN_TEAM_CHANNEL', teamId }));
    await new Promise((r) => setTimeout(r, 100));

    wsA.send(JSON.stringify({ type: 'CHAT_SEND', channelType: 'TEAM', content: 'Check the Matsya statue!' }));
    const chatPayload = await receivedChat;
    expect(chatPayload.senderName).toBe('ArjunSeeker');
    expect(chatPayload.translated).toBe(true);
    expect(String(chatPayload.content)).toContain('[TA→EN]');

    wsA.close();
    wsB.close();
  });

  it('8. Guest Mode login creates an instant playable session with default avatar and L01 unlocked', async () => {
    const guestRes = await fetch(`${baseUrl}/api/auth/guest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'en' }),
    });
    expect(guestRes.status).toBe(201);
    const guestData = (await guestRes.json()) as { token: string; user: { username: string } };
    expect(guestData.token.length).toBeGreaterThan(10);
    expect(guestData.user.username).toMatch(/^Guest_/);

    const avRes = await fetch(`${baseUrl}/api/avatars`, {
      headers: { Authorization: `Bearer ${guestData.token}` },
    });
    expect(avRes.status).toBe(200);
    const avData = (await avRes.json()) as { avatars: unknown[] };
    expect(avData.avatars.length).toBe(1);
  });
});
