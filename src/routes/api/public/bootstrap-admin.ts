import { createFileRoute } from "@tanstack/react-router";
import { applyOwnerPasswordReset, bootstrapFirstAdmin } from "@/lib/admin.server";

// One-time setup steps. Takes no input, returns no private data, and each step switches itself
// off for good (flags in the settings row) once it has run.
export const Route = createFileRoute("/api/public/bootstrap-admin")({
  server: {
    handlers: {
      POST: async () => {
        const first = await bootstrapFirstAdmin();
        const reset = await applyOwnerPasswordReset();
        return Response.json({ created: first.created, passwordReset: reset.applied });
      },
    },
  },
});
