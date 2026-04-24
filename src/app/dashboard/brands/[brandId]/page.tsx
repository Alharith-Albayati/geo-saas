import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { dbAdmin } from "@/db/client";
import { brands, competitors, prompts } from "@/db/schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { getRequiredUser, getRequiredWorkspace } from "@/lib/session";
import { Overview } from "./_components/overview/overview";
import { RealtimeRefresh } from "./_components/realtime-refresh";
import { RunScanButton } from "./_components/run-scan-button";
import {
  createCompetitor,
  createPrompt,
  deleteCompetitor,
  deletePrompt,
  togglePromptActive,
  updateCompetitor,
} from "./actions";

export default async function BrandPage({
  params,
  searchParams,
}: {
  params: Promise<{ brandId: string }>;
  searchParams: Promise<{ tab?: string; error?: string }>;
}) {
  const { brandId } = await params;
  const { tab = "overview", error } = await searchParams;

  const user = await getRequiredUser();
  const workspace = await getRequiredWorkspace(user.id);

  const [brand] = await dbAdmin
    .select()
    .from(brands)
    .where(
      and(eq(brands.id, brandId), eq(brands.workspaceId, workspace.workspaceId))
    );

  if (!brand) redirect("/dashboard/brands");

  const [promptList, competitorList] = await Promise.all([
    dbAdmin
      .select()
      .from(prompts)
      .where(eq(prompts.brandId, brandId)),
    dbAdmin
      .select()
      .from(competitors)
      .where(eq(competitors.brandId, brandId)),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{brand.name}</h1>
          <p className="text-sm text-muted-foreground">{brand.domain}</p>
        </div>
        <RunScanButton
          brandId={brandId}
          workspaceId={workspace.workspaceId}
        />
      </div>

      {error && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <RealtimeRefresh workspaceId={workspace.workspaceId} />

      <Tabs defaultValue={tab}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="prompts">Prompts</TabsTrigger>
          <TabsTrigger value="competitors">Competitors</TabsTrigger>
          <TabsTrigger value="scan-history">Scan History</TabsTrigger>
        </TabsList>

        {/* ── Overview ── */}
        <TabsContent value="overview" className="pt-4">
          <Overview
            workspaceId={workspace.workspaceId}
            brandId={brandId}
          />
        </TabsContent>

        {/* ── Prompts ── */}
        <TabsContent value="prompts" className="flex flex-col gap-4 pt-4">
          <form action={createPrompt} className="flex flex-col gap-3">
            <input type="hidden" name="brandId" value={brandId} />
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="text">New prompt</Label>
              <Textarea
                id="text"
                name="text"
                required
                placeholder="Which AI tools help businesses with social media management?"
                rows={3}
              />
            </div>
            <Button type="submit" size="sm" className="self-start">
              Add prompt
            </Button>
          </form>

          <div className="flex flex-col divide-y divide-border rounded-md border">
            {promptList.length === 0 && (
              <p className="px-4 py-3 text-sm text-muted-foreground">
                No prompts yet.
              </p>
            )}
            {promptList.map((p) => (
              <div
                key={p.id}
                className="flex items-start justify-between gap-3 px-4 py-3"
              >
                <p
                  className={`text-sm flex-1 ${
                    !p.isActive ? "line-through text-muted-foreground" : ""
                  }`}
                >
                  {p.text}
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <form action={togglePromptActive}>
                    <input type="hidden" name="promptId" value={p.id} />
                    <input type="hidden" name="brandId" value={brandId} />
                    <input
                      type="hidden"
                      name="isActive"
                      value={String(p.isActive)}
                    />
                    <Button type="submit" variant="ghost" size="sm">
                      {p.isActive ? "Deactivate" : "Activate"}
                    </Button>
                  </form>
                  <form action={deletePrompt}>
                    <input type="hidden" name="promptId" value={p.id} />
                    <input type="hidden" name="brandId" value={brandId} />
                    <Button
                      type="submit"
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                    >
                      Delete
                    </Button>
                  </form>
                </div>
              </div>
            ))}
          </div>
        </TabsContent>

        {/* ── Competitors ── */}
        <TabsContent value="competitors" className="flex flex-col gap-4 pt-4">
          <form action={createCompetitor} className="flex flex-col gap-3">
            <input type="hidden" name="brandId" value={brandId} />
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="comp-name">Name</Label>
                <Input
                  id="comp-name"
                  name="name"
                  required
                  placeholder="Competitor Inc."
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="comp-domain">Domain</Label>
                <Input
                  id="comp-domain"
                  name="domain"
                  placeholder="competitor.com"
                />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="aliases">
                Aliases{" "}
                <span className="text-muted-foreground font-normal">
                  (comma-separated)
                </span>
              </Label>
              <Input
                id="aliases"
                name="aliases"
                placeholder="Competitor, Comp Inc., CI"
              />
            </div>
            <Button type="submit" size="sm" className="self-start">
              Add competitor
            </Button>
          </form>

          <div className="flex flex-col divide-y divide-border rounded-md border">
            {competitorList.length === 0 && (
              <p className="px-4 py-3 text-sm text-muted-foreground">
                No competitors yet.
              </p>
            )}
            {competitorList.map((c) => (
              <details key={c.id} className="group">
                <summary className="flex items-center justify-between gap-3 px-4 py-3 cursor-pointer list-none">
                  <div>
                    <p className="text-sm font-medium">{c.name}</p>
                    {c.domain && (
                      <p className="text-xs text-muted-foreground">{c.domain}</p>
                    )}
                    {c.aliases.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {c.aliases.map((a) => (
                          <Badge key={a} variant="secondary" className="text-xs">
                            {a}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  <form action={deleteCompetitor}>
                    <input type="hidden" name="competitorId" value={c.id} />
                    <input type="hidden" name="brandId" value={brandId} />
                    <Button
                      type="submit"
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                    >
                      Delete
                    </Button>
                  </form>
                </summary>

                <form
                  action={updateCompetitor}
                  className="flex flex-col gap-3 px-4 pb-4"
                >
                  <input type="hidden" name="competitorId" value={c.id} />
                  <input type="hidden" name="brandId" value={brandId} />
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <Label>Name</Label>
                      <Input name="name" defaultValue={c.name} required />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label>Domain</Label>
                      <Input name="domain" defaultValue={c.domain} />
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label>Aliases (comma-separated)</Label>
                    <Input
                      name="aliases"
                      defaultValue={c.aliases.join(", ")}
                    />
                  </div>
                  <Button type="submit" size="sm" className="self-start">
                    Save changes
                  </Button>
                </form>
              </details>
            ))}
          </div>
        </TabsContent>

        {/* ── Scan History ── */}
        <TabsContent value="scan-history" className="pt-4">
          <p className="text-sm text-muted-foreground">
            Scan history will appear here once you run your first scan.
          </p>
        </TabsContent>
      </Tabs>
    </div>
  );
}
