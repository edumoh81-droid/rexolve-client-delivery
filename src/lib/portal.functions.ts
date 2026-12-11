import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import {
  checkPayment,
  createDownload,
  issueClientCertificate,
  loadDelivery,
  lookupCertificate,
  startPayment,
} from "./portal.server";

// These are public by design: the delivery link itself is the credential, and every handler
// re-checks it (and the payment state) on the server before returning anything.
const token = z.string().min(20).max(200);

export const getDelivery = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, track: z.boolean() }).parse(d))
  .handler(async ({ data }) => loadDelivery(data.token, data.track));

export const initiatePayment = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        token,
        amount: z.number().positive().max(1_000_000_000).optional(),
        email: z.string().trim().email().max(255).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const request = getRequest();
    const origin = request.headers.get("origin") ?? new URL(request.url).origin;
    if (!/^https?:\/\//.test(origin)) return { ok: false as const, error: "Could not start the payment." };
    return startPayment({ token: data.token, amount: data.amount, email: data.email, origin });
  });

export const verifyPayment = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ token, txRef: z.string().min(5).max(120), cancelled: z.boolean() }).parse(d),
  )
  .handler(async ({ data }) => checkPayment(data));

export const getDownloadUrl = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, fileId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => createDownload(data));

export const issueCertificate = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token }).parse(d))
  .handler(async ({ data }) => issueClientCertificate(data.token));

export const verifyCertificate = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: z.string().trim().min(6).max(40) }).parse(d))
  .handler(async ({ data }) => lookupCertificate(data.code));
