import { useEffect, useMemo, useState } from "react";
import { AI_MODELS, type AIModel } from "src/lib/ai-providers/models";

type Keys = Partial<Record<AIModel["providerId"], string>>;
type Availability = { live: string[]; ready: string[] };

/** The models this visitor can use: the server's, plus those their own keys open. */
export function usableModels(data: Availability, keys: Keys): AIModel[] {
  return AI_MODELS.filter((m) => data.live.includes(m.id) && (data.ready.includes(m.id) || !!keys[m.providerId]));
}

/** `models` is null while the list loads. If it can't be loaded, OpenRouter's entries stand in. */
export function useAvailableModels(keys: Keys): AIModel[] | null {
  const [data, setData] = useState<Availability | null>(null);
  useEffect(() => {
    let on = true;
    fetch("/api/tools/models")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .catch(() => ({
        live: AI_MODELS.map((m) => m.id),
        ready: AI_MODELS.filter((m) => m.providerId === "openrouter").map((m) => m.id),
      }))
      .then((d: Availability) => on && setData(d));
    return () => {
      on = false;
    };
  }, []);
  return useMemo(() => (data ? usableModels(data, keys) : null), [data, keys]);
}
