import { useState } from "react";

export function useCrudForm<T extends Record<string, unknown>>(initial: T) {
  const [values, setValues] = useState<T>(initial);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const set = <K extends keyof T>(key: K, v: T[K]) => setValues((s) => ({ ...s, [key]: v }));

  const openCreate = () => {
    setValues(initial);
    setEditingId(null);
    setOpen(true);
  };

  const openEdit = (row: { id: string } & Record<string, unknown>) => {
    const next = { ...initial };
    for (const k of Object.keys(initial) as (keyof T)[]) {
      const key = k as string;
      if (key in row) (next as Record<string, unknown>)[key] = (row as Record<string, unknown>)[key];
    }
    setValues(next);
    setEditingId(row.id);
    setOpen(true);
  };

  return { values, set, open, setOpen, editingId, openCreate, openEdit };
}