import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { dbAdmin } from "@/db/client";
import { workspaceMembers, workspaces } from "@/db/schema";
import { createClient } from "@/lib/supabase/server";

export async function getRequiredUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  return user;
}

export async function getRequiredWorkspace(userId: string) {
  const [row] = await dbAdmin
    .select({
      workspaceId: workspaceMembers.workspaceId,
      role: workspaceMembers.role,
      planTier: workspaces.planTier,
      workspaceName: workspaces.name,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(eq(workspaceMembers.userId, userId))
    .limit(1);

  if (!row) redirect("/sign-in");
  return row;
}
