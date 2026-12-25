export type AIModel = {
  id: string;
  providerId: "openrouter" | "groq" | "cerebras";
  providerModelId: string;
  displayName: string;
  contextLength: number;
  capabilities: ("chat" | "vision" | "code")[];
  free: boolean;
  equivalentIds?: string[];
};

// Free models come and go. This list was rebuilt on 2026-12-25 from each provider's
// own model list, after 21 of its 24 OpenRouter entries turned out to be retired.
// /api/tools/models drops anything OpenRouter no longer lists, so the next
// retirement hides a model instead of breaking the page.
export const AI_MODELS: AIModel[] = [
  // ── OpenRouter (free tier) ──
  {
    id: "openrouter/nemotron-nano-omni",
    providerId: "openrouter",
    providerModelId: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
    displayName: "NVIDIA Nemotron 3 Nano Omni 30B",
    contextLength: 256_000,
    capabilities: ["chat", "vision"],
    free: true,
  },
  {
    id: "openrouter/nemotron-3-ultra",
    providerId: "openrouter",
    providerModelId: "nvidia/nemotron-3-ultra-550b-a55b:free",
    displayName: "NVIDIA Nemotron 3 Ultra 550B",
    contextLength: 1_000_000,
    capabilities: ["chat"],
    free: true,
  },
  {
    id: "openrouter/nemotron-3.5-super-vl",
    providerId: "openrouter",
    providerModelId: "nvidia/nemotron-3.5-super-vl:free",
    displayName: "NVIDIA Nemotron 3.5 Super VL",
    contextLength: 1_000_000,
    capabilities: ["chat", "vision"],
    free: true,
  },
  {
    id: "openrouter/nemotron-3.5-lightning",
    providerId: "openrouter",
    providerModelId: "nvidia/nemotron-3.5-lightning:free",
    displayName: "NVIDIA Nemotron 3.5 Lightning",
    contextLength: 1_000_000,
    capabilities: ["chat"],
    free: true,
  },
  {
    id: "openrouter/glm-5.3",
    providerId: "openrouter",
    providerModelId: "z-ai/glm-5.3:free",
    displayName: "Z.ai GLM 5.3",
    contextLength: 1_048_576,
    capabilities: ["chat"],
    free: true,
  },
  {
    id: "openrouter/gemma-4-31b",
    providerId: "openrouter",
    providerModelId: "google/gemma-4-31b-it:free",
    displayName: "Google Gemma 4 31B",
    contextLength: 262_144,
    capabilities: ["chat", "vision"],
    free: true,
  },
  {
    id: "openrouter/gemma-4-26b",
    providerId: "openrouter",
    providerModelId: "google/gemma-4-26b-a4b-it:free",
    displayName: "Google Gemma 4 26B MoE",
    contextLength: 262_144,
    capabilities: ["chat", "vision"],
    free: true,
  },
  {
    id: "openrouter/intellect-4",
    providerId: "openrouter",
    providerModelId: "prime-intellect/intellect-4:free",
    displayName: "Prime Intellect INTELLECT-4",
    contextLength: 1_048_576,
    capabilities: ["chat"],
    free: true,
  },
  {
    id: "openrouter/flint-1.1",
    providerId: "openrouter",
    providerModelId: "recursive/flint-v1.1:free",
    displayName: "Recursive Flint 1.1",
    contextLength: 262_144,
    capabilities: ["chat"],
    free: true,
  },
  {
    id: "openrouter/particle-1",
    providerId: "openrouter",
    providerModelId: "particle-ai/particle-1:free",
    displayName: "Particle AI Particle-1",
    contextLength: 1_048_576,
    capabilities: ["chat", "vision"],
    free: true,
  },
  {
    id: "openrouter/lfm3-1.7b",
    providerId: "openrouter",
    providerModelId: "liquid/lfm-3-1.7b:free",
    displayName: "LiquidAI LFM3 1.7B",
    contextLength: 262_144,
    capabilities: ["chat"],
    free: true,
  },
  {
    id: "openrouter/free-router",
    providerId: "openrouter",
    providerModelId: "openrouter/free",
    displayName: "OpenRouter Free Router",
    contextLength: 200_000,
    capabilities: ["chat", "vision"],
    free: true,
  },

  // ── Groq (needs a visitor's own key unless GROQ_API_KEY is set) ──
  {
    id: "groq/gpt-oss-120b",
    providerId: "groq",
    providerModelId: "openai/gpt-oss-120b",
    displayName: "OpenAI GPT-OSS 120B",
    contextLength: 131_072,
    capabilities: ["chat"],
    free: true,
    equivalentIds: ["cerebras/gpt-oss-120b"],
  },
  {
    id: "groq/gpt-oss-20b",
    providerId: "groq",
    providerModelId: "openai/gpt-oss-20b",
    displayName: "OpenAI GPT-OSS 20B",
    contextLength: 131_072,
    capabilities: ["chat"],
    free: true,
  },
  {
    id: "groq/qwen3.8-27b",
    providerId: "groq",
    providerModelId: "qwen/qwen3.8-27b",
    displayName: "Qwen3.8 27B",
    contextLength: 131_072,
    capabilities: ["chat"],
    free: true,
    equivalentIds: ["cerebras/qwen3.8-27b"],
  },

  // ── Cerebras (same) ──
  {
    id: "cerebras/gpt-oss-120b",
    providerId: "cerebras",
    providerModelId: "gpt-oss-120b",
    displayName: "OpenAI GPT-OSS 120B",
    contextLength: 131_072,
    capabilities: ["chat"],
    free: true,
    equivalentIds: ["groq/gpt-oss-120b"],
  },
  {
    id: "cerebras/qwen3.8-27b",
    providerId: "cerebras",
    providerModelId: "qwen-3.8-27b",
    displayName: "Qwen3.8 27B",
    contextLength: 131_072,
    capabilities: ["chat"],
    free: true,
    equivalentIds: ["groq/qwen3.8-27b"],
  },
];

export const DEFAULT_PROFILE_MODEL = "openrouter/nemotron-nano-omni";

export function getModelById(id: string): AIModel | undefined {
  return AI_MODELS.find((m) => m.id === id);
}

export function getModelsByProvider(providerId: string): AIModel[] {
  return AI_MODELS.filter((m) => m.providerId === providerId);
}

export function getModelsGroupedByProvider(from: readonly AIModel[] = AI_MODELS): {
  providerId: string;
  providerName: string;
  models: AIModel[];
}[] {
  const groups: Map<string, { providerName: string; models: AIModel[] }> = new Map();
  for (const model of from) {
    if (!groups.has(model.providerId)) {
      const names: Record<string, string> = {
        openrouter: "OpenRouter",
        groq: "Groq",
        cerebras: "Cerebras",
      };
      groups.set(model.providerId, {
        providerName: names[model.providerId] || model.providerId,
        models: [],
      });
    }
    groups.get(model.providerId)!.models.push(model);
  }
  return Array.from(groups.entries()).map(([providerId, data]) => ({
    providerId,
    ...data,
  }));
}
