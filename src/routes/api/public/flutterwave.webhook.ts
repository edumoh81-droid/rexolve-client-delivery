import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { settlePayment } from "@/lib/payments.server";

const payload = z.object({
  event: z.string().optional(),
  data: z.object({ tx_ref: z.string().min(5).max(120) }).optional(),
});

// Flutterwave signs webhooks by echoing the secret hash set in its dashboard. The event body is
// only a hint: the payment is re-verified with Flutterwave before anything is recorded, and the
// database refuses to confirm the same reference twice, so repeated events are harmless.
export const Route = createFileRoute("/api/public/flutterwave/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["FLW_WEBHOOK_SECRET_HASH"];
        if (!secret) return new Response("Webhook not configured", { status: 503 });
        const given = Buffer.from(request.headers.get("verif-hash") ?? "");
        const expected = Buffer.from(secret);
        if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
          return new Response("Invalid signature", { status: 401 });
        }
        let body: unknown;
        try {
          body = JSON.parse(await request.text());
        } catch {
          return new Response("Bad request", { status: 400 });
        }
        const parsed = payload.safeParse(body);
        if (!parsed.success || !parsed.data.data) return new Response("ignored");
        try {
          await settlePayment(parsed.data.data.tx_ref);
        } catch (e) {
          console.error("webhook settle failed", e instanceof Error ? e.message : e);
          return new Response("Temporary failure", { status: 500 });
        }
        return new Response("ok");
      },
    },
  },
});
