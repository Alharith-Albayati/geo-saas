"use server";

import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dbAdmin } from "@/db/client";

type Tx = Parameters<Parameters<typeof dbAdmin.transaction>[0]>[0];
import { users, workspaceMembers, workspaces } from "@/db/schema";
import { createClient } from "@/lib/supabase/server";

export async function signIn(formData: FormData) {
  const supabase = await createClient();

  const { error } = await supabase.auth.signInWithPassword({
    email: formData.get("email") as string,
    password: formData.get("password") as string,
  });

  if (error) {
    redirect(`/sign-in?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signUp(formData: FormData) {
  const supabase = await createClient();
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;
  const workspaceName = formData.get("workspaceName") as string;

  const { data, error } = await supabase.auth.signUp({ email, password });

  if (error || !data.user) {
    redirect(
      `/sign-up?error=${encodeURIComponent(error?.message ?? "Sign up failed")}`
    );
  }

  const userId = data.user.id;

  try {
    await dbAdmin.transaction(async (tx: Tx) => {
      await tx.insert(users).values({ id: userId, email });

      const [workspace] = await tx
        .insert(workspaces)
        .values({ ownerId: userId, name: workspaceName })
        .returning();

      await tx.insert(workspaceMembers).values({
        workspaceId: workspace.id,
        userId,
        role: "owner",
      });
    });
  } catch {
    // Roll back the auth user so the sign-up can be retried cleanly.
    const adminClient = createSupabaseAdmin(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
    await adminClient.auth.admin.deleteUser(userId);

    redirect(
      `/sign-up?error=${encodeURIComponent("Failed to create workspace. Please try again.")}`
    );
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/sign-in");
}
