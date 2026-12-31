import type { Room } from "./room.ts";

export interface Store {
  get(code: string): Promise<{ room: Room; version: number } | null>;
  /** False if the code is taken. */
  insert(room: Room): Promise<boolean>;
  /** Saves only over the version that was read; false means someone else saved first. */
  update(room: Room, version: number): Promise<boolean>;
}

export const ROOM_TTL_MS = 24 * 3600_000;

/** Keeps rooms in this process. Good for one local server, not for serverless hosting. */
export class MemoryStore implements Store {
  private rooms = new Map<string, { json: string; version: number; createdAt: number }>();
  async get(code: string) {
    const row = this.rooms.get(code);
    return row ? { room: JSON.parse(row.json) as Room, version: row.version } : null;
  }
  async insert(room: Room) {
    for (const [code, row] of this.rooms) if (room.createdAt - row.createdAt > ROOM_TTL_MS) this.rooms.delete(code);
    if (this.rooms.has(room.code)) return false;
    this.rooms.set(room.code, { json: JSON.stringify(room), version: 1, createdAt: room.createdAt });
    return true;
  }
  async update(room: Room, version: number) {
    const row = this.rooms.get(room.code);
    if (row?.version !== version) return false;
    this.rooms.set(room.code, { json: JSON.stringify(room), version: version + 1, createdAt: room.createdAt });
    return true;
  }
}

/** Rooms in Supabase, reached with the secret key from the server only. See supabase/schema.sql. */
export class SupabaseStore implements Store {
  private url: string;
  private key: string;
  constructor(url: string, key: string) {
    this.url = `${url.replace(/\/+$/, "")}/rest/v1/rooms`;
    this.key = key;
  }
  private async call(method: string, query: string, body?: unknown): Promise<Response> {
    const res = await fetch(`${this.url}${query}`, {
      method,
      headers: { apikey: this.key, "content-type": "application/json", prefer: method === "PATCH" ? "return=representation" : "return=minimal" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok && res.status !== 409) throw new Error(`Supabase ${method} answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return res;
  }
  async get(code: string) {
    const rows = (await (await this.call("GET", `?code=eq.${encodeURIComponent(code)}&select=data,version`)).json()) as { data: Room; version: number }[];
    return rows[0] ? { room: rows[0].data, version: rows[0].version } : null;
  }
  async insert(room: Room) {
    await this.call("DELETE", `?created_at=lt.${new Date(room.createdAt - ROOM_TTL_MS).toISOString()}`);
    const res = await this.call("POST", "", { code: room.code, data: room, created_at: new Date(room.createdAt).toISOString() });
    return res.status !== 409;
  }
  async update(room: Room, version: number) {
    const res = await this.call("PATCH", `?code=eq.${encodeURIComponent(room.code)}&version=eq.${version}&select=code`, { data: room, version: version + 1 });
    return ((await res.json()) as unknown[]).length === 1;
  }
}
