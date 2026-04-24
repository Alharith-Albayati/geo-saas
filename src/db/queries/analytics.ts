import { and, eq, gte, lte, sql } from "drizzle-orm";
import { dbAdmin } from "@/db/client";
import { competitors, scanResults, scans } from "@/db/schema";
import type { EngineId } from "@/lib/ai/types";

export interface DateRange {
  from: Date;
  to: Date;
}

export interface ShareOfVoiceByEngine {
  engine: EngineId;
  total: number;
  mentioned: number;
  rate: number;
}

export interface DailyShareOfVoice {
  day: string;
  engine: EngineId;
  total: number;
  mentioned: number;
  rate: number;
}

export interface CompetitorComparisonRow {
  competitorId: string;
  competitorName: string;
  competitorRate: number;
  brandRate: number;
  total: number;
}

export interface TopCitation {
  url: string;
  count: number;
}

function scopeFilter(workspaceId: string, brandId: string, range: DateRange) {
  return and(
    eq(scanResults.workspaceId, workspaceId),
    eq(scans.brandId, brandId),
    gte(scanResults.runAt, range.from),
    lte(scanResults.runAt, range.to)
  );
}

export async function shareOfVoiceByEngine(
  workspaceId: string,
  brandId: string,
  range: DateRange
): Promise<ShareOfVoiceByEngine[]> {
  const rows = await dbAdmin
    .select({
      engine: scanResults.engine,
      total: sql<number>`count(*)::int`,
      mentioned: sql<number>`count(*) filter (where (${scanResults.extracted}->>'brandMentioned')::boolean = true)::int`,
    })
    .from(scanResults)
    .innerJoin(scans, eq(scans.id, scanResults.scanId))
    .where(scopeFilter(workspaceId, brandId, range))
    .groupBy(scanResults.engine);

  return rows.map((r) => ({
    engine: r.engine as EngineId,
    total: r.total,
    mentioned: r.mentioned,
    rate: r.total > 0 ? r.mentioned / r.total : 0,
  }));
}

export async function dailyShareOfVoice(
  workspaceId: string,
  brandId: string,
  range: DateRange
): Promise<DailyShareOfVoice[]> {
  const rows = await dbAdmin
    .select({
      day: sql<string>`to_char(date_trunc('day', ${scanResults.runAt}), 'YYYY-MM-DD')`,
      engine: scanResults.engine,
      total: sql<number>`count(*)::int`,
      mentioned: sql<number>`count(*) filter (where (${scanResults.extracted}->>'brandMentioned')::boolean = true)::int`,
    })
    .from(scanResults)
    .innerJoin(scans, eq(scans.id, scanResults.scanId))
    .where(scopeFilter(workspaceId, brandId, range))
    .groupBy(sql`date_trunc('day', ${scanResults.runAt})`, scanResults.engine)
    .orderBy(sql`date_trunc('day', ${scanResults.runAt})`);

  return rows.map((r) => ({
    day: r.day,
    engine: r.engine as EngineId,
    total: r.total,
    mentioned: r.mentioned,
    rate: r.total > 0 ? r.mentioned / r.total : 0,
  }));
}

async function totalsFor(workspaceId: string, brandId: string, range: DateRange) {
  const [row] = await dbAdmin
    .select({
      total: sql<number>`count(*)::int`,
      brandMentioned: sql<number>`count(*) filter (where (${scanResults.extracted}->>'brandMentioned')::boolean = true)::int`,
    })
    .from(scanResults)
    .innerJoin(scans, eq(scans.id, scanResults.scanId))
    .where(scopeFilter(workspaceId, brandId, range));
  return { total: row?.total ?? 0, brandMentioned: row?.brandMentioned ?? 0 };
}

async function competitorMentionCount(
  workspaceId: string,
  brandId: string,
  range: DateRange,
  names: string[]
): Promise<number> {
  const [row] = await dbAdmin
    .select({
      mentioned: sql<number>`count(*) filter (where exists (
        select 1 from jsonb_array_elements_text(coalesce(${scanResults.extracted}->'competitorsMentioned', '[]'::jsonb)) as n
        where n = any(${names})
      ))::int`,
    })
    .from(scanResults)
    .innerJoin(scans, eq(scans.id, scanResults.scanId))
    .where(scopeFilter(workspaceId, brandId, range));
  return row?.mentioned ?? 0;
}

export async function competitorComparison(
  workspaceId: string,
  brandId: string,
  range: DateRange
): Promise<CompetitorComparisonRow[]> {
  const [comps, totals] = await Promise.all([
    dbAdmin.select().from(competitors).where(eq(competitors.brandId, brandId)),
    totalsFor(workspaceId, brandId, range),
  ]);
  const brandRate = totals.total > 0 ? totals.brandMentioned / totals.total : 0;

  return Promise.all(
    comps.map(async (c) => {
      const mentioned = await competitorMentionCount(
        workspaceId,
        brandId,
        range,
        [c.name, ...c.aliases]
      );
      return {
        competitorId: c.id,
        competitorName: c.name,
        competitorRate: totals.total > 0 ? mentioned / totals.total : 0,
        brandRate,
        total: totals.total,
      };
    })
  );
}

export async function topCitations(
  workspaceId: string,
  brandId: string,
  range: DateRange,
  limit = 10
): Promise<TopCitation[]> {
  const rows = await dbAdmin
    .select({
      url: sql<string>`citation`,
      count: sql<number>`count(*)::int`,
    })
    .from(
      sql`${scanResults} cross join lateral jsonb_array_elements_text(coalesce(${scanResults.extracted}->'citations', '[]'::jsonb)) as citation`
    )
    .innerJoin(scans, eq(scans.id, scanResults.scanId))
    .where(scopeFilter(workspaceId, brandId, range))
    .groupBy(sql`citation`)
    .orderBy(sql`count(*) desc`)
    .limit(limit);

  return rows.map((r) => ({ url: r.url, count: r.count }));
}
