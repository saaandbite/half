import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "../lang.ts";
import type { Action, View } from "../room/room.ts";

const POLL_MS = 800;
const seatKey = (code: string) => `half:${code}`;

export class ApiError extends Error {}

async function call<T>(method: string, path: string, token = "", body?: unknown, lang: Lang = "en"): Promise<T> {
  const res = await fetch(`/api/rooms${path}`, { method, headers: { "x-seat": token, "x-lang": lang }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(8000) });
  const data = await res.json().catch(() => ({ error: "server" }));
  if (!res.ok) throw new ApiError(data.error);
  return data;
}

export const savedSeat = (code: string) => localStorage.getItem(seatKey(code));
export const forgetSeat = (code: string) => localStorage.removeItem(seatKey(code));

export async function enter(name: string, lang: Lang, code?: string): Promise<string> {
  const r = await call<{ code: string; token: string }>("POST", code ? `/${code}/join` : "", "", { name }, lang);
  localStorage.setItem(seatKey(r.code), r.token);
  return r.code;
}

export interface Live { view: View | null; receivedAt: number; offline: boolean; lost: string | null; act: (a: Action) => void }

/** Keeps the phone in step with the room. Answers older than the newest one shown are ignored. */
export function useRoom(code: string, lang: Lang): Live {
  const [state, setState] = useState<Omit<Live, "act">>({ view: null, receivedAt: 0, offline: false, lost: null });
  const sent = useRef(0);
  const shown = useRef(0);

  const run = useCallback(async (action?: Action) => {
    const n = ++sent.current;
    try {
      const view = await call<View>(action ? "POST" : "GET", action ? `/${code}/act` : `/${code}`, savedSeat(code) ?? "", action, lang);
      if (n > shown.current) {
        shown.current = n;
        setState({ view, receivedAt: performance.now(), offline: false, lost: null });
      }
    } catch (e) {
      if (e instanceof ApiError && (e.message === "no_room" || e.message === "not_in_room")) setState((s) => ({ ...s, lost: e.message }));
      else setState((s) => ({ ...s, offline: true }));
    }
  }, [code, lang]);

  useEffect(() => {
    let stop = false;
    let timer = 0;
    const loop = async () => {
      await run();
      if (!stop) timer = window.setTimeout(loop, POLL_MS);
    };
    void loop();
    return () => { stop = true; clearTimeout(timer); };
  }, [run]);

  return { ...state, act: run };
}

/** Phones lie on the table while people talk, so the screen must not fall asleep. */
export function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    const hold = () => { if (document.visibilityState === "visible") navigator.wakeLock?.request("screen").then((l) => (lock = l), () => {}); };
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => { document.removeEventListener("visibilitychange", hold); void lock?.release(); };
  }, []);
}
