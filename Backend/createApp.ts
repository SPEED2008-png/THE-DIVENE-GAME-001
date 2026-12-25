import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
  AvatarAppearanceSchema,
  checkRateLimit,
  createId,
  generateSessionToken,
  generateTeamJoinCode,
  hashPassword,
  verifyPassword,
} from '../Security/Auth/CryptoSecurity.js';
import { AVATAR_PRESETS } from '../Shared/Models/AvatarModels.js';
import { CAMPAIGN_LEVELS, getLevelById } from '../Shared/Catalogs/CampaignCatalog.js';
import { validatePuzzleSubmission } from '../Shared/Validation/ServerPuzzleSolutions.js';
import { generateAiAssistantHint, verifyGoogleIdToken } from '../Plugins/Providers/ExternalProviders.js';
import type { MultiplayerHub } from '../Multiplayer/Server/MultiplayerHub.js';
import type { LanguageCode } from '../Shared/Enums/GameEnums.js';
import { registerPhase13Routes } from './Routes/Phase13Routes.js';

export interface AuthedRequest extends Request {
  user?: {
    id: string;
    username: string;
    email: string;
    language: LanguageCode;
    voiceGender: 'MALE' | 'FEMALE';
    role: string;
  };
}

export function createApp(db: DatabaseSync, getHub?: () => MultiplayerHub | null) {
  const app = express();
  app.use(cors());
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  const audit = (actorId: string | null, eventType: string, details: Record<string, unknown>) => {
    db.prepare(
      'INSERT INTO audit_logs (id, actor_id, event_type, details_json, created_at) VALUES (?, ?, ?, ?, ?)',
    ).run(createId('aud'), actorId, eventType, JSON.stringify(details), new Date().toISOString());
  };

  const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const row = db
      .prepare(
        `SELECT u.id, u.username, u.email, u.language, u.voice_gender, u.role
         FROM sessions s JOIN users u ON s.user_id = u.id
         WHERE s.token = ? AND s.revoked = 0 AND s.expires_at > ?`,
      )
      .get(token, new Date().toISOString()) as
      | {
          id: string;
          username: string;
          email: string;
          language: LanguageCode;
          voice_gender: 'MALE' | 'FEMALE';
          role: string;
        }
      | undefined;

    if (!row) {
      res.status(401).json({ error: 'Invalid or expired session' });
      return;
    }

    req.user = {
      id: row.id,
      username: row.username,
      email: row.email,
      language: row.language,
      voiceGender: row.voice_gender,
      role: row.role,
    };
    next();
  };

  const issueSession = (userId: string): string => {
    const token = generateSessionToken();
    const ttlHours = Number(process.env.SESSION_TTL_HOURS || 72);
    const expiresAt = new Date(Date.now() + ttlHours * 3600 * 1000).toISOString();
    db.prepare(
      'INSERT INTO sessions (token, user_id, expires_at, revoked, created_at) VALUES (?, ?, ?, 0, ?)',
    ).run(token, userId, expiresAt, new Date().toISOString());
    return token;
  };

  const ensureDefaultAvatarAndProgress = (userId: string, username: string) => {
    const hasAvatar = db.prepare('SELECT 1 FROM avatars WHERE player_id = ? LIMIT 1').get(userId);
    if (!hasAvatar) {
      const now = new Date().toISOString();
      db.prepare(
        'INSERT INTO avatars (id, player_id, name, is_active, appearance_json, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?, ?)',
      ).run(
        createId('avt'),
        userId,
        `${username}'s Explorer`,
        JSON.stringify(AVATAR_PRESETS[0].appearance),
        now,
        now,
      );
    }

    const hasL01 = db
      .prepare('SELECT 1 FROM level_progress WHERE player_id = ? AND mode = ? AND level_id = ?')
      .get(userId, 'SOLO', 'L01');
    if (!hasL01) {
      db.prepare(
        `INSERT INTO level_progress (id, player_id, mode, level_id, status, updated_at)
         VALUES (?, ?, 'SOLO', 'L01', 'UNLOCKED', ?)`,
      ).run(createId('prg'), userId, new Date().toISOString());
    }
  };

  // --- HEALTH & OBSERVABILITY ---
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'the-divine-legacy-backend',
      timestamp: new Date().toISOString(),
      onlinePlayers: getHub?.()?.getOnlinePlayers().length ?? 0,
      googleOAuthConfigured: Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID),
      googleClientId: process.env.GOOGLE_OAUTH_CLIENT_ID || null,
      geminiAiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // --- AUTHENTICATION ---
  const RegisterSchema = z.object({
    username: z.string().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/),
    email: z.string().email(),
    password: z.string().min(6).max(128),
    language: z.string().default('en'),
  });

  app.post('/api/auth/register', (req, res) => {
    if (!checkRateLimit(`reg:${req.ip}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many registration attempts. Please wait.' });
      return;
    }
    const parsed = RegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid registration details', details: parsed.error.flatten() });
      return;
    }

    const { username, email, password, language } = parsed.data;
    const existing = db
      .prepare('SELECT id FROM users WHERE username = ? OR email = ?')
      .get(username, email);
    if (existing) {
      res.status(409).json({ error: 'Username or email is already registered.' });
      return;
    }

    const userId = createId('usr');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO users (id, username, email, password_hash, auth_provider, language, created_at, last_login_at)
       VALUES (?, ?, ?, ?, 'LOCAL', ?, ?, ?)`,
    ).run(userId, username, email.toLowerCase(), hashPassword(password), language, now, now);

    ensureDefaultAvatarAndProgress(userId, username);
    const token = issueSession(userId);
    audit(userId, 'USER_REGISTERED', { username });

    res.status(201).json({
      token,
      user: { id: userId, username, email: email.toLowerCase(), language, voiceGender: 'FEMALE', playerLevel: 1 },
    });
  });

  const LoginSchema = z.object({
    identifier: z.string().min(1),
    password: z.string().min(1),
  });

  app.post('/api/auth/login', (req, res) => {
    if (!checkRateLimit(`login:${req.ip}`, 25, 60_000)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait.' });
      return;
    }
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Username/email and password are required.' });
      return;
    }

    const { identifier, password } = parsed.data;
    const user = db
      .prepare(
        `SELECT id, username, email, password_hash, language, voice_gender, player_level
         FROM users WHERE username = ? OR email = ?`,
      )
      .get(identifier, identifier.toLowerCase()) as
      | {
          id: string;
          username: string;
          email: string;
          password_hash: string | null;
          language: LanguageCode;
          voice_gender: 'MALE' | 'FEMALE';
          player_level: number;
        }
      | undefined;

    if (!user || !user.password_hash || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(new Date().toISOString(), user.id);
    ensureDefaultAvatarAndProgress(user.id, user.username);
    const token = issueSession(user.id);
    audit(user.id, 'USER_LOGIN', { method: 'LOCAL' });

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        language: user.language,
        voiceGender: user.voice_gender,
        playerLevel: user.player_level,
      },
    });
  });

  app.post('/api/auth/google', async (req, res) => {
    const idToken = String(req.body?.idToken || '');
    if (!idToken) {
      res.status(400).json({ error: 'Google idToken is required.' });
      return;
    }
    const payload = await verifyGoogleIdToken(idToken);
    if (!payload) {
      res.status(501).json({
        error: 'Google OAuth is not configured on this server. Set GOOGLE_OAUTH_CLIENT_ID in .env or use Email/Password login.',
      });
      return;
    }

    let user = db
      .prepare('SELECT id, username, email, language, voice_gender, player_level FROM users WHERE google_sub = ? OR email = ?')
      .get(payload.sub, payload.email.toLowerCase()) as
      | { id: string; username: string; email: string; language: LanguageCode; voice_gender: 'MALE' | 'FEMALE'; player_level: number }
      | undefined;

    if (!user) {
      const userId = createId('usr');
      const now = new Date().toISOString();
      const baseName = payload.name.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 18) || 'Explorer';
      const username = `${baseName}_${Math.floor(100 + Math.random() * 900)}`;
      db.prepare(
        `INSERT INTO users (id, username, email, auth_provider, google_sub, language, created_at, last_login_at)
         VALUES (?, ?, ?, 'GOOGLE', ?, 'en', ?, ?)`,
      ).run(userId, username, payload.email.toLowerCase(), payload.sub, now, now);
      ensureDefaultAvatarAndProgress(userId, username);
      user = { id: userId, username, email: payload.email.toLowerCase(), language: 'en', voice_gender: 'FEMALE', player_level: 1 };
    }

    const token = issueSession(user.id);
    audit(user.id, 'USER_LOGIN', { method: 'GOOGLE' });
    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        language: user.language,
        voiceGender: user.voice_gender,
        playerLevel: user.player_level,
      },
    });
  });

  app.post('/api/auth/guest', (req, res) => {
    if (!checkRateLimit(`guest:${req.ip}`, 30, 60_000)) {
      res.status(429).json({ error: 'Too many guest session requests. Please wait.' });
      return;
    }
    const language = (String(req.body?.language || 'en').slice(0, 8) || 'en') as LanguageCode;
    const suffix = Math.floor(1000 + Math.random() * 9000);
    const userId = createId('gst');
    const username = `Guest_${suffix}_${userId.slice(-4)}`;
    const email = `${username.toLowerCase()}@guest.divinelegacy.local`;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO users (id, username, email, auth_provider, language, created_at, last_login_at)
       VALUES (?, ?, ?, 'GUEST', ?, ?, ?)`,
    ).run(userId, username, email, language, now, now);

    ensureDefaultAvatarAndProgress(userId, username);
    const token = issueSession(userId);
    audit(userId, 'GUEST_LOGIN', { username });

    res.status(201).json({
      token,
      user: {
        id: userId,
        username,
        email,
        language,
        voiceGender: 'FEMALE',
        playerLevel: 1,
      },
    });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    const token = (req.headers.authorization || '').slice(7).trim();
    db.prepare('UPDATE sessions SET revoked = 1 WHERE token = ?').run(token);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const u = db
      .prepare('SELECT id, username, email, language, voice_gender, player_level, xp, created_at FROM users WHERE id = ?')
      .get(req.user!.id) as Record<string, unknown>;
    res.json({ user: u });
  });

  app.patch('/api/player/preferences', requireAuth, (req: AuthedRequest, res) => {
    const language = req.body?.language ? String(req.body.language) : req.user!.language;
    const voiceGender = req.body?.voiceGender === 'MALE' ? 'MALE' : 'FEMALE';
    db.prepare('UPDATE users SET language = ?, voice_gender = ? WHERE id = ?').run(
      language,
      voiceGender,
      req.user!.id,
    );
    res.json({ ok: true, language, voiceGender });
  });

  // --- AVATAR CREATION & CUSTOMIZATION ---
  app.get('/api/avatars', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare('SELECT id, player_id, name, is_active, appearance_json, created_at, updated_at FROM avatars WHERE player_id = ? ORDER BY updated_at DESC')
      .all(req.user!.id) as Array<{
      id: string;
      player_id: string;
      name: string;
      is_active: number;
      appearance_json: string;
      created_at: string;
      updated_at: string;
    }>;

    res.json({
      avatars: rows.map((r) => ({
        id: r.id,
        playerId: r.player_id,
        name: r.name,
        isActive: r.is_active === 1,
        appearance: JSON.parse(r.appearance_json),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  });

  app.post('/api/avatars', requireAuth, (req: AuthedRequest, res) => {
    const name = String(req.body?.name || '').trim().slice(0, 32);
    const parsed = AvatarAppearanceSchema.safeParse(req.body?.appearance);
    if (!name || !parsed.success) {
      res.status(400).json({ error: 'Invalid avatar name or appearance parameters', details: parsed.success ? undefined : parsed.error.flatten() });
      return;
    }

    const id = createId('avt');
    const now = new Date().toISOString();
    db.prepare('UPDATE avatars SET is_active = 0 WHERE player_id = ?').run(req.user!.id);
    db.prepare(
      'INSERT INTO avatars (id, player_id, name, is_active, appearance_json, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?, ?)',
    ).run(id, req.user!.id, name, JSON.stringify(parsed.data), now, now);

    res.status(201).json({
      avatar: { id, playerId: req.user!.id, name, isActive: true, appearance: parsed.data, createdAt: now, updatedAt: now },
    });
  });

  app.put('/api/avatars/:id/activate', requireAuth, (req: AuthedRequest, res) => {
    const avatarId = String(req.params.id);
    const existing = db
      .prepare('SELECT id FROM avatars WHERE id = ? AND player_id = ?')
      .get(avatarId, req.user!.id);
    if (!existing) {
      res.status(404).json({ error: 'Avatar not found' });
      return;
    }
    db.prepare('UPDATE avatars SET is_active = 0 WHERE player_id = ?').run(req.user!.id);
    db.prepare('UPDATE avatars SET is_active = 1, updated_at = ? WHERE id = ?').run(
      new Date().toISOString(),
      avatarId,
    );
    res.json({ ok: true });
  });

  // --- CAMPAIGN, LEVELS, CLUES, PUZZLES, TRAPS, JOURNAL ---
  app.get('/api/campaign/levels', requireAuth, (req: AuthedRequest, res) => {
    const mode = req.query.mode === 'TEAM' ? 'TEAM' : 'SOLO';
    const progressRows = db
      .prepare('SELECT * FROM level_progress WHERE player_id = ? AND mode = ?')
      .all(req.user!.id, mode) as Array<Record<string, unknown>>;

    const byLevel = new Map(progressRows.map((p) => [String(p.level_id), p]));
    const levels = CAMPAIGN_LEVELS.map((lvl, index) => {
      const p = byLevel.get(lvl.id);
      const status = p ? String(p.status) : index === 0 ? 'UNLOCKED' : 'LOCKED';
      return {
        ...lvl,
        status,
        cluesDiscovered: p ? JSON.parse(String(p.clues_discovered_json)) : [],
        puzzlesSolved: p ? JSON.parse(String(p.puzzles_solved_json)) : [],
        trapsSurvived: p ? Number(p.traps_survived) : 0,
        bestTimeSec: p?.best_time_sec ?? null,
      };
    });

    res.json({ mode, levels });
  });

  app.post('/api/game/clue/discover', requireAuth, (req: AuthedRequest, res) => {
    const levelId = String(req.body?.levelId || '');
    const clueId = String(req.body?.clueId || '');
    const mode = req.body?.mode === 'TEAM' ? 'TEAM' : 'SOLO';
    const level = getLevelById(levelId);
    const clue = level?.clues.find((c) => c.id === clueId);
    if (!level || !clue) {
      res.status(404).json({ error: 'Clue not found' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      `INSERT OR IGNORE INTO journal_entries (id, player_id, level_id, clue_id, title, body, discovered_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(createId('jrn'), req.user!.id, levelId, clueId, clue.title, clue.inscriptionText, now);

    const existing = db
      .prepare('SELECT id, clues_discovered_json FROM level_progress WHERE player_id = ? AND mode = ? AND level_id = ?')
      .get(req.user!.id, mode, levelId) as { id: string; clues_discovered_json: string } | undefined;

    if (existing) {
      const list = new Set<string>(JSON.parse(existing.clues_discovered_json));
      list.add(clueId);
      db.prepare('UPDATE level_progress SET clues_discovered_json = ?, updated_at = ? WHERE id = ?').run(
        JSON.stringify([...list]),
        now,
        existing.id,
      );
    } else {
      db.prepare(
        `INSERT INTO level_progress (id, player_id, mode, level_id, status, clues_discovered_json, updated_at)
         VALUES (?, ?, ?, ?, 'UNLOCKED', ?, ?)`,
      ).run(createId('prg'), req.user!.id, mode, levelId, JSON.stringify([clueId]), now);
    }

    res.json({ ok: true, clue });
  });

  app.post('/api/game/puzzle/submit', requireAuth, (req: AuthedRequest, res) => {
    const levelId = String(req.body?.levelId || '');
    const puzzleId = String(req.body?.puzzleId || '');
    const mode = req.body?.mode === 'TEAM' ? 'TEAM' : 'SOLO';
    const teamId = req.body?.teamId ? String(req.body.teamId) : null;
    const elapsedSec = Math.max(1, Number(req.body?.elapsedSec || 1));
    const submission = req.body?.submission;

    const level = getLevelById(levelId);
    const puzzle = level?.puzzles.find((p) => p.id === puzzleId);
    if (!level || !puzzle) {
      res.status(404).json({ error: 'Puzzle not found' });
      return;
    }

    const result = validatePuzzleSubmission(puzzleId, submission);
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO puzzle_attempts (id, player_id, level_id, puzzle_id, team_id, solved, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(createId('pat'), req.user!.id, levelId, puzzleId, teamId, result.solved ? 1 : 0, now);

    let levelCompleted = false;
    let nextLevelId: string | null = null;

    if (result.solved) {
      const existing = db
        .prepare('SELECT id, puzzles_solved_json, best_time_sec FROM level_progress WHERE player_id = ? AND mode = ? AND level_id = ?')
        .get(req.user!.id, mode, levelId) as
        | { id: string; puzzles_solved_json: string; best_time_sec: number | null }
        | undefined;

      const solvedSet = new Set<string>(existing ? JSON.parse(existing.puzzles_solved_json) : []);
      solvedSet.add(puzzleId);
      levelCompleted = level.puzzles.every((p) => solvedSet.has(p.id));
      const bestTime = existing?.best_time_sec ? Math.min(existing.best_time_sec, elapsedSec) : elapsedSec;

      if (existing) {
        db.prepare(
          `UPDATE level_progress SET puzzles_solved_json = ?, status = ?, elapsed_sec = ?, best_time_sec = ?, updated_at = ? WHERE id = ?`,
        ).run(JSON.stringify([...solvedSet]), levelCompleted ? 'COMPLETED' : 'UNLOCKED', elapsedSec, bestTime, now, existing.id);
      } else {
        db.prepare(
          `INSERT INTO level_progress (id, player_id, mode, team_id, level_id, status, puzzles_solved_json, elapsed_sec, best_time_sec, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          createId('prg'),
          req.user!.id,
          mode,
          teamId,
          levelId,
          levelCompleted ? 'COMPLETED' : 'UNLOCKED',
          JSON.stringify([...solvedSet]),
          elapsedSec,
          bestTime,
          now,
        );
      }

      if (levelCompleted) {
        const nextLevel = CAMPAIGN_LEVELS.find((l) => l.number === level.number + 1);
        if (nextLevel) {
          nextLevelId = nextLevel.id;
          db.prepare(
            `INSERT OR IGNORE INTO level_progress (id, player_id, mode, level_id, status, updated_at)
             VALUES (?, ?, ?, ?, 'UNLOCKED', ?)`,
          ).run(createId('prg'), req.user!.id, mode, nextLevel.id, now);
        }

        // Grant non-supernatural knowledge achievement
        db.prepare(
          `INSERT OR IGNORE INTO achievements (id, player_id, achievement_key, title, description, unlocked_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        ).run(
          createId('ach'),
          req.user!.id,
          `CLEAR_${level.id}`,
          `Conquered ${level.name}`,
          `Completed Level ${level.number} (${level.avatarInspiration}) using human intellect.`,
          now,
        );

        db.prepare('UPDATE users SET xp = xp + 250, player_level = 1 + ((xp + 250) / 500) WHERE id = ?').run(
          req.user!.id,
        );
      }

      if (teamId) {
        getHub?.()?.broadcastToTeam(teamId, {
          type: 'PUZZLE_SOLVED',
          levelId,
          puzzleId,
          solvedBy: req.user!.username,
          levelCompleted,
          nextLevelId,
        });
      }
    }

    res.json({
      solved: result.solved,
      feedback: result.feedback,
      levelCompleted,
      nextLevelId,
    });
  });

  app.post('/api/game/trap/event', requireAuth, (req: AuthedRequest, res) => {
    const levelId = String(req.body?.levelId || '');
    const trapId = String(req.body?.trapId || '');
    const outcome = req.body?.outcome === 'SURVIVED' ? 'SURVIVED' : 'FAILED';
    const mode = req.body?.mode === 'TEAM' ? 'TEAM' : 'SOLO';
    const now = new Date().toISOString();

    db.prepare(
      'INSERT INTO trap_events (id, player_id, level_id, trap_id, outcome, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(createId('trp'), req.user!.id, levelId, trapId, outcome, now);

    if (outcome === 'SURVIVED') {
      db.prepare(
        'UPDATE level_progress SET traps_survived = traps_survived + 1, updated_at = ? WHERE player_id = ? AND mode = ? AND level_id = ?',
      ).run(now, req.user!.id, mode, levelId);
    } else {
      db.prepare(
        'UPDATE level_progress SET trap_failures = trap_failures + 1, updated_at = ? WHERE player_id = ? AND mode = ? AND level_id = ?',
      ).run(now, req.user!.id, mode, levelId);
    }

    res.json({ ok: true });
  });

  app.get('/api/game/journal', requireAuth, (req: AuthedRequest, res) => {
    const entries = db
      .prepare('SELECT * FROM journal_entries WHERE player_id = ? ORDER BY discovered_at DESC')
      .all(req.user!.id);
    res.json({ entries });
  });

  app.get('/api/game/achievements', requireAuth, (req: AuthedRequest, res) => {
    const achievements = db
      .prepare('SELECT * FROM achievements WHERE player_id = ? ORDER BY unlocked_at DESC')
      .all(req.user!.id);
    res.json({ achievements });
  });

  // --- AI ASSISTANT GATEWAY ---
  app.post('/api/ai/hint', requireAuth, async (req: AuthedRequest, res) => {
    const levelId = String(req.body?.levelId || 'L01');
    const puzzleId = String(req.body?.puzzleId || '');
    const tierRaw = Number(req.body?.hintTier || 1);
    const hintTier = (tierRaw === 2 ? 2 : tierRaw === 3 ? 3 : 1) as 1 | 2 | 3;
    const discoveredClueIds = Array.isArray(req.body?.discoveredClueIds)
      ? req.body.discoveredClueIds.map(String)
      : [];
    const playerQuestion = req.body?.playerQuestion ? String(req.body.playerQuestion).slice(0, 300) : undefined;

    const hint = await generateAiAssistantHint({
      levelId,
      puzzleId,
      hintTier,
      discoveredClueIds,
      playerQuestion,
      language: req.user!.language,
    });
    res.json(hint);
  });

  // --- TEAM CREATION, JOINING & LOBBY ---
  app.post('/api/teams/create', requireAuth, (req: AuthedRequest, res) => {
    const name = String(req.body?.name || 'Divine Seekers').trim().slice(0, 32);
    const maxCapacity = Math.min(4, Math.max(2, Number(req.body?.maxCapacity || 4)));

    // Leave any existing team first
    db.prepare('DELETE FROM team_members WHERE player_id = ?').run(req.user!.id);

    const teamId = createId('tm');
    const joinCode = generateTeamJoinCode();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 12 * 3600 * 1000).toISOString();

    db.prepare(
      `INSERT INTO teams (id, name, join_code, leader_id, max_capacity, current_level_id, status, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, 'L01', 'LOBBY', ?, ?)`,
    ).run(teamId, name, joinCode, req.user!.id, maxCapacity, now.toISOString(), expiresAt);

    db.prepare(
      'INSERT INTO team_members (team_id, player_id, is_ready, joined_at) VALUES (?, ?, 1, ?)',
    ).run(teamId, req.user!.id, now.toISOString());

    audit(req.user!.id, 'TEAM_CREATED', { teamId, joinCode });
    res.status(201).json({ team: loadTeamWithMembers(db, teamId) });
  });

  app.post('/api/teams/join', requireAuth, (req: AuthedRequest, res) => {
    const joinCode = String(req.body?.joinCode || '').trim().toUpperCase();
    const team = db.prepare('SELECT * FROM teams WHERE join_code = ?').get(joinCode) as
      | { id: string; max_capacity: number; expires_at: string; status: string }
      | undefined;

    if (!team) {
      res.status(404).json({ error: 'Team code not found.' });
      return;
    }
    if (team.expires_at < new Date().toISOString()) {
      res.status(410).json({ error: 'Team joining code has expired.' });
      return;
    }

    const existingMember = db
      .prepare('SELECT 1 FROM team_members WHERE team_id = ? AND player_id = ?')
      .get(team.id, req.user!.id);
    if (existingMember) {
      res.json({ team: loadTeamWithMembers(db, team.id) });
      return;
    }

    const countRow = db
      .prepare('SELECT COUNT(*) as cnt FROM team_members WHERE team_id = ?')
      .get(team.id) as { cnt: number };
    if (countRow.cnt >= team.max_capacity) {
      res.status(409).json({ error: 'Team is already at maximum capacity.' });
      return;
    }

    db.prepare('DELETE FROM team_members WHERE player_id = ?').run(req.user!.id);
    db.prepare(
      'INSERT INTO team_members (team_id, player_id, is_ready, joined_at) VALUES (?, ?, 0, ?)',
    ).run(team.id, req.user!.id, new Date().toISOString());

    const fullTeam = loadTeamWithMembers(db, team.id);
    getHub?.()?.broadcastToTeam(team.id, { type: 'TEAM_UPDATED', team: fullTeam });
    res.json({ team: fullTeam });
  });

  app.get('/api/teams/current', requireAuth, (req: AuthedRequest, res) => {
    const m = db
      .prepare('SELECT team_id FROM team_members WHERE player_id = ? LIMIT 1')
      .get(req.user!.id) as { team_id: string } | undefined;
    if (!m) {
      res.json({ team: null });
      return;
    }
    res.json({ team: loadTeamWithMembers(db, m.team_id) });
  });

  app.post('/api/teams/ready', requireAuth, (req: AuthedRequest, res) => {
    const isReady = req.body?.isReady ? 1 : 0;
    const m = db
      .prepare('SELECT team_id FROM team_members WHERE player_id = ? LIMIT 1')
      .get(req.user!.id) as { team_id: string } | undefined;
    if (!m) {
      res.status(404).json({ error: 'Not in a team' });
      return;
    }
    db.prepare('UPDATE team_members SET is_ready = ? WHERE team_id = ? AND player_id = ?').run(
      isReady,
      m.team_id,
      req.user!.id,
    );
    const fullTeam = loadTeamWithMembers(db, m.team_id);
    getHub?.()?.broadcastToTeam(m.team_id, { type: 'TEAM_UPDATED', team: fullTeam });
    res.json({ team: fullTeam });
  });

  app.post('/api/teams/start', requireAuth, (req: AuthedRequest, res) => {
    const levelId = String(req.body?.levelId || 'L01');
    const m = db
      .prepare('SELECT team_id FROM team_members WHERE player_id = ? LIMIT 1')
      .get(req.user!.id) as { team_id: string } | undefined;
    if (!m) {
      res.status(404).json({ error: 'Not in a team' });
      return;
    }
    const team = db.prepare('SELECT leader_id FROM teams WHERE id = ?').get(m.team_id) as { leader_id: string };
    if (team.leader_id !== req.user!.id) {
      res.status(403).json({ error: 'Only the team leader can start the adventure.' });
      return;
    }
    db.prepare("UPDATE teams SET status = 'IN_GAME', current_level_id = ? WHERE id = ?").run(levelId, m.team_id);
    const fullTeam = loadTeamWithMembers(db, m.team_id);
    getHub?.()?.broadcastToTeam(m.team_id, { type: 'TEAM_STARTED', levelId, team: fullTeam });
    res.json({ team: fullTeam });
  });

  app.post('/api/teams/leave', requireAuth, (req: AuthedRequest, res) => {
    const m = db
      .prepare('SELECT team_id FROM team_members WHERE player_id = ? LIMIT 1')
      .get(req.user!.id) as { team_id: string } | undefined;
    if (m) {
      db.prepare('DELETE FROM team_members WHERE team_id = ? AND player_id = ?').run(m.team_id, req.user!.id);
      const remaining = db
        .prepare('SELECT player_id FROM team_members WHERE team_id = ? ORDER BY joined_at ASC LIMIT 1')
        .get(m.team_id) as { player_id: string } | undefined;
      if (!remaining) {
        db.prepare('DELETE FROM teams WHERE id = ?').run(m.team_id);
      } else {
        db.prepare('UPDATE teams SET leader_id = ? WHERE id = ? AND leader_id = ?').run(
          remaining.player_id,
          m.team_id,
          req.user!.id,
        );
        getHub?.()?.broadcastToTeam(m.team_id, { type: 'TEAM_UPDATED', team: loadTeamWithMembers(db, m.team_id) });
      }
    }
    res.json({ ok: true });
  });

  // --- GLOBAL SOLO DISCOVERY & CHAT HISTORY ---
  app.get('/api/social/discovery', requireAuth, (req: AuthedRequest, res) => {
    const langFilter = req.query.language ? String(req.query.language) : null;
    const online = (getHub?.()?.getOnlinePlayers() || []).filter((p) => p.userId !== req.user!.id);
    const filtered = langFilter ? online.filter((p) => p.language === langFilter) : online;
    res.json({ players: filtered });
  });

  app.get('/api/chat/history', requireAuth, (req: AuthedRequest, res) => {
    const channelType = req.query.channelType === 'TEAM' ? 'TEAM' : 'GLOBAL';
    const channelId = channelType === 'TEAM' ? String(req.query.channelId || '') : 'GLOBAL';
    const rows = db
      .prepare(
        `SELECT * FROM chat_messages
         WHERE channel_type = ? AND channel_id = ?
         ORDER BY created_at DESC LIMIT 50`,
      )
      .all(channelType, channelId);
    res.json({ messages: rows.reverse() });
  });

  app.post('/api/social/block', requireAuth, (req: AuthedRequest, res) => {
    const blockedId = String(req.body?.blockedId || '');
    const reason = String(req.body?.reason || '').slice(0, 200);
    if (!blockedId) {
      res.status(400).json({ error: 'blockedId required' });
      return;
    }
    db.prepare(
      'INSERT OR REPLACE INTO player_blocks (blocker_id, blocked_id, reason, created_at) VALUES (?, ?, ?, ?)',
    ).run(req.user!.id, blockedId, reason, new Date().toISOString());
    res.json({ ok: true });
  });

  registerPhase13Routes(app, db, requireAuth, audit);

  // Safe global error handler — never leaks stack traces to clients
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    audit(null, 'UNHANDLED_SERVER_ERROR', { message: err.message });
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

function loadTeamWithMembers(db: DatabaseSync, teamId: string) {
  const team = db.prepare('SELECT * FROM teams WHERE id = ?').get(teamId) as Record<string, unknown> | undefined;
  if (!team) return null;
  const members = db
    .prepare(
      `SELECT u.id as userId, u.username, u.language, u.player_level as playerLevel, tm.is_ready as isReady
       FROM team_members tm JOIN users u ON tm.player_id = u.id
       WHERE tm.team_id = ? ORDER BY tm.joined_at ASC`,
    )
    .all(teamId) as Array<Record<string, unknown>>;

  return {
    id: team.id,
    name: team.name,
    joinCode: team.join_code,
    leaderId: team.leader_id,
    maxCapacity: team.max_capacity,
    currentLevelId: team.current_level_id,
    status: team.status,
    members: members.map((m) => ({
      ...m,
      isReady: m.isReady === 1,
    })),
  };
}
