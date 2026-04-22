// Core scan workflow. Data flow:
//   scan/requested event
//     → Step 1: load entities, quota check, create scans row
//     → Step 2: build (prompt × engine) pairs
//     → Step 3: fan-out — cache check → engine call → Storage upload
//     → Step 4: extract structured data in batches of 10
//     → Step 5: finalise scans row, update workspace usage counter
//     → Step 6: send scan/completed event

import { eq, sql } from "drizzle-orm";
import { NonRetriableError } from "inngest";
import { dbAdmin } from "@/db/client";
import {
  brands,
  competitors,
  prompts,
  scanResults,
  scans,
  workspaceMembers,
  workspaces,
} from "@/db/schema";
import { type EngineId, type EngineResponse } from "@/lib/ai/types";
import { ENGINE_REGISTRY, ACTIVE_ENGINES } from "@/lib/ai/engines/index";
import { extractBatch } from "@/lib/ai/extractor";
import { scanCacheKey, getCachedScan, setCachedScan } from "@/lib/cache";
import { PLAN_LIMITS } from "@/lib/plans";
import { uploadRawResponse, getRawResponse } from "@/lib/storage";
import { inngest } from "../client";

export const runScan = inngest.createFunction(
  {
    id: "run-scan",
    triggers: [{ event: "scan/requested" }],
    // Only 2 concurrent scans per workspace to limit API spend.
    concurrency: { key: "event.data.workspaceId", limit: 2 },
    retries: 3,
  },
  async ({ event, step }) => {
    const { workspaceId, brandId, triggeredBy } = event.data;

    // ── Step 1: Load entities, quota check, create scans row ─────────────────

    const setupResult = await step.run("setup-and-quota", async () => {
      // Load workspace membership and plan
      const [membership] = await dbAdmin
        .select({
          planTier: workspaces.planTier,
          usage: workspaces.usage,
        })
        .from(workspaceMembers)
        .innerJoin(
          workspaces,
          eq(workspaceMembers.workspaceId, workspaces.id)
        )
        .where(eq(workspaces.id, workspaceId));

      if (!membership) {
        throw new NonRetriableError("Workspace not found");
      }

      const planTier = membership.planTier;
      const usage = membership.usage as {
        scansThisPeriod: number;
        periodStart: string | null;
      };
      const scanLimit = PLAN_LIMITS[planTier].scansPerMonth;

      if (usage.scansThisPeriod >= scanLimit) {
        throw new NonRetriableError(
          `Scan quota exceeded: ${usage.scansThisPeriod}/${scanLimit} this period`
        );
      }

      // Load brand
      const [brand] = await dbAdmin
        .select()
        .from(brands)
        .where(eq(brands.id, brandId));
      if (!brand) throw new NonRetriableError("Brand not found");

      // Load active prompts for this brand
      const promptList = await dbAdmin
        .select()
        .from(prompts)
        .where(eq(prompts.brandId, brandId) && eq(prompts.isActive, true));

      if (promptList.length === 0) {
        throw new NonRetriableError("No active prompts for this brand");
      }

      // Load competitors for extraction context
      const competitorList = await dbAdmin
        .select()
        .from(competitors)
        .where(eq(competitors.brandId, brandId));

      // Create the scans row — status=running so the UI can show progress.
      const [scan] = await dbAdmin
        .insert(scans)
        .values({
          workspaceId,
          brandId,
          triggeredBy,
          status: "running",
          engineCount: PLAN_LIMITS[planTier].engines,
          promptCount: promptList.length,
        })
        .returning();

      return {
        scanId: scan.id,
        planTier,
        brand: { id: brand.id, name: brand.name, domain: brand.domain },
        prompts: promptList.map((p) => ({
          id: p.id,
          text: p.text,
          normalizedHash: p.normalizedHash,
        })),
        competitors: competitorList.map((c) => c.name),
      };
    });

    // ── Step 2: Build (prompt × engine) work pairs ────────────────────────────

    // Restrict to engines allowed by the plan tier.
    const allowedEngineCount =
      PLAN_LIMITS[setupResult.planTier].engines;
    const enginesForPlan = ACTIVE_ENGINES.slice(0, allowedEngineCount);

    type WorkPair = {
      promptId: string;
      promptText: string;
      promptHash: string;
      engine: EngineId;
    };

    const pairs: WorkPair[] = [];
    for (const p of setupResult.prompts) {
      for (const engine of enginesForPlan) {
        pairs.push({
          promptId: p.id,
          promptText: p.text,
          promptHash: p.normalizedHash,
          engine,
        });
      }
    }

    // ── Step 3: Fan-out — cache check → engine call → Storage upload ──────────

    type PairResult = {
      promptId: string;
      engine: EngineId;
      engineResponse: EngineResponse;
      storageKey: string;
      cacheHit: boolean;
      costUsd: number;
      latencyMs: number;
    };

    const pairResults: PairResult[] = await Promise.all(
      pairs.map((pair) =>
        step.run(
          `query-${pair.engine}-${pair.promptId}`,
          async (): Promise<PairResult> => {
            const today = new Date();
            const cacheKey = scanCacheKey(pair.engine, pair.promptHash, today);

            // Check cache first — saves cost and latency for repeated prompts.
            const cachedPath = await getCachedScan(cacheKey);
            if (cachedPath) {
              const raw = (await getRawResponse(cachedPath)) as EngineResponse;
              return {
                promptId: pair.promptId,
                engine: pair.engine,
                engineResponse: raw,
                storageKey: cachedPath,
                cacheHit: true,
                costUsd: 0,
                latencyMs: 0,
              };
            }

            // Cache miss — call the engine with a 30s timeout.
            const adapter = ENGINE_REGISTRY[pair.engine];
            const engineResponse = await adapter.query(
              pair.promptText,
              AbortSignal.timeout(30_000)
            );

            // Persist raw response to Storage before returning so it's safe
            // even if this step is retried.
            const storageKey = await uploadRawResponse(
              setupResult.scanId,
              pair.engine,
              pair.promptId,
              engineResponse.raw
            );

            // Populate cache so subsequent runs today are free.
            await setCachedScan(cacheKey, storageKey);

            return {
              promptId: pair.promptId,
              engine: pair.engine,
              engineResponse,
              storageKey,
              cacheHit: false,
              costUsd: engineResponse.costUsd,
              latencyMs: engineResponse.latencyMs,
            };
          }
        )
      )
    );

    // ── Step 4: Extract structured data and persist scan_results rows ─────────

    await step.run("extract-and-persist", async () => {
      // Slice into batches of 10 (extractor limit).
      const BATCH_SIZE = 10;
      const allRows: (typeof scanResults.$inferInsert)[] = [];

      for (let i = 0; i < pairResults.length; i += BATCH_SIZE) {
        const batch = pairResults.slice(i, i + BATCH_SIZE);

        const extractInputs = batch.map((r) => ({
          engineResponse: r.engineResponse,
          brandName: setupResult.brand.name,
          brandDomain: setupResult.brand.domain,
          competitorNames: setupResult.competitors,
        }));

        const extractions = await extractBatch(extractInputs);

        for (let j = 0; j < batch.length; j++) {
          const r = batch[j];
          const ex = extractions[j];

          allRows.push({
            scanId: setupResult.scanId,
            workspaceId,
            promptId: r.promptId,
            engine: r.engine,
            rawResponseStorageKey: r.storageKey,
            extracted: {
              brandMentioned: ex.brandMentioned,
              mentionPosition: ex.mentionPosition,
              sentiment: ex.sentiment,
              competitorsMentioned: ex.competitorsMentioned,
              citations: ex.citations,
            },
            latencyMs: r.latencyMs,
            costUsd: String(r.costUsd.toFixed(6)),
            cacheHit: r.cacheHit,
            runAt: new Date(),
          });
        }
      }

      // Bulk insert all scan_results in one query.
      if (allRows.length > 0) {
        await dbAdmin.insert(scanResults).values(allRows);
      }
    });

    // ── Step 5: Finalise scans row and increment workspace usage counter ───────

    const totalCost = pairResults.reduce((sum, r) => sum + r.costUsd, 0);

    await step.run("finalize", async () => {
      // Mark scan completed.
      await dbAdmin
        .update(scans)
        .set({
          status: "completed",
          completedAt: new Date(),
          costUsd: String(totalCost.toFixed(6)),
        })
        .where(eq(scans.id, setupResult.scanId));

      // Increment scansThisPeriod atomically via jsonb_set so concurrent
      // updates don't clobber each other.
      await dbAdmin
        .update(workspaces)
        .set({
          usage: sql`jsonb_set(
            usage,
            '{scansThisPeriod}',
            ((COALESCE((usage->>'scansThisPeriod')::int, 0) + 1)::text)::jsonb
          )`,
        })
        .where(eq(workspaces.id, workspaceId));
    });

    // ── Step 6: Notify downstream consumers ──────────────────────────────────

    await step.sendEvent("notify-completed", {
      name: "scan/completed",
      data: {
        scanId: setupResult.scanId,
        workspaceId,
        brandId,
        resultCount: pairResults.length,
        costUsd: totalCost,
      },
    });

    return { scanId: setupResult.scanId, resultCount: pairResults.length };
  }
);
