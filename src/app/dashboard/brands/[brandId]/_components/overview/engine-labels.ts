import type { EngineId } from "@/lib/ai/types";

export const ENGINE_LABELS: Record<EngineId, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  gemini: "Gemini",
  perplexity: "Perplexity",
  google_aio: "Google AIO",
};

export const ENGINE_COLORS: Record<EngineId, string> = {
  openai: "#10a37f",
  anthropic: "#c97b5a",
  gemini: "#4285f4",
  perplexity: "#20808d",
  google_aio: "#ea4335",
};
