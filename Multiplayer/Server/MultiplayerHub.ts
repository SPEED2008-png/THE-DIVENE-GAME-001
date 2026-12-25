import type { Server as HttpServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import type { DatabaseSync } from 'node:sqlite';
import { createId } from '../../Security/Auth/CryptoSecurity.js';
import { translateChatMessage } from '../../Plugins/Providers/ExternalProviders.js';
import type { LanguageCode } from '../../Shared/Enums/GameEnums.js';

interface ConnectedClient {
  ws: WebSocket;
  userId: string;
  username: string;
  language: LanguageCode;
  teamId: string | null;
  levelId: string;
  position: { x: number; y: number; z: number; rotY: number };
  movementState: string;
  avatarJson: string | null;
}

export class MultiplayerHub {
  private wss: WebSocketServer;
  private clients = new Map<string, ConnectedClient>();
  private db: DatabaseSync;

  constructor(server: HttpServer, db: DatabaseSync) {
    this.db = db;
    this.wss = new WebSocketServer({ server, path: '/ws' });
    this.wss.on('connection', (ws, req) => this.handleConnection(ws, req.url || ''));
  }

  private handleConnection(ws: WebSocket, rawUrl: string): void {
    const url = new URL(rawUrl, 'http://localhost');
    const token = url.searchParams.get('token');
    if (!token) {
      ws.close(4001, 'Authentication token required');
      return;
    }

    const session = this.db
      .prepare(
        `SELECT s.user_id, u.username, u.language
         FROM sessions s JOIN users u ON s.user_id = u.id
         WHERE s.token = ? AND s.revoked = 0 AND s.expires_at > ?`,
      )
      .get(token, new Date().toISOString()) as
      | { user_id: string; username: string; language: LanguageCode }
      | undefined;

    if (!session) {
      ws.close(4003, 'Invalid or expired session');
      return;
    }

    const activeAvatar = this.db
      .prepare('SELECT appearance_json FROM avatars WHERE player_id = ? AND is_active = 1 LIMIT 1')
      .get(session.user_id) as { appearance_json: string } | undefined;

    const membership = this.db
      .prepare('SELECT team_id FROM team_members WHERE player_id = ? LIMIT 1')
      .get(session.user_id) as { team_id: string } | undefined;

    const client: ConnectedClient = {
      ws,
      userId: session.user_id,
      username: session.username,
      language: session.language,
      teamId: membership?.team_id || null,
      levelId: 'L01',
      position: { x: 0, y: 0, z: 14, rotY: 0 },
      movementState: 'IDLE',
      avatarJson: activeAvatar?.appearance_json || null,
    };

    this.clients.set(session.user_id, client);

    ws.send(
      JSON.stringify({
        type: 'CONNECTED',
        userId: client.userId,
        onlineCount: this.clients.size,
      }),
    );

    if (client.teamId) {
      this.broadcastTeamPresence(client.teamId);
    }

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
        this.handleMessage(client, msg);
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('close', () => {
      this.clients.delete(client.userId);
      if (client.teamId) {
        this.broadcastToTeam(client.teamId, {
          type: 'PLAYER_DISCONNECTED',
          userId: client.userId,
          username: client.username,
        });
      }
    });
  }

  private handleMessage(client: ConnectedClient, msg: Record<string, unknown>): void {
    const type = String(msg.type || '');

    if (type === 'JOIN_TEAM_CHANNEL') {
      const teamId = String(msg.teamId || '');
      const isMember = this.db
        .prepare('SELECT 1 FROM team_members WHERE team_id = ? AND player_id = ?')
        .get(teamId, client.userId);
      if (isMember) {
        client.teamId = teamId;
        this.broadcastTeamPresence(teamId);
      }
      return;
    }

    if (type === 'PLAYER_MOVE' && client.teamId) {
      const x = Number(msg.x ?? 0);
      const y = Number(msg.y ?? 0);
      const z = Number(msg.z ?? 0);
      const rotY = Number(msg.rotY ?? 0);
      // Anti-cheat sanity clamp (human-only speed/bounds)
      if (Math.abs(x) > 50 || Math.abs(z) > 50 || y < -10 || y > 25) return;
      client.position = { x, y, z, rotY };
      client.movementState = String(msg.state || 'IDLE');
      client.levelId = String(msg.levelId || client.levelId);
      this.broadcastToTeam(
        client.teamId,
        {
          type: 'REMOTE_PLAYER_STATE',
          userId: client.userId,
          username: client.username,
          levelId: client.levelId,
          position: client.position,
          state: client.movementState,
          avatar: client.avatarJson ? JSON.parse(client.avatarJson) : null,
        },
        client.userId,
      );
      return;
    }

    if (type === 'CHAT_SEND') {
      const channelType = msg.channelType === 'TEAM' ? 'TEAM' : 'GLOBAL';
      const content = String(msg.content || '').trim().slice(0, 500);
      if (!content) return;
      const channelId = channelType === 'TEAM' ? client.teamId || 'NONE' : 'GLOBAL';
      if (channelType === 'TEAM' && channelId === 'NONE') return;

      const id = createId('msg');
      const now = new Date().toISOString();
      this.db
        .prepare(
          `INSERT INTO chat_messages (id, channel_type, channel_id, sender_id, sender_name, original_lang, content, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(id, channelType, channelId, client.userId, client.username, client.language, content, now);

      const recipients =
        channelType === 'TEAM'
          ? [...this.clients.values()].filter((c) => c.teamId === channelId)
          : [...this.clients.values()];

      for (const peer of recipients) {
        const translated = translateChatMessage(content, client.language, peer.language);
        peer.ws.send(
          JSON.stringify({
            type: 'CHAT_MESSAGE',
            id,
            channelType,
            channelId,
            senderId: client.userId,
            senderName: client.username,
            originalLang: client.language,
            originalContent: content,
            content: translated.text,
            translated: translated.translated,
            createdAt: now,
          }),
        );
      }
      return;
    }

    // WebRTC Voice Signaling for Team Voice Channels
    if ((type === 'RTC_OFFER' || type === 'RTC_ANSWER' || type === 'RTC_ICE') && client.teamId) {
      const targetId = String(msg.targetUserId || '');
      const target = this.clients.get(targetId);
      if (target && target.teamId === client.teamId) {
        target.ws.send(
          JSON.stringify({
            type,
            fromUserId: client.userId,
            fromUsername: client.username,
            payload: msg.payload,
          }),
        );
      }
    }
  }

  public broadcastToTeam(teamId: string, payload: Record<string, unknown>, excludeUserId?: string): void {
    const serialized = JSON.stringify(payload);
    for (const c of this.clients.values()) {
      if (c.teamId === teamId && c.userId !== excludeUserId && c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(serialized);
      }
    }
  }

  public broadcastTeamPresence(teamId: string): void {
    const onlineMembers = [...this.clients.values()]
      .filter((c) => c.teamId === teamId)
      .map((c) => ({
        userId: c.userId,
        username: c.username,
        language: c.language,
        levelId: c.levelId,
      }));
    this.broadcastToTeam(teamId, { type: 'TEAM_PRESENCE', teamId, onlineMembers });
  }

  public getOnlinePlayers(): Array<{ userId: string; username: string; language: LanguageCode; inTeam: boolean }> {
    return [...this.clients.values()].map((c) => ({
      userId: c.userId,
      username: c.username,
      language: c.language,
      inTeam: Boolean(c.teamId),
    }));
  }

  public close(): void {
    this.wss.close();
  }
}
