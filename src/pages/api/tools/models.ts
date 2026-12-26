import type { NextApiRequest, NextApiResponse } from "next";
import { AI_MODELS } from "src/lib/ai-providers/models";
import { resolveKey } from "src/lib/ai-providers/keys";

// Which models can answer right now, for the Model Arena and Chat Sandbox pickers.
// `live` is every model its provider still offers; `ready` is the part of it that
// works without the visitor's own key. OpenRouter publishes its list without a key;
// the others don't, so their entries are taken from models.ts as they are.

const LIST_URL = "https://openrouter.ai/api/v1/models";
const TTL_MS = 60 * 60 * 1000;
let cache: { ids: Set<string>; at: number } | null = null;

async function openRouterIds(): Promise<Set<string> | null> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.ids;
  try {
    const r = await fetch(LIST_URL, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error(`status ${r.status}`);
    const { data } = (await r.json()) as { data?: { id?: string }[] };
    if (!Array.isArray(data) || data.length === 0) throw new Error("empty list");
    cache = { ids: new Set(data.map((m) => String(m.id))), at: Date.now() };
  } catch (err: unknown) {
    console.error("Model list:", err instanceof Error ? err.message : "failed");
  }
  return cache?.ids ?? null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const listed = await openRouterIds();
  // Without the list, trust the registry: the gateway still reports a dead model.
  const live = AI_MODELS.filter((m) => m.providerId !== "openrouter" || !listed || listed.has(m.providerModelId));
  res.setHeader("Cache-Control", listed ? "public, s-maxage=3600, stale-while-revalidate=86400" : "no-store");
  return res.status(200).json({
    live: live.map((m) => m.id),
    ready: live.filter((m) => resolveKey(m.providerId)).map((m) => m.id),
  });
}
