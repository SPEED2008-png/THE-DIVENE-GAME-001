import type { DatabaseSync } from 'node:sqlite';
import { createId } from '../../Security/Auth/CryptoSecurity.js';

export interface AnalyticsEventInput {
  eventId?: string;
  playerId?: string | null;
  eventType: string;
  levelId?: string | null;
  mode?: string | null;
  platform?: string;
  payload?: Record<string, unknown>;
}

export class AnalyticsService {
  constructor(private db: DatabaseSync) {}

  public recordEvent(input: AnalyticsEventInput): { recorded: boolean; eventId: string } {
    const eventId = input.eventId || createId('evt');
    const existing = this.db
      .prepare('SELECT event_id FROM analytics_events WHERE event_id = ?')
      .get(eventId);
    if (existing) {
      return { recorded: false, eventId };
    }

    this.db
      .prepare(
        `INSERT INTO analytics_events (event_id, player_id, event_type, level_id, mode, platform, payload_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        eventId,
        input.playerId ?? null,
        input.eventType.slice(0, 64),
        input.levelId ?? null,
        input.mode ?? null,
        (input.platform || 'web').slice(0, 32),
        JSON.stringify(input.payload || {}),
        new Date().toISOString(),
      );

    return { recorded: true, eventId };
  }

  public getSummary() {
    const totalEvents = (
      this.db.prepare('SELECT COUNT(*) as cnt FROM analytics_events').get() as { cnt: number }
    ).cnt;

    const byEventType = this.db
      .prepare('SELECT event_type as eventType, COUNT(*) as count FROM analytics_events GROUP BY event_type ORDER BY count DESC')
      .all();

    const byLevel = this.db
      .prepare(
        'SELECT level_id as levelId, COUNT(*) as count FROM analytics_events WHERE level_id IS NOT NULL GROUP BY level_id ORDER BY level_id ASC',
      )
      .all();

    const byPlatform = this.db
      .prepare('SELECT platform, COUNT(*) as count FROM analytics_events GROUP BY platform ORDER BY count DESC')
      .all();

    return {
      totalEvents,
      byEventType,
      byLevel,
      byPlatform,
      generatedAt: new Date().toISOString(),
    };
  }
}
