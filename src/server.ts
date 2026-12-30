import handler from "@tanstack/react-start/server-entry";
import { IS_DEMO } from "@/lib/build";

const SECURITY_HEADERS = {
  "Content-Security-Policy":
    "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  "Permissions-Policy": "camera=(self), microphone=(), geolocation=()",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Content-Type-Options": "nosniff",
};

export default {
  async fetch(request: Request): Promise<Response> {
    const response = await handler.fetch(request);
    const secured = new Response(response.body, response);
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      secured.headers.set(name, value);
    }
    if (IS_DEMO) {
      secured.headers.set("X-Robots-Tag", "noindex");
    }
    // Every Worker response can hold household data, so nothing may cache it.
    secured.headers.set("Cache-Control", "private, no-store");
    return secured;
  },
};
