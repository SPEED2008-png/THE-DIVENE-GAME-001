import crypto from 'node:crypto';
import type { Express, Response, NextFunction } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { createId } from '../../Security/Auth/CryptoSecurity.js';
import { getLevelById } from '../../Shared/Catalogs/CampaignCatalog.js';
import { AnalyticsService } from '../../Analytics/Telemetry/AnalyticsService.js';
import type { AuthedRequest } from '../createApp.js';

// Approved server-authoritative catalog of collectible expedition items (non-supernatural)
const APPROVED_ITEMS: Record<string, { name: string; category: string; levelId: string }> = {
  ITEM_L01_RUBBING_KIT: { name: 'Stone Rubbing Charcoal Kit', category: 'TOOL', levelId: 'L01' },
  ITEM_L02_BRONZE_VALVE_KEY: { name: 'Aqueduct Bronze Valve Key', category: 'KEY', levelId: 'L02' },
  ITEM_L03_GEOLOGY_CHISEL: { name: 'Strata Survey Chisel', category: 'TOOL', levelId: 'L03' },
  ITEM_L04_DUALITY_MEDALLION: { name: 'Threshold Brass Medallion', category: 'RELIC', levelId: 'L04' },
  ITEM_L05_GEAR_PIN: { name: 'Kurma Pivot Locking Pin', category: 'MECHANISM', levelId: 'L05' },
  ITEM_L06_ARCHIVE_LENS: { name: 'Magnifying Chronicle Lens', category: 'TOOL', levelId: 'L06' },
  ITEM_L07_MIRROR_PRISM: { name: 'Calibrated Bronze Prism', category: 'OPTIC', levelId: 'L07' },
  ITEM_L08_PULLEY_SHACKLE: { name: 'Counterweight Iron Shackle', category: 'MECHANISM', levelId: 'L08' },
  ITEM_L09_GUARDIAN_SEAL: { name: 'Four-Trial Convergence Seal', category: 'RELIC', levelId: 'L09' },
  ITEM_L10_SANCTUARY_KEY: { name: 'Sanctuary Harmony Key', category: 'KEY', levelId: 'L10' },
};

function computeCheckpointHash(playerId: string, levelId: string, stateJson: string): string {
  const secret = process.env.SESSION_SECRET || 'dev-checkpoint-integrity-key';
  return crypto.createHmac('sha256', secret).update(`${playerId}|${levelId}|${stateJson}`).digest('hex');
}

