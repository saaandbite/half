export interface LlmRequest {
  purpose: string;
  system: string;
  user: string;
  schemaName: string;
  schema: object;
  effort: "low" | "medium" | "high";
  /** Reserved against the per-minute limit up front, so keep it close to what is needed. */
  maxTokens: number;
}
export interface Llm { json(req: LlmRequest): Promise<unknown> }

/** The answer did not fit: callers should retry with a smaller batch. */
export class TooLargeError extends Error {}
/** The quota will not recover soon (usually the daily limit). */
export class QuotaError extends Error {}

export interface Usage { purpose: string; model: string; input: number; cached: number; output: number; ms: number }

export interface ProviderConfig { name: string; url: string; apiKey: string; model: string }

export function providersFromEnv(env: NodeJS.ProcessEnv = process.env): ProviderConfig[] {
  const list: ProviderConfig[] = [];
  if (env.GROQ_API_KEY)
    list.push({ name: "groq", url: "https://api.groq.com/openai/v1/chat/completions", apiKey: env.GROQ_API_KEY, model: env.GROQ_MODEL ?? "openai/gpt-oss-120b" });
  if (env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN)
    list.push({ name: "cloudflare", url: `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/v1/chat/completions`, apiKey: env.CLOUDFLARE_API_TOKEN, model: "@cf/openai/gpt-oss-120b" });
  return list;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class ChatLlm implements Llm {
  readonly usage: Usage[] = [];
  readonly limits: Record<string, string> = {};
  waitedMs = 0;
  private config: ProviderConfig;
  private maxWaitSeconds: number;
  constructor(config: ProviderConfig, maxWaitSeconds = 90) {
    this.config = config;
    this.maxWaitSeconds = maxWaitSeconds;
  }

  async json(req: LlmRequest): Promise<unknown> {
    const { name, url, apiKey, model } = this.config;
    const gptOss = model.includes("gpt-oss");
    for (let attempt = 1; ; attempt++) {
      const start = Date.now();
      let res: Response;
      try {
        res = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(120_000),
          body: JSON.stringify({
            model,
            // The fixed instructions come first so the provider can cache them.
            messages: [{ role: "system", content: req.system }, { role: "user", content: req.user }],
            // Only the gpt-oss models take effort levels and strict schemas.
            ...(gptOss ? { reasoning_effort: req.effort } : { reasoning_format: "hidden" }),
            max_completion_tokens: req.maxTokens,
            response_format: { type: "json_schema", json_schema: { name: req.schemaName, strict: gptOss, schema: req.schema } },
          }),
        });
      } catch (e) {
        if (attempt >= 4) throw e;
        await this.wait(2 ** attempt);
        continue;
      }
      for (const [k, v] of res.headers) if (k.startsWith("x-ratelimit")) this.limits[k] = v;
      if (!res.ok) {
        const body = await res.text();
        if (res.status === 413) throw new TooLargeError(body.slice(0, 300));
        if (res.status === 429) {
          const after = Number(res.headers.get("retry-after") ?? 15);
          if (after > this.maxWaitSeconds || attempt >= 8) throw new QuotaError(`${name}: ${body.slice(0, 300)}`);
          await this.wait(after + 1);
          continue;
        }
        // Groq answers this when the output does not fit the schema, most often because
        // reasoning used up the token limit. Repeating it as is only burns quota.
        if (body.includes("json_validate_failed")) throw new TooLargeError(body.slice(0, 300));
        if (res.status >= 500 && attempt < 4) {
          await this.wait(attempt);
          continue;
        }
        throw new Error(`${name} answered ${res.status}: ${body.slice(0, 500)}`);
      }
      const data = (await res.json()) as any;
      const u = data.usage ?? {};
      this.usage.push({ purpose: req.purpose, model, input: u.prompt_tokens ?? 0, cached: u.prompt_tokens_details?.cached_tokens ?? 0, output: u.completion_tokens ?? 0, ms: Date.now() - start });
      const choice = data.choices?.[0];
      if (choice?.finish_reason === "length") throw new TooLargeError("The answer was cut off.");
      try {
        return JSON.parse(choice?.message?.content ?? "");
      } catch {
        if (attempt >= 3) throw new Error(`${name} did not return JSON.`);
      }
    }
  }

  private async wait(seconds: number) {
    this.waitedMs += seconds * 1000;
    await sleep(seconds * 1000);
  }
}

/** Moves to the next provider once the current one runs out of quota. */
export class FallbackLlm implements Llm {
  private rest: Llm[];
  constructor(llms: Llm[]) {
    if (!llms.length) throw new Error("No AI provider is configured. See .env.example.");
    this.rest = [...llms];
  }
  async json(req: LlmRequest): Promise<unknown> {
    for (;;) {
      const current = this.rest[0]!;
      try {
        return await current.json(req);
      } catch (e) {
        if (!(e instanceof QuotaError) || this.rest.length === 1) throw e;
        if (this.rest[0] === current) this.rest.shift();
      }
    }
  }
}
