import { serve } from "inngest/next";
import { inngest } from "@/lib/inngest/client";
import { runScan } from "@/lib/inngest/functions/run-scan";

// Inngest Dev Server calls GET to discover functions,
// POST to deliver events, and PUT to sync the function list.
const handler = serve({
  client: inngest,
  functions: [runScan],
});

export const GET = handler;
export const POST = handler;
export const PUT = handler;