export function registerPhase13Routes(
  app: Express,
  db: DatabaseSync,
  requireAuth: (req: AuthedRequest, res: Response, next: NextFunction) => void,
  audit: (actorId: string | null, eventType: string, details: Record<string, unknown>) => void,
) {
  const analytics = new AnalyticsService(db);

  const requireAdmin = (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user || req.user.role !== 'ADMIN') {
      audit(req.user?.id ?? null, 'UNAUTHORIZED_ADMIN_ACCESS', { path: req.path });
      res.status(403).json({ error: 'Administrative privileges required.' });
      return;
    }
    next();
  };

  // --- INVENTORY PERSISTENCE (SERVER-AUTHORITATIVE) ---
  app.get('/api/game/inventory', requireAuth, (req: AuthedRequest, res) => {
    const items = db
      .prepare('SELECT id, item_key as itemKey, item_name as itemName, category, level_id as levelId, acquired_at as acquiredAt FROM inventory_items WHERE player_id = ? ORDER BY acquired_at DESC')
      .all(req.user!.id);
    res.json({ items });
  });

  app.post('/api/game/inventory/acquire', requireAuth, (req: AuthedRequest, res) => {
    const itemKey = String(req.body?.itemKey || '').trim().toUpperCase();
    const idempotencyKey = req.headers['x-idempotency-key'] ? String(req.headers['x-idempotency-key']) : null;

    if (idempotencyKey) {
      const cached = db
        .prepare('SELECT response_json FROM idempotency_keys WHERE key = ? AND actor_id = ?')
        .get(idempotencyKey, req.user!.id) as { response_json: string } | undefined;
      if (cached) {
        res.json(JSON.parse(cached.response_json));
        return;
      }
    }

    const approved = APPROVED_ITEMS[itemKey];
    if (!approved) {
      audit(req.user!.id, 'INVALID_ITEM_INJECTION_ATTEMPT', { itemKey });
      res.status(400).json({ error: 'Unauthorized or unknown inventory item.' });
      return;
    }

    const now = new Date().toISOString();
    const id = createId('inv');
    db.prepare(
      `INSERT OR IGNORE INTO inventory_items (id, player_id, item_key, item_name, category, level_id, acquired_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, req.user!.id, itemKey, approved.name, approved.category, approved.levelId, now);

    analytics.recordEvent({
      playerId: req.user!.id,
      eventType: 'INVENTORY_ACQUIRED',
      levelId: approved.levelId,
      payload: { itemKey },
    });

    const responseBody = { ok: true, item: { itemKey, ...approved, acquiredAt: now } };
    if (idempotencyKey) {
      db.prepare(
        'INSERT OR IGNORE INTO idempotency_keys (key, actor_id, endpoint, response_json, created_at) VALUES (?, ?, ?, ?, ?)',
      ).run(idempotencyKey, req.user!.id, '/api/game/inventory/acquire', JSON.stringify(responseBody), now);
    }

    res.status(201).json(responseBody);
  });

  // --- MAP EXPLORATION & LANDMARK DISCOVERY ---
  app.get('/api/game/map', requireAuth, (req: AuthedRequest, res) => {
    const levelId = req.query.levelId ? String(req.query.levelId) : null;
    const rows = levelId
      ? db
          .prepare('SELECT level_id as levelId, landmark_key as landmarkKey, discovered_at as discoveredAt FROM map_discoveries WHERE player_id = ? AND level_id = ?')
          .all(req.user!.id, levelId)
      : db
          .prepare('SELECT level_id as levelId, landmark_key as landmarkKey, discovered_at as discoveredAt FROM map_discoveries WHERE player_id = ?')
          .all(req.user!.id);
    res.json({ discoveries: rows });
  });

  app.post('/api/game/map/discover', requireAuth, (req: AuthedRequest, res) => {
    const levelId = String(req.body?.levelId || '');
    const landmarkKey = String(req.body?.landmarkKey || '').trim().slice(0, 64);
    if (!getLevelById(levelId) || !landmarkKey) {
      res.status(400).json({ error: 'Valid levelId and landmarkKey are required.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      `INSERT OR IGNORE INTO map_discoveries (id, player_id, level_id, landmark_key, discovered_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(createId('map'), req.user!.id, levelId, landmarkKey, now);

    res.json({ ok: true, levelId, landmarkKey });
  });

  // --- CHECKPOINT & SAVE-STATE PERSISTENCE WITH INTEGRITY RECOVERY ---
  const CheckpointSchema = z.object({
    levelId: z.string().min(2).max(16),
    mode: z.enum(['SOLO', 'TEAM']).default('SOLO'),
    position: z.object({
      x: z.number().min(-50).max(50),
      y: z.number().min(-10).max(25),
      z: z.number().min(-50).max(50),
    }),
    health: z.number().min(1).max(100),
    stamina: z.number().min(0).max(100),
    elapsedSec: z.number().min(0).max(86400),
  });

  app.post('/api/game/checkpoints/save', requireAuth, (req: AuthedRequest, res) => {
    const parsed = CheckpointSchema.safeParse(req.body);
    if (!parsed.success || !getLevelById(parsed.data.levelId)) {
      res.status(400).json({ error: 'Invalid checkpoint payload', details: parsed.success ? undefined : parsed.error.flatten() });
      return;
    }

    const { levelId, mode, position, health, stamina, elapsedSec } = parsed.data;
    const stateJson = JSON.stringify({ position, health, stamina, elapsedSec });
    const integrityHash = computeCheckpointHash(req.user!.id, levelId, stateJson);
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO checkpoints (id, player_id, mode, level_id, state_json, integrity_hash, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(player_id, mode, level_id)
       DO UPDATE SET state_json = excluded.state_json, integrity_hash = excluded.integrity_hash, updated_at = excluded.updated_at`,
    ).run(createId('chk'), req.user!.id, mode, levelId, stateJson, integrityHash, now);

    analytics.recordEvent({
      playerId: req.user!.id,
      eventType: 'CHECKPOINT_SAVED',
      levelId,
      mode,
    });

    res.json({ ok: true, levelId, mode, updatedAt: now });
  });

  app.get('/api/game/checkpoints/:levelId', requireAuth, (req: AuthedRequest, res) => {
    const levelId = String(req.params.levelId);
    const mode = req.query.mode === 'TEAM' ? 'TEAM' : 'SOLO';
    const level = getLevelById(levelId);
    if (!level) {
      res.status(404).json({ error: 'Level not found' });
      return;
    }

    const row = db
      .prepare('SELECT state_json, integrity_hash, updated_at FROM checkpoints WHERE player_id = ? AND mode = ? AND level_id = ?')
      .get(req.user!.id, mode, levelId) as
      | { state_json: string; integrity_hash: string; updated_at: string }
      | undefined;

    if (!row) {
      res.json({ checkpoint: null, recoveredFromDefault: false });
      return;
    }

    const expectedHash = computeCheckpointHash(req.user!.id, levelId, row.state_json);
    if (expectedHash !== row.integrity_hash) {
      audit(req.user!.id, 'CORRUPTED_CHECKPOINT_RECOVERED', { levelId, mode });
      res.json({
        checkpoint: {
          position: level.spawnPoint,
          health: 100,
          stamina: 100,
          elapsedSec: 0,
        },
        recoveredFromDefault: true,
      });
      return;
    }

    res.json({
      checkpoint: JSON.parse(row.state_json),
      updatedAt: row.updated_at,
      recoveredFromDefault: false,
    });
  });

  // --- FRIENDS & NOTIFICATIONS ---
  app.get('/api/social/friends', requireAuth, (req: AuthedRequest, res) => {
    const friends = db
      .prepare(
        `SELECT u.id as userId, u.username, u.language, u.player_level as playerLevel, f.created_at as since
         FROM friends f JOIN users u ON f.friend_id = u.id
         WHERE f.player_id = ?`,
      )
      .all(req.user!.id);
    res.json({ friends });
  });

  app.post('/api/social/friends/add', requireAuth, (req: AuthedRequest, res) => {
    const targetUsername = String(req.body?.username || '').trim();
    const target = db
      .prepare('SELECT id, username FROM users WHERE username = ?')
      .get(targetUsername) as { id: string; username: string } | undefined;

    if (!target || target.id === req.user!.id) {
      res.status(404).json({ error: 'Explorer not found.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare('INSERT OR IGNORE INTO friends (player_id, friend_id, status, created_at) VALUES (?, ?, ?, ?)').run(
      req.user!.id,
      target.id,
      'ACCEPTED',
      now,
    );
    db.prepare('INSERT OR IGNORE INTO friends (player_id, friend_id, status, created_at) VALUES (?, ?, ?, ?)').run(
      target.id,
      req.user!.id,
      'ACCEPTED',
      now,
    );
    db.prepare(
      'INSERT INTO notifications (id, player_id, category, title, message, is_read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)',
    ).run(
      createId('ntf'),
      target.id,
      'SOCIAL',
      'New Explorer Connection',
      `${req.user!.username} connected with you as an explorer friend.`,
      now,
    );

    res.status(201).json({ ok: true, friend: target });
  });

  app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(
        'SELECT id, category, title, message, is_read as isRead, created_at as createdAt FROM notifications WHERE player_id = ? ORDER BY created_at DESC LIMIT 30',
      )
      .all(req.user!.id);
    res.json({ notifications: rows });
  });

  app.post('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
    const id = String(req.params.id);
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND player_id = ?').run(id, req.user!.id);
    res.json({ ok: true });
  });

  // --- ANALYTICS & TELEMETRY INGESTION ---
  const AnalyticsEventSchema = z.object({
    eventId: z.string().min(4).max(64).optional(),
    eventType: z.string().min(2).max(64),
    levelId: z.string().max(16).optional(),
    mode: z.enum(['SOLO', 'TEAM']).optional(),
    platform: z.enum(['web', 'windows', 'android', 'ios']).default('web'),
    payload: z.record(z.unknown()).optional(),
  });

  app.post('/api/analytics/events', requireAuth, (req: AuthedRequest, res) => {
    const parsed = AnalyticsEventSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid analytics event schema' });
      return;
    }
    const result = analytics.recordEvent({
      ...parsed.data,
      playerId: req.user!.id,
    });
    res.status(result.recorded ? 201 : 200).json(result);
  });

  app.get('/api/analytics/summary', requireAuth, requireAdmin, (_req, res) => {
    res.json(analytics.getSummary());
  });

  // --- ADMINISTRATION & CONTENT MANAGEMENT (STRICT RBAC) ---
  app.get('/api/admin/overview', requireAuth, requireAdmin, (_req, res) => {
    const usersCount = (db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number }).cnt;
    const teamsCount = (db.prepare('SELECT COUNT(*) as cnt FROM teams').get() as { cnt: number }).cnt;
    const migrations = db.prepare('SELECT * FROM schema_migrations ORDER BY version ASC').all();
    const contentVersion = db.prepare('SELECT * FROM content_versions ORDER BY created_at DESC LIMIT 1').get();
    res.json({
      usersCount,
      teamsCount,
      migrations,
      contentVersion,
      analytics: analytics.getSummary(),
    });
  });

  app.get('/api/admin/users', requireAuth, requireAdmin, (req, res) => {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
    const offset = (page - 1) * limit;
    const users = db
      .prepare('SELECT id, username, email, role, status, language, player_level as playerLevel, created_at as createdAt FROM users ORDER BY created_at DESC LIMIT ? OFFSET ?')
      .all(limit, offset);
    res.json({ page, limit, users });
  });

  app.get('/api/admin/audit-logs', requireAuth, requireAdmin, (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
    const logs = db
      .prepare('SELECT id, actor_id as actorId, event_type as eventType, details_json as detailsJson, created_at as createdAt FROM audit_logs ORDER BY created_at DESC LIMIT ?')
      .all(limit);
    res.json({ logs });
  });

  app.post('/api/admin/content-version', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const version = String(req.body?.version || '').trim();
    const notes = String(req.body?.notes || '').trim().slice(0, 500);
    if (!/^\d+\.\d+\.\d+$/.test(version) || !notes) {
      res.status(400).json({ error: 'Semantic version (x.y.z) and notes are required.' });
      return;
    }
    const now = new Date().toISOString();
    const id = createId('cv');
    db.prepare('INSERT INTO content_versions (id, version, notes, updated_by, created_at) VALUES (?, ?, ?, ?, ?)').run(
      id,
      version,
      notes,
      req.user!.id,
      now,
    );
    audit(req.user!.id, 'CONTENT_VERSION_PUBLISHED', { version, notes });
    res.status(201).json({ id, version, notes, createdAt: now });
  });
}
