import type { Room } from "./room.ts";

export interface Row { code: string; createdAt: number }

/** Rooms, and the other small records that live beside them under a code of their own. */
export interface Store {
  get<T extends Row = Room>(code: string): Promise<{ room: T; version: number } | null>;
  /** False if the code is taken. */
  insert(room: Row): Promise<boolean>;
  /** Saves only over the version that was read; false means someone else saved first. */
  update(room: Row, version: number): Promise<boolean>;
}

export const ROOM_TTL_MS = 24 * 3600_000;

/** Keeps rooms in this process. Good for one local server, not for serverless hosting. */
export class MemoryStore implements Store {
  private rooms = new Map<string, { json: string; version: number; createdAt: number }>();
  async get<T extends Row = Room>(code: string) {
    const row = this.rooms.get(code);
    return row ? { room: JSON.parse(row.json) as T, version: row.version } : null;
  }
  async insert(room: Row) {
    for (const [code, row] of this.rooms) if (room.createdAt - row.createdAt > ROOM_TTL_MS) this.rooms.delete(code);
    if (this.rooms.has(room.code)) return false;
    this.rooms.set(room.code, { json: JSON.stringify(room), version: 1, createdAt: room.createdAt });
    return true;
  }
  async update(room: Row, version: number) {
    const row = this.rooms.get(room.code);
    if (row?.version !== version) return false;
    this.rooms.set(room.code, { json: JSON.stringify(room), version: version + 1, createdAt: room.createdAt });
    return true;
  }
}

/**
 * Rooms in Supabase, through the functions in supabase/schema.sql. The token opens HALF's
 * rooms and nothing else in the project, so the server holds no key to other data.
 */
export class SupabaseStore implements Store {
  private url: string;
  private key: string;
  private token: string;
  constructor(url: string, publishableKey: string, token: string) {
    this.url = `${url.replace(/\/+$/, "")}/rest/v1/rpc/half_room_`;
    this.key = publishableKey;
    this.token = token;
  }
  private async call<T>(name: "get" | "insert" | "update", args: object): Promise<T> {
    const res = await fetch(this.url + name, {
      method: "POST",
      headers: { apikey: this.key, "content-type": "application/json" },
      body: JSON.stringify({ token: this.token, ...args }),
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) throw new Error(`Supabase ${name} answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return res.json() as Promise<T>;
  }
  get<T extends Row = Room>(code: string) {
    return this.call<{ room: T; version: number } | null>("get", { room_code: code });
  }
  insert(room: Row) {
    return this.call<boolean>("insert", { room_code: room.code, room });
  }
  update(room: Row, version: number) {
    return this.call<boolean>("update", { room_code: room.code, room, read_version: version });
  }
}
