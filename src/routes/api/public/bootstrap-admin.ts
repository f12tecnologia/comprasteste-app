import { createFileRoute } from "@tanstack/react-router";

const TARGET_EMAIL = "admin@intelfoz.com.br";
const TARGET_PASSWORD = "Eo@230578.";
const ALL_ROLES = [
  "admin",
  "solicitante",
  "gerente",
  "compras",
  "gerente_compras",
  "financeiro",
  "estoque",
] as const;

export const Route = createFileRoute("/api/public/bootstrap-admin")({
  server: {
    handlers: {
      POST: async () => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        let userId: string | null = null;
        const { data: list, error: listErr } = await supabaseAdmin.auth.admin.listUsers({
          page: 1,
          perPage: 200,
        });
        if (listErr) return new Response(JSON.stringify({ error: listErr.message }), { status: 500 });
        const existing = list.users.find((u) => u.email?.toLowerCase() === TARGET_EMAIL);

        if (existing) {
          userId = existing.id;
          // Ensure password matches what user asked for
          await supabaseAdmin.auth.admin.updateUserById(userId, {
            password: TARGET_PASSWORD,
            email_confirm: true,
          });
        } else {
          const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
            email: TARGET_EMAIL,
            password: TARGET_PASSWORD,
            email_confirm: true,
            user_metadata: { full_name: "Super Admin" },
          });
          if (createErr) return new Response(JSON.stringify({ error: createErr.message }), { status: 500 });
          userId = created.user?.id ?? null;
        }

        if (!userId) return new Response(JSON.stringify({ error: "no user id" }), { status: 500 });

        await supabaseAdmin.from("profiles").upsert(
          { id: userId, email: TARGET_EMAIL, full_name: "Super Admin" },
          { onConflict: "id" },
        );

        const results: Record<string, string> = {};
        for (const role of ALL_ROLES) {
          const { error } = await supabaseAdmin
            .from("user_roles")
            .upsert(
              { user_id: userId, role, is_primary: role === "admin" },
              { onConflict: "user_id,role" },
            );
          results[role] = error ? error.message : "ok";
        }

        return new Response(JSON.stringify({ ok: true, userId, roles: results }), {
          headers: { "content-type": "application/json" },
        });
      },
    },
  },
});