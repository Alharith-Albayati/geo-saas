// Structured extraction using Gemini 2.5 Flash-Lite with JSON schema output.
// Takes up to 10 engine responses per call and returns one result per input.

import {
  GoogleGenerativeAI,
  SchemaType,
} from "@google/generative-ai";
import { z } from "zod";
import type { EngineResponse } from "./types";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

// ─── Zod schema (runtime validation after model parse) ─────────────────────────

export const ExtractionResultSchema = z.object({
  brandMentioned: z.boolean(),
  /** Position 1–10 where 1 = first mention, null if not mentioned. */
  mentionPosition: z.number().nullable(),
  citations: z.array(z.string()),
  sentiment: z.enum(["positive", "neutral", "negative"]),
  competitorsMentioned: z.array(z.string()),
});

export type ExtractionResult = z.infer<typeof ExtractionResultSchema>;

// JSON schema passed to Gemini for structured output enforcement.
const RESPONSE_SCHEMA = {
  type: SchemaType.ARRAY,
  items: {
    type: SchemaType.OBJECT,
    properties: {
      brandMentioned: { type: SchemaType.BOOLEAN },
      mentionPosition: { type: SchemaType.NUMBER, nullable: true },
      citations: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
      sentiment: {
        type: SchemaType.STRING,
        enum: ["positive", "neutral", "negative"],
      },
      competitorsMentioned: {
        type: SchemaType.ARRAY,
        items: { type: SchemaType.STRING },
      },
    },
    required: [
      "brandMentioned",
      "mentionPosition",
      "citations",
      "sentiment",
      "competitorsMentioned",
    ],
  },
};

interface ExtractInput {
  engineResponse: EngineResponse;
  brandName: string;
  brandDomain: string;
  competitorNames: string[];
}

/**
 * Extract structured data from a batch of up to 10 engine responses.
 * Returns one ExtractionResult per input in the same order.
 * Throws if the model returns a different count than the input.
 */
export async function extractBatch(
  inputs: ExtractInput[]
): Promise<ExtractionResult[]> {
  if (inputs.length === 0) return [];
  if (inputs.length > 10) {
    throw new Error("extractBatch: maximum batch size is 10");
  }

  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash-lite",
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA as Parameters<typeof genAI.getGenerativeModel>[0]["generationConfig"] extends object
        ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
          any
        : never,
    },
  });

  // Build a structured prompt describing all items in the batch so the model
  // returns one JSON object per item in order.
  const brandCtx = `Brand: "${inputs[0].brandName}" (domain: ${inputs[0].brandDomain})`;
  const compCtx =
    inputs[0].competitorNames.length > 0
      ? `Competitors to watch: ${inputs[0].competitorNames.map((c) => `"${c}"`).join(", ")}`
      : "No known competitors.";

  const items = inputs
    .map(
      (inp, i) =>
        `--- Response ${i + 1} (engine: ${inp.engineResponse.engine}) ---\n${inp.engineResponse.text}`
    )
    .join("\n\n");

  const systemPrompt = `You are an AI visibility analyst. For each engine response below, extract a JSON object with:
- brandMentioned (bool): is the brand name or domain explicitly referenced?
- mentionPosition (int|null): which mention number is it (1=first)? null if not mentioned.
- citations (string[]): URLs already present in the response text.
- sentiment ("positive"|"neutral"|"negative"): sentiment toward the brand if mentioned, else "neutral".
- competitorsMentioned (string[]): which competitor names from the list appear?

${brandCtx}
${compCtx}

Return a JSON array with exactly ${inputs.length} objects, one per response, in order.

${items}`;

  const result = await model.generateContent(systemPrompt);
  const raw = result.response.text();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let parsed: any[];
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`extractBatch: model returned invalid JSON: ${raw.slice(0, 200)}`);
  }

  if (!Array.isArray(parsed) || parsed.length !== inputs.length) {
    throw new Error(
      `extractBatch: expected ${inputs.length} results, got ${Array.isArray(parsed) ? parsed.length : "non-array"}`
    );
  }

  // Validate each item with zod for runtime type safety.
  return parsed.map((item, i) => {
    const result = ExtractionResultSchema.safeParse(item);
    if (!result.success) {
      throw new Error(
        `extractBatch: item ${i} failed validation: ${result.error.message}`
      );
    }
    return result.data;
  });
}
