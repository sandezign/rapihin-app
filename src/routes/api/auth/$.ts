import { createFileRoute } from "@tanstack/react-router";
import { createAuth } from "@/server/auth";

const handleAuth = ({ request }: { request: Request }) =>
  createAuth(request).handler(request);

export const Route = createFileRoute("/api/auth/$")({
  server: { handlers: { GET: handleAuth, POST: handleAuth } },
});
