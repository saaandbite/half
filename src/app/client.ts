import { RealtimeClient } from "@supabase/realtime-js";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "../lang.ts";
import type { Action, View } from "../room/room.ts";

/** Without live updates the phone asks often; with them, only to show it is still there. */
const POLL_MS = 800;
const POLL_LIVE_MS = 2500;
/** Set when this page is one of the two phones on the "both phones here" screen. */
export const frame = new URLSearchParams(location.search).get("as");
const seatKey = (code: string, as = frame) => `half:${code}${as ? `:${as}` : ""}`;

export class ApiError extends Error {}

async function call<T>(method: string, path: string, token = "", body?: unknown, lang: Lang = "en"): Promise<T> {
  const res = await fetch(`/api/rooms${path}`, { method, headers: { "x-seat": token, "x-lang": lang }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(8000) });
  const data = await res.json().catch(() => ({ error: "server" }));
  if (!res.ok) throw new ApiError(data.error);
  return data;
}

export const savedSeat = (code: string) => localStorage.getItem(seatKey(code));
export const forgetSeat = (code: string) => localStorage.removeItem(seatKey(code));

export async function enter(name: string, lang: Lang, code?: string, as = frame): Promise<string> {
  const r = await call<{ code: string; token: string }>("POST", code ? `/${code}/join` : "", "", { name }, lang);
  localStorage.setItem(seatKey(r.code, as), r.token);
  return r.code;
}

export interface Live { view: View | null; receivedAt: number; offline: boolean; lost: string | null; act: (a: Action) => void }

const jobKey = (code: string) => `half:${code}:job`;

/** Whether this server can write questions from notes. */
export const canUseNotes = () => fetch("/api/live").then((r) => r.json()).then((d) => d.notes === true, () => false);

export async function enterWithNotes(name: string, lang: Lang, text: string, topic: string): Promise<string> {
  const res = await fetch("/api/make", { method: "POST", headers: { "x-lang": lang }, body: JSON.stringify({ name, text, topic }), signal: AbortSignal.timeout(20_000) });
  const d = await res.json().catch(() => ({ error: "server" }));
  if (!res.ok) throw new ApiError(d.error);
  localStorage.setItem(seatKey(d.code), d.token);
  localStorage.setItem(jobKey(d.code), d.job);
  return d.code;
}

/** The phone that brought the notes drives the work, one AI call at a time, until the questions are ready. */
export function useMaking(code: string, active: boolean) {
  useEffect(() => {
    const job = localStorage.getItem(jobKey(code));
    if (!active || !job) return;
    let stop = false;
    void (async () => {
      while (!stop) {
        let wait = 5;
        try {
          const res = await fetch(`/api/make/${job}/step`, { method: "POST", headers: { "x-seat": savedSeat(code) ?? "" } });
          const d = await res.json();
          if (d.done || res.status === 403 || res.status === 404) return localStorage.removeItem(jobKey(code));
          if (res.ok) wait = d.wait;
        } catch { /* offline: try again shortly */ }
        await new Promise((r) => setTimeout(r, wait * 1000 + 200));
      }
    })();
    return () => { stop = true; };
  }, [code, active]);
}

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

  const live = useRef(false);
  useEffect(() => {
    let stop = false;
    let timer = 0;
    const loop = async () => {
      await run();
      if (!stop) timer = window.setTimeout(loop, live.current ? POLL_LIVE_MS : POLL_MS);
    };
    void loop();
    return () => { stop = true; clearTimeout(timer); };
  }, [run]);

  // The server only announces "something changed"; the phone then fetches its own view.
  useEffect(() => {
    let client: RealtimeClient | undefined;
    let stop = false;
    void (async () => {
      const { url, key } = (await fetch("/api/live").then((r) => r.json()).catch(() => ({}))) as { url?: string; key?: string };
      if (stop || !url || !key) return;
      client = new RealtimeClient(`${url.replace(/^http/, "ws")}/realtime/v1`, { params: { apikey: key } });
      client.channel(`room-${code}`).on("broadcast", { event: "change" }, () => void run()).subscribe((status) => { live.current = status === "SUBSCRIBED"; });
    })();
    return () => { stop = true; live.current = false; void client?.disconnect(); };
  }, [code, run]);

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
