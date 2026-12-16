import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createDownload, issueClientCertificate, loadDelivery, lookupCertificate } from "./portal.server";

// These are public by design: the delivery link itself is the credential, and every handler
// re-checks it on the server before returning anything.
const token = z.string().min(20).max(200);

export const getDelivery = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, track: z.boolean() }).parse(d))
  .handler(async ({ data }) => loadDelivery(data.token, data.track));

export const getDownloadUrl = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, fileId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => createDownload(data));

export const issueCertificate = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token }).parse(d))
  .handler(async ({ data }) => issueClientCertificate(data.token));

export const verifyCertificate = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: z.string().trim().min(6).max(40) }).parse(d))
  .handler(async ({ data }) => lookupCertificate(data.code));
