import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  competitorComparison,
  dailyShareOfVoice,
  shareOfVoiceByEngine,
  topCitations,
  type DateRange,
} from "@/db/queries/analytics";
import { ACTIVE_ENGINES } from "@/lib/ai/engines";
import type { EngineId } from "@/lib/ai/types";
import { SovBarChart } from "./sov-bar-chart";
import { SovLineChart } from "./sov-line-chart";

function formatPct(rate: number) {
  return `${(rate * 100).toFixed(1)}%`;
}

async function OverviewCards({
  workspaceId,
  brandId,
  range,
}: {
  workspaceId: string;
  brandId: string;
  range: DateRange;
}) {
  "use cache";

  const [sov, daily, comps, citations] = await Promise.all([
    shareOfVoiceByEngine(workspaceId, brandId, range),
    dailyShareOfVoice(workspaceId, brandId, range),
    competitorComparison(workspaceId, brandId, range),
    topCitations(workspaceId, brandId, range),
  ]);

  const totalResults = sov.reduce((sum, r) => sum + r.total, 0);

  if (totalResults === 0) {
    return (
      <div className="rounded-md border border-dashed p-8 text-center">
        <h3 className="text-base font-medium">No scans yet</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Run your first scan to see share-of-voice, competitor comparison, and
          top citations over time.
        </p>
      </div>
    );
  }

  const overallMentioned = sov.reduce((s, r) => s + r.mentioned, 0);
  const overallRate = totalResults > 0 ? overallMentioned / totalResults : 0;
  const enginesInData = Array.from(
    new Set(daily.map((d) => d.engine))
  ) as EngineId[];
  const engines = ACTIVE_ENGINES.filter((e) => enginesInData.includes(e));

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Share of Voice</CardTitle>
            <p className="text-xs text-muted-foreground">
              Last 30 days · {overallMentioned}/{totalResults} results mention
              your brand ({formatPct(overallRate)})
            </p>
          </CardHeader>
          <CardContent>
            {overallMentioned === 0 ? (
              <EmptyMentions />
            ) : (
              <SovBarChart data={sov} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Trend</CardTitle>
            <p className="text-xs text-muted-foreground">
              Daily share of voice, last 30 days
            </p>
          </CardHeader>
          <CardContent>
            {daily.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Not enough data for a trend yet.
              </p>
            ) : (
              <SovLineChart data={daily} engines={engines} />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Competitor comparison</CardTitle>
          </CardHeader>
          <CardContent>
            {comps.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No competitors tracked yet. Add some under the Competitors tab.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead className="text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2 text-left font-medium">Competitor</th>
                    <th className="py-2 text-right font-medium">Their rate</th>
                    <th className="py-2 text-right font-medium">Your rate</th>
                    <th className="py-2 text-right font-medium">Δ</th>
                  </tr>
                </thead>
                <tbody>
                  {comps.map((c) => {
                    const diff = c.brandRate - c.competitorRate;
                    return (
                      <tr key={c.competitorId} className="border-t">
                        <td className="py-2">{c.competitorName}</td>
                        <td className="py-2 text-right tabular-nums">
                          {formatPct(c.competitorRate)}
                        </td>
                        <td className="py-2 text-right tabular-nums">
                          {formatPct(c.brandRate)}
                        </td>
                        <td
                          className={`py-2 text-right tabular-nums ${
                            diff >= 0 ? "text-emerald-600" : "text-destructive"
                          }`}
                        >
                          {diff >= 0 ? "+" : ""}
                          {formatPct(diff)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top citations</CardTitle>
            <p className="text-xs text-muted-foreground">
              URLs most cited across scans
            </p>
          </CardHeader>
          <CardContent>
            {citations.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No citations extracted yet.
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-border text-sm">
                {citations.map((c) => (
                  <li
                    key={c.url}
                    className="flex items-center justify-between gap-3 py-2"
                  >
                    <Link
                      href={c.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="truncate text-primary hover:underline"
                      title={c.url}
                    >
                      {c.url}
                    </Link>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {c.count}×
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function EmptyMentions() {
  return (
    <div className="rounded-md border border-dashed p-4 text-sm">
      <p className="font-medium">No brand mentions found</p>
      <p className="mt-1 text-muted-foreground">
        Your brand wasn&apos;t picked up in any engine response yet. Content
        optimization can improve visibility — this will be covered in the
        upcoming Optimization workflow.
      </p>
    </div>
  );
}

export function Overview({
  workspaceId,
  brandId,
}: {
  workspaceId: string;
  brandId: string;
}) {
  const to = new Date();
  const from = new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
  return (
    <OverviewCards
      workspaceId={workspaceId}
      brandId={brandId}
      range={{ from, to }}
    />
  );
}
