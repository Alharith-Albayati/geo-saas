import { eq } from "drizzle-orm";
import Link from "next/link";
import { dbAdmin } from "@/db/client";
import { brands, workspaceMembers, workspaces } from "@/db/schema";
import { getRequiredUser } from "@/lib/session";

export async function SidebarNav() {
  const user = await getRequiredUser();

  const [membership] = await dbAdmin
    .select({
      workspaceId: workspaceMembers.workspaceId,
      workspaceName: workspaces.name,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(eq(workspaceMembers.userId, user.id))
    .limit(1);

  if (!membership) return null;

  const brandList = await dbAdmin
    .select({ id: brands.id, name: brands.name })
    .from(brands)
    .where(eq(brands.workspaceId, membership.workspaceId));

  return (
    <aside className="w-56 shrink-0 border-r border-border bg-sidebar flex flex-col gap-1 px-3 py-4 h-full">
      <p className="px-2 mb-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider truncate">
        {membership.workspaceName}
      </p>

      <NavLink href="/dashboard">Dashboard</NavLink>
      <NavLink href="/dashboard/brands">Brands</NavLink>

      {brandList.length > 0 && (
        <div className="mt-2 flex flex-col gap-0.5">
          {brandList.map((b) => (
            <NavLink
              key={b.id}
              href={`/dashboard/brands/${b.id}`}
              className="pl-4 text-sm"
            >
              {b.name}
            </NavLink>
          ))}
        </div>
      )}

      <div className="mt-auto">
        <NavLink href="/dashboard/settings">Settings</NavLink>
      </div>
    </aside>
  );
}

function NavLink({
  href,
  children,
  className = "",
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`rounded-md px-2 py-1.5 text-sm text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors ${className}`}
    >
      {children}
    </Link>
  );
}
