import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// These are public by design: the delivery link itself is the credential, and every handler
// re-checks it on the server before returning anything.
const token = z.string().min(20).max(200);

export const getDelivery = createServerFn({ method: "POST" })
  .validator((d) => z.object({ token, track: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const { loadDelivery } = await import("./portal.server");
    return loadDelivery(data.token, data.track);
  });

export const getDownloadUrl = createServerFn({ method: "POST" })
  .validator((d) => z.object({ token, fileId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { createDownload } = await import("./portal.server");
    return createDownload(data);
  });

export const issueCertificate = createServerFn({ method: "POST" })
  .validator((d) => z.object({ token }).parse(d))
  .handler(async ({ data }) => {
    const { issueClientCertificate } = await import("./portal.server");
    return issueClientCertificate(data.token);
  });

export const verifyCertificate = createServerFn({ method: "POST" })
  .validator((d) => z.object({ code: z.string().trim().min(6).max(40) }).parse(d))
  .handler(async ({ data }) => {
    const { lookupCertificate } = await import("./portal.server");
    return lookupCertificate(data.code);
  });
