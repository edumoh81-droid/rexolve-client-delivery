import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const projectId = z.object({ projectId: z.string().uuid() });

export const getDeliveryLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => projectId.parse(d))
  .handler(async ({ data, context }) => {
    const [{ assertAdmin }, { readDeliveryLink }] = await Promise.all([
      import("./admin-guard.server"),
      import("./admin.server"),
    ]);
    await assertAdmin(context.supabase, context.userId);
    return readDeliveryLink(data.projectId);
  });

export const generateDeliveryLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    projectId.extend({ expiryDays: z.number().int().positive().max(3650).nullable() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const [{ assertAdmin }, { createLink }] = await Promise.all([
      import("./admin-guard.server"),
      import("./admin.server"),
    ]);
    await assertAdmin(context.supabase, context.userId);
    return createLink(data.projectId, data.expiryDays);
  });

export const revokeDeliveryLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => projectId.parse(d))
  .handler(async ({ data, context }) => {
    const [{ assertAdmin }, { revokeLink }] = await Promise.all([
      import("./admin-guard.server"),
      import("./admin.server"),
    ]);
    await assertAdmin(context.supabase, context.userId);
    return revokeLink(data.projectId);
  });

export const issueProjectCertificate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => projectId.parse(d))
  .handler(async ({ data, context }) => {
    const [{ assertAdmin }, { issueForProject }] = await Promise.all([
      import("./admin-guard.server"),
      import("./admin.server"),
    ]);
    await assertAdmin(context.supabase, context.userId);
    return issueForProject(data.projectId);
  });

export const listAdmins = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [{ assertAdmin }, { listAdminUsers }] = await Promise.all([
      import("./admin-guard.server"),
      import("./admin.server"),
    ]);
    await assertAdmin(context.supabase, context.userId);
    return listAdminUsers();
  });

export const addAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        email: z.string().trim().toLowerCase().email().max(255),
        fullName: z.string().trim().min(1).max(100),
        password: z.string().min(10).max(128),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const [{ assertAdmin }, { createAdminUser }] = await Promise.all([
      import("./admin-guard.server"),
      import("./admin.server"),
    ]);
    await assertAdmin(context.supabase, context.userId);
    return createAdminUser(data);
  });

export const completePasswordChange = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [{ assertAdmin }, { clearPasswordChangeFlag }] = await Promise.all([
      import("./admin-guard.server"),
      import("./admin.server"),
    ]);
    await assertAdmin(context.supabase, context.userId);
    return clearPasswordChangeFlag(context.userId);
  });
