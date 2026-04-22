// Manual scan trigger endpoint.
// Checks auth, rate-limits per workspace, then fires the Inngest event.

import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { inngest } from "@/lib/inngest/client";
import { manualScanLimiter } from "@/lib/cache";

export async function POST(req: NextRequest) {
  // Auth check
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { brandId, workspaceId } = await req.json();

  if (!brandId || !workspaceId) {
    return NextResponse.json(
      { error: "brandId and workspaceId are required" },
      { status: 400 }
    );
  }

  // Rate limit: 10 manual scans per workspace per hour.
  const { success, reset } = await manualScanLimiter.limit(workspaceId);
  if (!success) {
    const retryAfter = Math.ceil((reset - Date.now()) / 1000);
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(retryAfter) },
      }
    );
  }

  // Fire the Inngest event — the workflow handles everything else.
  await inngest.send({
    name: "scan/requested",
    data: { workspaceId, brandId, triggeredBy: user.id },
  });

  return NextResponse.json({ ok: true });
}
