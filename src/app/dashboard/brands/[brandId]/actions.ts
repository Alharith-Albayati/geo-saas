"use server";

import { createHash } from "crypto";
import { and, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dbAdmin } from "@/db/client";
import { brands, competitors, prompts } from "@/db/schema";
import { PLAN_LIMITS } from "@/lib/plans";
import { getRequiredUser, getRequiredWorkspace } from "@/lib/session";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function normalizePromptText(text: string) {
  return text.toLowerCase().trim().replace(/\s+/g, " ");
}

function computeNormalizedHash(text: string) {
  return createHash("sha256")
    .update(normalizePromptText(text))
    .digest("hex")
    .slice(0, 32);
}

async function assertBrandOwnership(brandId: string, workspaceId: string) {
  const [brand] = await dbAdmin
    .select({ id: brands.id })
    .from(brands)
    .where(and(eq(brands.id, brandId), eq(brands.workspaceId, workspaceId)));
  if (!brand) redirect("/dashboard/brands");
  return brand;
}

// ─── Prompt actions ───────────────────────────────────────────────────────────

export async function createPrompt(formData: FormData) {
  const brandId = formData.get("brandId") as string;
  const text = formData.get("text") as string;

  const user = await getRequiredUser();
  const workspace = await getRequiredWorkspace(user.id);
  await assertBrandOwnership(brandId, workspace.workspaceId);

  const [{ total }] = await dbAdmin
    .select({ total: count() })
    .from(prompts)
    .where(and(eq(prompts.brandId, brandId), eq(prompts.isActive, true)));

  const limit = PLAN_LIMITS[workspace.planTier].prompts;
  if (total >= limit) {
    redirect(
      `/dashboard/brands/${brandId}?tab=prompts&error=${encodeURIComponent(
        `Your ${workspace.planTier} plan allows up to ${limit} active prompts per brand.`
      )}`
    );
  }

  const normalizedHash = computeNormalizedHash(text);

  try {
    await dbAdmin.insert(prompts).values({
      brandId,
      text: text.trim(),
      normalizedHash,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    // Postgres unique-constraint violation code: 23505
    if (msg.includes("23505") || msg.includes("prompts_brand_hash_idx")) {
      redirect(
        `/dashboard/brands/${brandId}?tab=prompts&error=${encodeURIComponent(
          "That prompt already exists for this brand (duplicate)."
        )}`
      );
    }
    throw err;
  }

  revalidatePath(`/dashboard/brands/${brandId}`);
  redirect(`/dashboard/brands/${brandId}?tab=prompts`);
}

export async function deletePrompt(formData: FormData) {
  const promptId = formData.get("promptId") as string;
  const brandId = formData.get("brandId") as string;

  const user = await getRequiredUser();
  const workspace = await getRequiredWorkspace(user.id);
  await assertBrandOwnership(brandId, workspace.workspaceId);

  await dbAdmin.delete(prompts).where(eq(prompts.id, promptId));

  revalidatePath(`/dashboard/brands/${brandId}`);
}

export async function togglePromptActive(formData: FormData) {
  const promptId = formData.get("promptId") as string;
  const brandId = formData.get("brandId") as string;
  const currentActive = formData.get("isActive") === "true";

  const user = await getRequiredUser();
  const workspace = await getRequiredWorkspace(user.id);
  await assertBrandOwnership(brandId, workspace.workspaceId);

  if (!currentActive) {
    const [{ total }] = await dbAdmin
      .select({ total: count() })
      .from(prompts)
      .where(and(eq(prompts.brandId, brandId), eq(prompts.isActive, true)));

    const limit = PLAN_LIMITS[workspace.planTier].prompts;
    if (total >= limit) {
      redirect(
        `/dashboard/brands/${brandId}?tab=prompts&error=${encodeURIComponent(
          `Active prompt limit reached (${limit} on ${workspace.planTier} plan).`
        )}`
      );
    }
  }

  await dbAdmin
    .update(prompts)
    .set({ isActive: !currentActive })
    .where(eq(prompts.id, promptId));

  revalidatePath(`/dashboard/brands/${brandId}`);
}

// ─── Competitor actions ───────────────────────────────────────────────────────

export async function createCompetitor(formData: FormData) {
  const brandId = formData.get("brandId") as string;
  const aliasesRaw = (formData.get("aliases") as string) ?? "";

  const user = await getRequiredUser();
  const workspace = await getRequiredWorkspace(user.id);
  await assertBrandOwnership(brandId, workspace.workspaceId);

  const aliases = aliasesRaw
    .split(",")
    .map((a) => a.trim())
    .filter(Boolean);

  await dbAdmin.insert(competitors).values({
    brandId,
    name: formData.get("name") as string,
    domain: (formData.get("domain") as string) ?? "",
    aliases,
  });

  revalidatePath(`/dashboard/brands/${brandId}`);
  redirect(`/dashboard/brands/${brandId}?tab=competitors`);
}

export async function updateCompetitor(formData: FormData) {
  const competitorId = formData.get("competitorId") as string;
  const brandId = formData.get("brandId") as string;
  const aliasesRaw = (formData.get("aliases") as string) ?? "";

  const user = await getRequiredUser();
  const workspace = await getRequiredWorkspace(user.id);
  await assertBrandOwnership(brandId, workspace.workspaceId);

  const aliases = aliasesRaw
    .split(",")
    .map((a) => a.trim())
    .filter(Boolean);

  await dbAdmin
    .update(competitors)
    .set({
      name: formData.get("name") as string,
      domain: (formData.get("domain") as string) ?? "",
      aliases,
    })
    .where(eq(competitors.id, competitorId));

  revalidatePath(`/dashboard/brands/${brandId}`);
  redirect(`/dashboard/brands/${brandId}?tab=competitors`);
}

export async function deleteCompetitor(formData: FormData) {
  const competitorId = formData.get("competitorId") as string;
  const brandId = formData.get("brandId") as string;

  const user = await getRequiredUser();
  const workspace = await getRequiredWorkspace(user.id);
  await assertBrandOwnership(brandId, workspace.workspaceId);

  await dbAdmin
    .delete(competitors)
    .where(eq(competitors.id, competitorId));

  revalidatePath(`/dashboard/brands/${brandId}`);
}
