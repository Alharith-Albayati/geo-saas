"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function RunScanButton({
  brandId,
  workspaceId,
}: {
  brandId: string;
  workspaceId: string;
}) {
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">(
    "idle"
  );

  async function handleClick() {
    setState("loading");
    try {
      const res = await fetch("/api/scans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId, workspaceId }),
      });
      if (!res.ok) {
        const { error } = await res.json();
        throw new Error(error ?? "Unknown error");
      }
      setState("done");
    } catch (err) {
      console.error(err);
      setState("error");
    }
  }

  return (
    <div className="flex items-center gap-3">
      <Button
        onClick={handleClick}
        disabled={state === "loading"}
        variant={state === "done" ? "secondary" : "default"}
      >
        {state === "loading"
          ? "Starting…"
          : state === "done"
          ? "Scan queued ✓"
          : "Run Scan Now"}
      </Button>
      {state === "error" && (
        <p className="text-sm text-destructive">
          Failed to start scan. Check rate limits.
        </p>
      )}
    </div>
  );
}
