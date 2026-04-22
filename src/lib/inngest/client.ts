import { Inngest } from "inngest";

// ─── Event payload types ───────────────────────────────────────────────────────
// Used for type-safe inngest.send() calls throughout the codebase.

export interface ScanRequestedEvent {
  name: "scan/requested";
  data: {
    workspaceId: string;
    brandId: string;
    triggeredBy: string; // user ID or "scheduled"
  };
}

export interface ScanCompletedEvent {
  name: "scan/completed";
  data: {
    scanId: string;
    workspaceId: string;
    brandId: string;
    resultCount: number;
    costUsd: number;
  };
}

export interface ScanFailedEvent {
  name: "scan/failed";
  data: {
    scanId?: string;
    workspaceId: string;
    brandId: string;
    reason: string;
  };
}

export type AppEvents = ScanRequestedEvent | ScanCompletedEvent | ScanFailedEvent;

// Single Inngest client instance shared across the app.
export const inngest = new Inngest({
  id: "geo-saas",
  eventKey: process.env.INNGEST_EVENT_KEY,
});
