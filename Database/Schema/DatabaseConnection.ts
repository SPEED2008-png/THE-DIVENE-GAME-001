import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

let dbInstance: DatabaseSync | null = null;

export function getDatabasePath(): string {
  const configured = process.env.DATABASE_PATH || 'Generated/DatabaseGenerated/divine_legacy.sqlite';
  return path.isAbsolute(configured) ? configured : path.resolve(process.cwd(), configured);
}

export function initDatabase(customPath?: string): DatabaseSync {
  if (dbInstance && !customPath) return dbInstance;

  const dbPath = customPath || getDatabasePath();
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  runMigrations(db);

  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

export function closeDatabase(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

export function runMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT,
      auth_provider TEXT NOT NULL DEFAULT 'LOCAL',
      google_sub TEXT UNIQUE,
      language TEXT NOT NULL DEFAULT 'en',
      voice_gender TEXT NOT NULL DEFAULT 'FEMALE',
      player_level INTEGER NOT NULL DEFAULT 1,
      xp INTEGER NOT NULL DEFAULT 0,
      role TEXT NOT NULL DEFAULT 'PLAYER',
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      created_at TEXT NOT NULL,
      last_login_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      revoked INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS avatars (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 0,
      appearance_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_avatars_player ON avatars(player_id);

    CREATE TABLE IF NOT EXISTS level_progress (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      mode TEXT NOT NULL,
      team_id TEXT,
      level_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'UNLOCKED',
      clues_discovered_json TEXT NOT NULL DEFAULT '[]',
      puzzles_solved_json TEXT NOT NULL DEFAULT '[]',
      traps_survived INTEGER NOT NULL DEFAULT 0,
      trap_failures INTEGER NOT NULL DEFAULT 0,
      elapsed_sec INTEGER NOT NULL DEFAULT 0,
      best_time_sec INTEGER,
      checkpoint_json TEXT,
      updated_at TEXT NOT NULL,
      UNIQUE(player_id, mode, level_id)
    );
    CREATE INDEX IF NOT EXISTS idx_progress_player ON level_progress(player_id);

    CREATE TABLE IF NOT EXISTS puzzle_attempts (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      level_id TEXT NOT NULL,
      puzzle_id TEXT NOT NULL,
      team_id TEXT,
      solved INTEGER NOT NULL DEFAULT 0,
      attempt_number INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS trap_events (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      level_id TEXT NOT NULL,
      trap_id TEXT NOT NULL,
      outcome TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inventory_items (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      item_key TEXT NOT NULL,
      item_name TEXT NOT NULL,
      category TEXT NOT NULL,
      level_id TEXT NOT NULL,
      acquired_at TEXT NOT NULL,
      UNIQUE(player_id, item_key)
    );

    CREATE TABLE IF NOT EXISTS journal_entries (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      level_id TEXT NOT NULL,
      clue_id TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      player_note TEXT NOT NULL DEFAULT '',
      discovered_at TEXT NOT NULL,
      UNIQUE(player_id, clue_id)
    );

    CREATE TABLE IF NOT EXISTS teams (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      join_code TEXT NOT NULL UNIQUE,
      leader_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      max_capacity INTEGER NOT NULL DEFAULT 4,
      current_level_id TEXT NOT NULL DEFAULT 'L01',
      status TEXT NOT NULL DEFAULT 'LOBBY',
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_teams_code ON teams(join_code);

    CREATE TABLE IF NOT EXISTS team_members (
      team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      player_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      is_ready INTEGER NOT NULL DEFAULT 0,
      joined_at TEXT NOT NULL,
      PRIMARY KEY (team_id, player_id)
    );

    CREATE TABLE IF NOT EXISTS friends (
      player_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      friend_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'ACCEPTED',
      created_at TEXT NOT NULL,
      PRIMARY KEY (player_id, friend_id)
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      channel_type TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sender_name TEXT NOT NULL,
      original_lang TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_chat_channel ON chat_messages(channel_type, channel_id, created_at);

    CREATE TABLE IF NOT EXISTS achievements (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      achievement_key TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      unlocked_at TEXT NOT NULL,
      UNIQUE(player_id, achievement_key)
    );

    CREATE TABLE IF NOT EXISTS player_blocks (
      blocker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      blocked_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      PRIMARY KEY (blocker_id, blocked_id)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT,
      event_type TEXT NOT NULL,
      details_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS map_discoveries (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      level_id TEXT NOT NULL,
      landmark_key TEXT NOT NULL,
      discovered_at TEXT NOT NULL,
      UNIQUE(player_id, level_id, landmark_key)
    );
    CREATE INDEX IF NOT EXISTS idx_map_player ON map_discoveries(player_id, level_id);

    CREATE TABLE IF NOT EXISTS checkpoints (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      mode TEXT NOT NULL,
      level_id TEXT NOT NULL,
      state_json TEXT NOT NULL,
      integrity_hash TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(player_id, mode, level_id)
    );
    CREATE INDEX IF NOT EXISTS idx_checkpoints_player ON checkpoints(player_id);

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_notifications_player ON notifications(player_id, is_read);

    CREATE TABLE IF NOT EXISTS analytics_events (
      event_id TEXT PRIMARY KEY,
      player_id TEXT,
      event_type TEXT NOT NULL,
      level_id TEXT,
      mode TEXT,
      platform TEXT NOT NULL DEFAULT 'web',
      payload_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_analytics_type_level ON analytics_events(event_type, level_id);

    CREATE TABLE IF NOT EXISTS idempotency_keys (
      key TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      response_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS content_versions (
      id TEXT PRIMARY KEY,
      version TEXT NOT NULL UNIQUE,
      notes TEXT NOT NULL,
      updated_by TEXT,
      created_at TEXT NOT NULL
    );
  `);

  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (1, 'initial_core_schema', ?)`,
  ).run(now);
  db.prepare(
    `INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (2, 'phase13_persistence_analytics_admin', ?)`,
  ).run(now);
  db.prepare(
    `INSERT OR IGNORE INTO content_versions (id, version, notes, updated_by, created_at) VALUES ('cv_1', '1.0.0', 'Initial 10-Level Campaign Release', 'SYSTEM', ?)`,
  ).run(now);
}
