import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AdminShell } from "@/components/admin/AdminShell";
import { supabase } from "@/integrations/supabase/client";

// Page gate only. The data itself is protected in the backend: every table and the file storage
// allow administrators only, and privileged server functions re-check the role.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    if (!user) throw redirect({ to: "/auth" });
    const [{ data: isAdmin }, { data: profile }] = await Promise.all([
      supabase.rpc("has_role", { _user_id: user.id, _role: "admin" }),
      supabase.from("profiles").select("full_name, must_change_password").eq("id", user.id).maybeSingle(),
    ]);
    if (isAdmin !== true) {
      await supabase.auth.signOut();
      throw redirect({ to: "/auth" });
    }
    const changePath = "/admin/change-password";
    if (profile?.must_change_password && location.pathname.replace(/\/+$/, "") !== changePath) {
      throw redirect({ to: changePath });
    }
    return {
      admin: {
        id: user.id,
        email: user.email ?? "",
        mustChangePassword: profile?.must_change_password ?? false,
      },
    };
  },
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { admin } = Route.useRouteContext();
  return (
    <AdminShell email={admin.email}>
      <Outlet />
    </AdminShell>
  );
}
