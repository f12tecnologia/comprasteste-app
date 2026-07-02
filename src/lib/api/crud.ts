import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type Tables = Database["public"]["Tables"];
type TableName = keyof Tables;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useCrudList<T = any>(
  table: TableName,
  options?: {
    orderBy?: string;
    ascending?: boolean;
    select?: string;
  },
) {
  return useQuery({
    queryKey: [table, "list", options],
    queryFn: async () => {
      let q = supabase
        .from(table)
        .select(options?.select ?? "*")
        .order(options?.orderBy ?? "created_at", { ascending: options?.ascending ?? false });
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as T[];
    },
  });
}

export function useCrudMutations(table: TableName, invalidateKey?: unknown[]) {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: invalidateKey ?? [table] });

  const create = useMutation({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mutationFn: async (payload: any) => {
      const { data, error } = await supabase.from(table).insert(payload).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast.success("Registro criado");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const update = useMutation({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mutationFn: async ({ id, values }: { id: string; values: any }) => {
      const { data, error } = await supabase.from(table).update(values).eq("id", id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast.success("Alterações salvas");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from(table).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Registro removido");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return { create, update, remove };
}