import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

// Browser reads for the console. They run as the signed-in administrator, so the backend's
// access rules decide what comes back.
function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  if (result.data === null) throw new Error("Not found");
  return result.data;
}

export const projectsQuery = queryOptions({
  queryKey: ["projects"],
  queryFn: async () => unwrap(await supabase.from("projects").select("*").order("created_at", { ascending: false })),
});

export const projectQuery = (id: string) =>
  queryOptions({
    queryKey: ["projects", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("projects").select("*").eq("id", id).maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },
  });

export const filesQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["projects", projectId, "files"],
    queryFn: async () =>
      unwrap(
        await supabase.from("project_files").select("*").eq("project_id", projectId).order("sort_order").order("created_at"),
      ),
  });

export const previewsQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["projects", projectId, "previews"],
    queryFn: async () =>
      unwrap(
        await supabase.from("project_previews").select("*").eq("project_id", projectId).order("sort_order").order("created_at"),
      ),
  });

export const activityQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["projects", projectId, "activity"],
    queryFn: async () =>
      unwrap(
        await supabase
          .from("project_activity")
          .select("*")
          .eq("project_id", projectId)
          .order("created_at", { ascending: false })
          .limit(200),
      ),
  });

export const recentActivityQuery = queryOptions({
  queryKey: ["activity", "recent"],
  queryFn: async () =>
    unwrap(
      await supabase
        .from("project_activity")
        .select("id, type, message, created_at, project_id, projects(name, reference)")
        .order("created_at", { ascending: false })
        .limit(8),
    ),
});

export const paymentsQuery = queryOptions({
  queryKey: ["payments"],
  queryFn: async () =>
    unwrap(
      await supabase
        .from("payments")
        .select("*, projects(name, reference)")
        .order("created_at", { ascending: false })
        .limit(500),
    ),
});

export const projectPaymentsQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["projects", projectId, "payments"],
    queryFn: async () =>
      unwrap(await supabase.from("payments").select("*").eq("project_id", projectId).order("created_at", { ascending: false })),
  });

export const tokensQuery = queryOptions({
  queryKey: ["deliveries"],
  queryFn: async () =>
    unwrap(
      await supabase
        .from("delivery_tokens")
        .select("id, project_id, status, expires_at, access_count, last_accessed_at, revoked_at, created_at, projects(name, reference, status)")
        .order("created_at", { ascending: false })
        .limit(500),
    ),
});

export const downloadsQuery = queryOptions({
  queryKey: ["downloads"],
  queryFn: async () =>
    unwrap(
      await supabase
        .from("download_logs")
        .select("*, projects(name)")
        .order("created_at", { ascending: false })
        .limit(500),
    ),
});

export const projectDownloadsQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["projects", projectId, "downloads"],
    queryFn: async () =>
      unwrap(
        await supabase.from("download_logs").select("*").eq("project_id", projectId).order("created_at", { ascending: false }),
      ),
  });

export const certificatesQuery = queryOptions({
  queryKey: ["certificates"],
  queryFn: async () =>
    unwrap(await supabase.from("delivery_certificates").select("*").order("issued_at", { ascending: false })),
});

export const settingsQuery = queryOptions({
  queryKey: ["settings"],
  queryFn: async () => {
    const { data, error } = await supabase.from("admin_settings").select("*").maybeSingle();
    if (error || !data) throw new Error(error?.message ?? "Settings not found");
    return data;
  },
});

export async function logAdminActivity(projectId: string, type: string, message: string) {
  await supabase.from("project_activity").insert({ project_id: projectId, type, actor: "admin", message });
}
