import { eq } from "drizzle-orm";
import Link from "next/link";
import { dbAdmin } from "@/db/client";
import { brands } from "@/db/schema";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getRequiredUser, getRequiredWorkspace } from "@/lib/session";
import { NewBrandDialog } from "./_components/new-brand-dialog";

export default async function BrandsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const user = await getRequiredUser();
  const workspace = await getRequiredWorkspace(user.id);

  const brandList = await dbAdmin
    .select()
    .from(brands)
    .where(eq(brands.workspaceId, workspace.workspaceId));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Brands</h1>
          <p className="text-sm text-muted-foreground">
            Manage the brands you want to monitor.
          </p>
        </div>
        <NewBrandDialog />
      </div>

      {error && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      {brandList.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No brands yet. Create one to get started.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {brandList.map((brand) => (
            <Link key={brand.id} href={`/dashboard/brands/${brand.id}`}>
              <Card className="hover:border-primary/50 transition-colors cursor-pointer h-full">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-base">{brand.name}</CardTitle>
                    <Badge variant="secondary" className="shrink-0">
                      {brand.domain}
                    </Badge>
                  </div>
                  {brand.description && (
                    <CardDescription className="line-clamp-2">
                      {brand.description}
                    </CardDescription>
                  )}
                </CardHeader>
                <CardContent />
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
