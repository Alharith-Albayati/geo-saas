// Google Gemini 2.5 Flash with Google Search Retrieval (grounding).
// Citations come from groundingMetadata.groundingChunks in the response.

import { GoogleGenerativeAI } from "@google/generative-ai";
import type { EngineAdapter, EngineResponse } from "../types";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

// Gemini 2.5 Flash pricing: input $0.15/1M, output $0.60/1M (non-thinking)
const COST_INPUT_PER_M = 0.15;
const COST_OUTPUT_PER_M = 0.6;

export const geminiAdapter: EngineAdapter = {
  id: "gemini",

  async query(prompt: string, signal?: AbortSignal): Promise<EngineResponse> {
    const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash",
      // Enable Google Search grounding so the model cites real web results.
      tools: [{ googleSearchRetrieval: {} }],
    });

    const start = Date.now();

    // AbortSignal is not yet exposed by the SDK; wrap in a race instead.
    const timeout = signal ?? AbortSignal.timeout(30_000);
    const abortPromise = new Promise<never>((_, reject) => {
      timeout.addEventListener("abort", () =>
        reject(new Error("Gemini request timed out"))
      );
    });

    const result = await Promise.race([
      model.generateContent(prompt),
      abortPromise,
    ]);

    const latencyMs = Date.now() - start;

    const candidate = result.response.candidates?.[0];
    const text =
      candidate?.content.parts.map((p) => p.text ?? "").join("") ?? "";

    // groundingMetadata contains web chunks with URI + title pairs.
    const chunks =
      (
        candidate?.groundingMetadata as
          | { groundingChunks?: { web?: { uri: string } }[] }
          | undefined
      )?.groundingChunks ?? [];
    const citations = chunks
      .map((c) => c.web?.uri)
      .filter((u): u is string => Boolean(u));

    const usageMeta = result.response.usageMetadata ?? {
      promptTokenCount: 0,
      candidatesTokenCount: 0,
    };
    const costUsd =
      ((usageMeta.promptTokenCount ?? 0) / 1_000_000) * COST_INPUT_PER_M +
      ((usageMeta.candidatesTokenCount ?? 0) / 1_000_000) * COST_OUTPUT_PER_M;

    return {
      engine: "gemini",
      prompt,
      text: text.trim(),
      citations: [...new Set(citations)],
      raw: result.response,
      latencyMs,
      costUsd,
    };
  },
};
