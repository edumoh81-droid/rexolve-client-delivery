import { createFileRoute } from "@tanstack/react-router";
import { bootstrapFirstAdmin } from "@/lib/admin.server";

// One-time setup. Takes no input, returns no private data, and does nothing once the first
// administrator exists (a flag in the settings row switches it off for good).
export const Route = createFileRoute("/api/public/bootstrap-admin")({
  server: {
    handlers: {
      POST: async () => Response.json(await bootstrapFirstAdmin()),
    },
  },
});
