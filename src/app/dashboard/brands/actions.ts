"use server";

import { count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dbAdmin } from "@/db/client";
import { brands } from "@/db/schema";
import { PLAN_LIMITS } from "@/lib/plans";
import { getRequiredUser, getRequiredWorkspace } from "@/lib/session";

export async function createBrand(formData: FormData) {
  const user = await getRequiredUser();
  const workspace = await getRequiredWorkspace(user.id);

  const [{ total }] = await dbAdmin
    .select({ total: count() })
    .from(brands)
    .where(eq(brands.workspaceId, workspace.workspaceId));

  const limit = PLAN_LIMITS[workspace.planTier].brands;
  if (total >= limit) {
    redirect(
      `/dashboard/brands?error=${encodeURIComponent(
        `Your ${workspace.planTier} plan allows up to ${limit} brand${limit === 1 ? "" : "s"}.`
      )}`
    );
  }

  await dbAdmin.insert(brands).values({
    workspaceId: workspace.workspaceId,
    name: formData.get("name") as string,
    domain: formData.get("domain") as string,
    description: (formData.get("description") as string) ?? "",
  });

  revalidatePath("/dashboard/brands");
  redirect("/dashboard/brands");
}

export async function deleteBrand(brandId: string) {
  const user = await getRequiredUser();
  const workspace = await getRequiredWorkspace(user.id);

  await dbAdmin
    .delete(brands)
    .where(eq(brands.id, brandId) && eq(brands.workspaceId, workspace.workspaceId));

  revalidatePath("/dashboard/brands");
  redirect("/dashboard/brands");
}
