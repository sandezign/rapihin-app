import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/app-shell";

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
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
});
