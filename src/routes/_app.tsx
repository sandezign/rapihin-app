import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/app-shell";
import { can } from "@/lib/roles";
import { fetchWaitingApprovals } from "@/server/family/functions";

const AppLayout = () => {
  const { waiting } = Route.useLoaderData();
  const { workspace } = Route.useRouteContext();
  return (
    <AppShell canAdd={can(workspace.role, "inventory.edit")} waiting={waiting}>
      <Outlet />
    </AppShell>
  );
};

/**
 * Sends visitors to the right step. Data itself is protected on the server:
 * every server function checks membership again.
 */
export const Route = createFileRoute("/_app")({
  beforeLoad: ({ context }) => {
    if (!context.user) {
      throw redirect({ to: "/auth" });
    }
    if (!context.workspace) {
      throw redirect({ to: "/onboarding/family" });
    }
    return { user: context.user, workspace: context.workspace };
  },
  // Only a hint in the navigation, so a failure must not hide the screen.
  loader: async () => {
    const waiting = await fetchWaitingApprovals().catch(() => null);
    return { waiting: waiting?.ok ? waiting.data : 0 };
  },
  component: AppLayout,
});
