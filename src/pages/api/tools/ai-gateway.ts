import type { NextApiRequest, NextApiResponse } from "next";
import { streamText } from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { getModelById, type AIModel } from "src/lib/ai-providers/models";
import { getProvider, type Provider } from "src/lib/ai-providers/providers";
import { getFallbackModels } from "src/lib/ai-providers/fallback";
import { resolveKey } from "src/lib/ai-providers/keys";
import {
  sanitizeMessage,
  sanitizeAssistantMessage,
} from "src/lib/ai-providers/sanitize";
import { createRateLimiter } from "src/lib/rate-limit";
import { logLlmUsage } from "src/lib/ai-providers/usageLog";

const limiter = createRateLimiter(30, 60 * 60 * 1000); // 30 per hour

// Nothing bounded conversation length before, so a caller could pad each of
// their 30 hourly requests with fabricated history up to Next's 1MB body limit
// and have all of it forwarded to the provider as real context — billed to the
// server's key. 100 turns is far past any genuine Chat Sandbox session.
const MAX_MESSAGES = 100;

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

function createProviderClient(provider: Provider, apiKey: string) {
  if (provider.id === "openrouter") {
    return createOpenRouter({ apiKey });
  }
  return createOpenAICompatible({
    name: provider.id,
    baseURL: provider.baseUrl,
    apiKey,
  });
}

/** Vercel ends a function after about ten seconds unless it asks for longer. */
export const config = { maxDuration: 60 };

/** Long enough for a cold free model, and short enough for the fallback to have its turn too. */
const FIRST_TOKEN_MS = 25_000;

/**
 * Streams one model's answer, and says whether it produced any.
 *
 * streamText never throws: a retired model or a rate limit arrives as an `error`
 * part inside the stream. Piping it straight to the response sent "200 OK" with
 * an empty body, so the visitor saw a blank answer and the fallback below never
 * ran. So nothing is sent until the first piece of text exists.
 */
async function tryStream(
  model: AIModel,
  provider: Provider,
  apiKey: string,
  systemPrompt: string | undefined,
  messages: ChatMessage[],
  maxTokens: number,
  temperature: number,
  res: NextApiResponse
): Promise<{ ok: true } | { ok: false; rateLimited: boolean }> {
  const abort = new AbortController();
  const onClose = () => abort.abort();
  res.on("close", onClose);
  const timer = setTimeout(() => abort.abort(), FIRST_TOKEN_MS);
  let started = false;
  let failure: unknown = null;

  try {
    const result = streamText({
      model: createProviderClient(provider, apiKey)(model.providerModelId),
      system: systemPrompt,
      messages,
      maxOutputTokens: maxTokens,
      temperature,
      maxRetries: 1,
      abortSignal: abort.signal,
      onError: () => {}, // logged below, once, without the request body
      onFinish: ({ totalUsage }) =>
        logLlmUsage("ai-gateway", provider.id, model.id, {
          inputTokens: totalUsage.inputTokens,
          outputTokens: totalUsage.outputTokens,
        }),
    });
    for await (const part of result.fullStream) {
      if (part.type === "error") {
        failure = part.error;
        break;
      }
      if (part.type !== "text-delta" || !part.text) continue;
      if (!started) {
        started = true;
        clearTimeout(timer);
        res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      }
      res.write(part.text);
    }
  } catch (err: unknown) {
    failure = err;
  } finally {
    clearTimeout(timer);
    res.off("close", onClose);
  }

  if (failure || !started) {
    const status = statusOf(failure);
    const reason = failure instanceof Error ? failure.message : started ? "stream error" : "no text returned";
    console.error(`Gateway: ${model.id} failed${status ? ` (${status})` : ""}: ${reason}`);
    if (!started) return { ok: false, rateLimited: status === 429 };
    // Half an answer is already out. Cutting the connection is the only way left to say so.
    res.destroy();
    return { ok: true };
  }
  res.end();
  return { ok: true };
}

