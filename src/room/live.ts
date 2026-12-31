export interface Live {
  /** What a phone needs to listen. The publishable key is made to be public. */
  client: { url: string; key: string };
  /** Tells both phones to fetch again. Carries no room data, since anyone with the code could listen. */
  ping(code: string): Promise<void>;
}

export function supabaseLive(url: string, secretKey: string, publishableKey: string): Live {
  const base = url.replace(/\/+$/, "");
  return {
    client: { url: base, key: publishableKey },
    async ping(code) {
      try {
        const res = await fetch(`${base}/realtime/v1/api/broadcast`, {
          method: "POST",
          headers: { apikey: secretKey, "content-type": "application/json" },
          body: JSON.stringify({ messages: [{ topic: `room-${code}`, event: "change", payload: {}, private: false }] }),
          signal: AbortSignal.timeout(1500),
        });
        if (!res.ok) console.error(`Broadcast answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
      } catch (e) {
        // Phones still ask every few seconds, so a lost ping only costs time.
        console.error("Broadcast failed:", e);
      }
    },
  };
}
