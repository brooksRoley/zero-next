import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The arena's bug (2026-12-25): a retired model came back as "200 OK" with an
// empty body, because streamText reports errors inside the stream and never
// throws. These run the real SDK against a fake provider, so they fail if the
// SDK changes how it reports trouble.
vi.mock("src/lib/ai-providers/usageLog", () => ({ logLlmUsage: vi.fn() }));

const sse = (...chunks: object[]) =>
  new Response([...chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`), "data: [DONE]\n\n"].join(""), {
    headers: { "content-type": "text/event-stream" },
  });
const said = (content: string | null, finish_reason: string | null = null) => ({
  id: "x", model: "m", choices: [{ index: 0, delta: { role: "assistant", content }, finish_reason }],
});
const refuse = (status: number) =>
  new Response(JSON.stringify({ error: { message: "secret provider detail", code: status } }), {
    status, headers: { "content-type": "application/json" },
  });

const calls: { url: string; auth: string | null }[] = [];
let answer: (url: string) => Response;
let ip = 0;

beforeEach(() => {
  calls.length = 0;
  vi.stubEnv("OPENROUTER_API_KEY", "server-key");
  vi.stubEnv("GROQ_API_KEY", "");
  vi.stubEnv("CEREBRAS_API_KEY", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (url: string | URL, init: RequestInit) => {
    calls.push({ url: String(url), auth: new Headers(init.headers).get("authorization") });
    return answer(String(url));
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function ask(modelId: string, key?: string) {
  const { default: handler } = await import("src/pages/api/tools/ai-gateway");
  const res: any = { code: 0, body: "", json_: null, destroyed: false };
  Object.assign(res, {
    status: (c: number) => ((res.code = c), res),
    json: (d: unknown) => ((res.json_ = d), res),
    writeHead: (c: number) => ((res.code = c), res),
    write: (t: string) => ((res.body += t), true),
    end: () => res, on: () => res, off: () => res,
    destroy: () => ((res.destroyed = true), res),
  });
  const headers = { "x-forwarded-for": `10.9.0.${++ip}`, ...(key ? { "x-provider-key": key } : {}) };
  await handler({ method: "POST", headers, body: { modelId, messages: [{ role: "user", content: "hi" }] } } as any, res);
  return res;
}

describe("the gateway tells the truth about failures", () => {
  it("streams an answer", async () => {
    answer = () => sse(said("Hel"), said("lo"), said(null, "stop"));
    expect(await ask("openrouter/nemotron-nano-omni")).toMatchObject({ code: 200, body: "Hello" });
  });

  it("a retired model is a 502 with a plain message, not an empty 200", async () => {
    answer = () => refuse(404);
    const res = await ask("openrouter/nemotron-nano-omni");
    expect(res.code).toBe(502);
    expect(res.json_.error).toMatch(/didn't answer/);
    expect(JSON.stringify(res.json_)).not.toContain("secret provider detail");
  });

  it("an answer with no text in it is a failure too", async () => {
    answer = () => sse(said(null, "stop"));
    expect((await ask("openrouter/nemotron-nano-omni")).code).toBe(502);
  });

  it("a rate limit says the model is busy", async () => {
    answer = () => refuse(429);
    const res = await ask("openrouter/nemotron-nano-omni");
    expect(res.code).toBe(429);
    expect(res.json_.error).toMatch(/busy/);
  }, 15_000);

  it("falls back to the same model elsewhere, and never sends one provider's key to another", async () => {
    vi.stubEnv("CEREBRAS_API_KEY", "cerebras-server-key");
    answer = (url) => (url.includes("groq") ? refuse(404) : sse(said("ok"), said(null, "stop")));
    expect(await ask("groq/gpt-oss-120b", "visitor-groq-key")).toMatchObject({ code: 200, body: "ok" });
    const elsewhere = calls.filter((c) => !c.url.includes("groq"));
    expect(elsewhere.map((c) => c.auth)).toEqual(["Bearer cerebras-server-key"]);
  });
});

describe("GET /api/tools/models", () => {
  async function list() {
    vi.resetModules();
    const { default: handler } = await import("src/pages/api/tools/models");
    let out: any;
    const res: any = { setHeader: () => res, status: () => res, json: (d: unknown) => ((out = d), res) };
    await handler({ method: "GET" } as any, res);
    return out as { live: string[]; ready: string[] };
  }

  it("drops models OpenRouter no longer lists, and marks which need the visitor's key", async () => {
    answer = () => Response.json({ data: [{ id: "openrouter/free" }] });
    const { live, ready } = await list();
    expect(ready).toEqual(["openrouter/free-router"]);
    expect(live).toContain("groq/gpt-oss-120b");
    expect(live).not.toContain("openrouter/glm-5.3");
  });

  it("falls back to our own list when OpenRouter's can't be read", async () => {
    answer = () => new Response("", { status: 500 });
    expect((await list()).ready.length).toBeGreaterThan(5);
  });
});

describe("the model registry", () => {
  it("has unique ids, a real default, and fallbacks that exist", async () => {
    const { AI_MODELS, DEFAULT_PROFILE_MODEL, getModelById } = await import("src/lib/ai-providers/models");
    expect(new Set(AI_MODELS.map((m) => m.id)).size).toBe(AI_MODELS.length);
    expect(getModelById(DEFAULT_PROFILE_MODEL)).toBeDefined();
    for (const m of AI_MODELS) for (const id of m.equivalentIds ?? []) expect(getModelById(id), id).toBeDefined();
  });
});
