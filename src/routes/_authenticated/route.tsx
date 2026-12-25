import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AdminShell } from "@/components/admin/AdminShell";
import { supabase } from "@/integrations/supabase/client";

// Page gate only. The data itself is protected in the backend: every table and the file storage
// allow administrators only, and privileged server functions re-check the role.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data, error: authError } = await supabase.auth.getUser();
    const user = data.user;
    if (authError || !user) {
      if (location.pathname.replace(/\/+$/, "") === "/admin") return { admin: null };
      throw redirect({ to: "/admin" });
    }

    const { data: isAdmin, error: roleError } = await supabase.rpc("has_role", {
      _user_id: user.id,
      _role: "admin",
    });
    if (roleError) throw new Error("Could not verify administrator permissions");
    if (isAdmin !== true) {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw new Error("Could not clear the unauthorized session");
      if (location.pathname.replace(/\/+$/, "") === "/admin") return { admin: null };
      throw redirect({ to: "/admin" });
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("full_name, must_change_password")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError || !profile) throw new Error("Could not load the administrator profile");

    const changePath = "/admin/change-password";
    if (profile.must_change_password && location.pathname.replace(/\/+$/, "") !== changePath) {
      throw redirect({ to: changePath });
    }
    return {
      admin: {
        id: user.id,
        email: user.email ?? "",
        mustChangePassword: profile.must_change_password,
      },
    };
  },
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { admin } = Route.useRouteContext();
  if (!admin) return <Outlet />;
  return (
    <AdminShell email={admin.email}>
      <Outlet />
    </AdminShell>
  );
}
