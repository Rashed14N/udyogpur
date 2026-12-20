import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { AvatarLook } from '../life/config';
import { type ChatKind, type ChatMessage } from '../life/chat';

export interface RemotePlayer extends AvatarLook {
  userId: string;
  displayName: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  updatedAt: number;
}

/**
 * Transport-agnostic interface for live players and chat.
 * Stage 3 ships with Supabase Realtime (<= ~20 moving players on free tier);
 * swap in a dedicated WebSocket server (PartyKit/Colyseus) later without touching game code.
 */
export interface PresenceTransport {
  readonly kind: 'local' | 'supabase';
  start(self: RemotePlayer): void;
  updatePosition(x: number, y: number, z: number, yaw: number): void;
  sendChat(kind: ChatKind, text: string, toId?: string): void;
  getPlayers(): RemotePlayer[];
  getMessages(): ChatMessage[];
  block(userId: string): void;
  unblock(userId: string): void;
  isBlocked(userId: string): boolean;
  onUpdate(cb: () => void): () => void;
  stop(): void;
}

export class LocalPresenceTransport implements PresenceTransport {
  readonly kind = 'local' as const;
  private self: RemotePlayer | null = null;
  private readonly players = new Map<string, RemotePlayer>();
  private readonly messages: ChatMessage[] = [];
  private readonly blocked = new Set<string>();
  private readonly listeners = new Set<() => void>();
  private seq = 1;

  start(self: RemotePlayer): void {
    this.self = { ...self };
    // Seed 2 nearby demo citizens so chat & online list are immediately testable
    this.players.set('npc-karim', {
      userId: 'npc-karim', displayName: 'Karim Uddin', skin: '#b4784d', hair: '#1c1917', shirt: '#2563eb', build: 'regular',
      x: 4, y: 0, z: -6, yaw: 0, updatedAt: Date.now(),
    });
    this.players.set('npc-nadia', {
      userId: 'npc-nadia', displayName: 'Nadia Rahman', skin: '#e8b992', hair: '#3f2e21', shirt: '#dc2626', build: 'slim',
      x: -5, y: 0, z: -8, yaw: 1.5, updatedAt: Date.now(),
    });
    if (this.messages.length === 0) {
      this.messages.push({
        id: `m${this.seq++}`,
        fromId: 'npc-karim',
        fromName: 'Karim Uddin',
        kind: 'nearby',
        text: 'Welcome to City Life! Press P for Bank, Jobs, and Chat.',
        at: Date.now(),
      });
    }
    this.emit();
  }

  updatePosition(x: number, y: number, z: number, yaw: number): void {
    if (!this.self) return;
    this.self.x = x; this.self.y = y; this.self.z = z; this.self.yaw = yaw; this.self.updatedAt = Date.now();
  }

  sendChat(kind: ChatKind, text: string, toId?: string): void {
    if (!this.self) return;
    this.messages.unshift({
      id: `m${this.seq++}`,
      fromId: this.self.userId,
      fromName: this.self.displayName,
      kind,
      toId,
      text,
      at: Date.now(),
    });
    if (this.messages.length > 60) this.messages.length = 60;
    this.emit();
  }

  getPlayers(): RemotePlayer[] {
    return [...this.players.values()];
  }

  getMessages(): ChatMessage[] {
    return this.messages.filter((m) => !this.blocked.has(m.fromId));
  }

  block(userId: string): void {
    this.blocked.add(userId);
    this.emit();
  }

  unblock(userId: string): void {
    this.blocked.delete(userId);
    this.emit();
  }

  isBlocked(userId: string): boolean {
    return this.blocked.has(userId);
  }

  onUpdate(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  stop(): void {
    this.listeners.clear();
  }

  private emit(): void {
    this.listeners.forEach((cb) => cb());
  }
}

export class SupabasePresenceTransport implements PresenceTransport {
  readonly kind = 'supabase' as const;
  private readonly db: SupabaseClient;
  private channel: RealtimeChannel | null = null;
  private self: RemotePlayer | null = null;
  private readonly players = new Map<string, RemotePlayer>();
  private readonly messages: ChatMessage[] = [];
  private readonly blocked = new Set<string>();
  private readonly listeners = new Set<() => void>();
  private lastPosSent = 0;

  constructor(url: string, anonKey: string) {
    this.db = createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'city-life-auth' },
    });
  }

  start(self: RemotePlayer): void {
    this.self = { ...self };
    this.channel = this.db.channel('city-life-main', {
      config: { presence: { key: self.userId }, broadcast: { self: true } },
    });
    this.channel
      .on('presence', { event: 'sync' }, () => {
        const state = this.channel?.presenceState<RemotePlayer>() ?? {};
        this.players.clear();
        for (const list of Object.values(state)) {
          const p = list[0];
          if (p && p.userId !== self.userId) this.players.set(p.userId, p);
        }
        this.emit();
      })
      .on('broadcast', { event: 'pos' }, ({ payload }) => {
        const p = payload as RemotePlayer;
        if (p && p.userId !== self.userId) {
          this.players.set(p.userId, p);
          this.emit();
        }
      })
      .on('broadcast', { event: 'chat' }, ({ payload }) => {
        const m = payload as ChatMessage;
        if (!m || this.blocked.has(m.fromId)) return;
        this.messages.unshift(m);
        if (this.messages.length > 60) this.messages.length = 60;
        this.emit();
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED' && this.self) {
          await this.channel?.track(this.self);
        }
      });
  }

  updatePosition(x: number, y: number, z: number, yaw: number): void {
    if (!this.self || !this.channel) return;
    const now = Date.now();
    // Throttle to max 4 updates/sec (250 ms) to stay within free-tier message limits
    if (now - this.lastPosSent < 250) return;
    this.lastPosSent = now;
    this.self = { ...this.self, x, y, z, yaw, updatedAt: now };
    void this.channel.send({ type: 'broadcast', event: 'pos', payload: this.self });
  }

  sendChat(kind: ChatKind, text: string, toId?: string): void {
    if (!this.self || !this.channel) return;
    const msg: ChatMessage = {
      id: `${this.self.userId}-${Date.now()}`,
      fromId: this.self.userId,
      fromName: this.self.displayName,
      kind,
      toId,
      text,
      at: Date.now(),
    };
    void this.channel.send({ type: 'broadcast', event: 'chat', payload: msg });
  }

  getPlayers(): RemotePlayer[] {
    return [...this.players.values()];
  }

  getMessages(): ChatMessage[] {
    return this.messages.filter((m) => !this.blocked.has(m.fromId));
  }

  block(userId: string): void {
    this.blocked.add(userId);
    this.emit();
  }

  unblock(userId: string): void {
    this.blocked.delete(userId);
    this.emit();
  }

  isBlocked(userId: string): boolean {
    return this.blocked.has(userId);
  }

  onUpdate(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  stop(): void {
    if (this.channel) void this.db.removeChannel(this.channel);
    this.channel = null;
    this.listeners.clear();
  }

  private emit(): void {
    this.listeners.forEach((cb) => cb());
  }
}

export function createPresenceTransport(): PresenceTransport {
  const mode = new URLSearchParams(window.location.search).get('backend');
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
  const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
  if (mode !== 'local' && mode !== 'offline' && url && key) {
    return new SupabasePresenceTransport(url, key);
  }
  return new LocalPresenceTransport();
}
