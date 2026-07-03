import { createServerFn } from "@tanstack/react-start";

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

export const bootstrapSuperAdmin = createServerFn({ method: "POST" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  // Find existing user by email
  let userId: string | null = null;
  const { data: list, error: listErr } = await supabaseAdmin.auth.admin.listUsers({
    page: 1,
    perPage: 200,
  });
  if (listErr) throw new Error(listErr.message);
  const existing = list.users.find((u) => u.email?.toLowerCase() === TARGET_EMAIL);

  if (existing) {
    userId = existing.id;
  } else {
    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email: TARGET_EMAIL,
      password: TARGET_PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: "Super Admin" },
    });
    if (createErr) throw new Error(createErr.message);
    userId = created.user?.id ?? null;
  }

  if (!userId) throw new Error("Falha ao obter user id");

  // Ensure profile exists (trigger normally handles it, but be safe)
  await supabaseAdmin.from("profiles").upsert(
    { id: userId, email: TARGET_EMAIL, full_name: "Super Admin" },
    { onConflict: "id" },
  );

  // Grant every role; mark admin as primary
  for (const role of ALL_ROLES) {
    await supabaseAdmin
      .from("user_roles")
      .upsert(
        { user_id: userId, role, is_primary: role === "admin" },
        { onConflict: "user_id,role" },
      );
  }

  return { ok: true, userId, email: TARGET_EMAIL };
});