/** The provider's HTTP status, from the SDK's error or the one it gave up retrying. */
function statusOf(err: unknown): number | undefined {
  const e = err as { statusCode?: number; lastError?: { statusCode?: number } } | null;
  return e?.statusCode ?? e?.lastError?.statusCode;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const ip = limiter.getClientIp(req);
  if (limiter.isRateLimited(ip)) {
    return res.status(429).json({ error: "Too many requests. Please try again later." });
  }

  const { modelId, systemPrompt, messages, maxTokens, temperature } =
    req.body as {
      modelId: string;
      systemPrompt?: string;
      messages: ChatMessage[];
      maxTokens?: number;
      temperature?: number;
    };

  if (!modelId || !Array.isArray(messages) || messages.length === 0) {
    return res
      .status(400)
      .json({ error: "modelId and messages are required" });
  }

  const model = getModelById(modelId);
  if (!model) {
    return res.status(400).json({ error: `Unknown model: ${modelId}` });
  }

  const provider = getProvider(model.providerId);
  if (!provider) {
    return res.status(400).json({ error: `Unknown provider: ${model.providerId}` });
  }

  // Validate the whole message array before any of it reaches a provider.
  //
  // The ChatMessage type above declares `role: "user" | "assistant"`, but
  // `req.body` is raw parsed JSON and the destructure is a compile-time
  // assertion — nothing enforced that at runtime. The previous loop skipped
  // any message whose role wasn't "user", so a caller could send
  // `{role: "system", content: "..."}` and have it forwarded verbatim as a
  // real system message: no pattern check, no length cap. `role` is
  // caller-controlled, so "only sanitize user turns" was a boundary the caller
  // could step around simply by relabeling. The system prompt has exactly one
  // supported source — the `systemPrompt` field — so the fix is to enforce the
  // two roles the type already promises.
  if (messages.length > MAX_MESSAGES) {
    return res
      .status(400)
      .json({ error: `Too many messages (max ${MAX_MESSAGES})` });
  }
  for (const message of messages) {
    if (!message || typeof message !== "object") {
      return res.status(400).json({ error: "Each message must be an object" });
    }
    if (message.role !== "user" && message.role !== "assistant") {
      return res
        .status(400)
        .json({ error: 'Each message role must be "user" or "assistant"' });
    }
    // User turns get the full check; assistant turns are type-checked and
    // length-capped but skip the injection blocklist, which matches strings a
    // model legitimately emits. See sanitizeAssistantMessage.
    const check =
      message.role === "user"
        ? sanitizeMessage(message.content)
        : sanitizeAssistantMessage(message.content);
    if (!check.ok) {
      return res.status(400).json({ error: check.reason });
    }
    message.content = check.cleaned;
  }

  // Resolve API key (BYOK header > env)
  const byokHeader = req.headers["x-provider-key"] as string | undefined;
  const apiKey = resolveKey(model.providerId, byokHeader);
  if (!apiKey) {
    return res
      .status(401)
      .json({ error: `No API key available for ${provider.name}. Add one in the API Keys panel or set ${provider.envKey} on the server.` });
  }

  if (maxTokens !== undefined && !Number.isFinite(maxTokens)) {
    return res.status(400).json({ error: "maxTokens must be a number" });
  }
  if (temperature !== undefined && !Number.isFinite(temperature)) {
    return res.status(400).json({ error: "temperature must be a number" });
  }
  const maxTok = Math.min(Math.max(maxTokens ?? 2000, 1), 4096);
  const temp = Math.min(Math.max(temperature ?? 0.8, 0), 2);

  const first = await tryStream(model, provider, apiKey, systemPrompt, messages, maxTok, temp, res);
  if (first.ok || res.destroyed) return;

  // The same model on another provider. A visitor's own key belongs to the
  // provider they chose, so only the server's keys are used here.
  for (const fbModel of getFallbackModels(modelId, [model.providerId])) {
    const fbProvider = getProvider(fbModel.providerId);
    const fbKey = resolveKey(fbModel.providerId);
    if (!fbProvider || !fbKey) continue;
    const next = await tryStream(fbModel, fbProvider, fbKey, systemPrompt, messages, maxTok, temp, res);
    if (next.ok || res.destroyed) return;
  }

  return first.rateLimited
    ? res.status(429).json({ error: `${model.displayName} is busy right now. Try another model, or wait a minute.` })
    : res.status(502).json({ error: `${model.displayName} didn't answer. Try another model.` });
}
