import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// Regular client — RLS applies. Use in Server Components and Server Actions.
// The caller is responsible for setting auth.uid() via Supabase session JWT.
const pooler = postgres(process.env.DATABASE_URL_POOLER!, { prepare: false });
export const db = drizzle(pooler, { schema });

// Admin client — bypasses RLS via the service-role connection string.
// Use ONLY in Inngest functions and webhook handlers. Never expose to client code.
const poolerAdmin = postgres(process.env.DATABASE_URL_SERVICE_ROLE!, {
  prepare: false,
});
export const dbAdmin = drizzle(poolerAdmin, { schema });
