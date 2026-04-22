import type { EngineAdapter, EngineId } from "../types";
import { anthropicAdapter } from "./anthropic";
import { geminiAdapter } from "./gemini";
import { googleAioAdapter } from "./google-aio";
import { openaiAdapter } from "./openai";
import { perplexityAdapter } from "./perplexity";

// Registry of all engine adapters keyed by EngineId.
export const ENGINE_REGISTRY: Record<EngineId, EngineAdapter> = {
  openai: openaiAdapter,
  anthropic: anthropicAdapter,
  gemini: geminiAdapter,
  perplexity: perplexityAdapter,
  google_aio: googleAioAdapter,
};

// Engines that are live and callable (google_aio is Phase 7).
export const ACTIVE_ENGINES: EngineId[] = [
  "openai",
  "anthropic",
  "gemini",
  "perplexity",
];
