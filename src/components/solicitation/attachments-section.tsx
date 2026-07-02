import { useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Paperclip, Upload, Trash2, Download } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDateTime, type SolicitationAttachmentRow } from "@/lib/solicitations";
import { useState } from "react";

const KINDS: Record<string, string> = {
  geral: "Geral",
  orcamento: "Orçamento",
  comprovante: "Comprovante de pagamento",
  nota_fiscal: "Nota fiscal",
  outro: "Outro",
};

export function AttachmentsSection({ solicitationId }: { solicitationId: string }) {
  const auth = useAuth();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState("geral");

  const attsQ = useQuery({
    queryKey: ["solicitation-attachments", solicitationId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("solicitation_attachments")
        .select("*")
        .eq("solicitation_id", solicitationId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as SolicitationAttachmentRow[];
    },
  });

  const upload = useMutation({
    mutationFn: async (file: File) => {
      if (!auth.user) throw new Error("Não autenticado");
      const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${solicitationId}/${Date.now()}_${safe}`;
      const { error: upErr } = await supabase.storage
        .from("solicitation-attachments")
        .upload(path, file, { contentType: file.type || undefined });
      if (upErr) throw upErr;
      const { error: insErr } = await supabase.from("solicitation_attachments").insert({
        solicitation_id: solicitationId,
        uploader_id: auth.user.id,
        kind,
        filename: file.name,
        storage_path: path,
        mime_type: file.type || null,
        size_bytes: file.size,
      });
      if (insErr) throw insErr;
    },
    onSuccess: () => {
      toast.success("Anexo enviado");
      qc.invalidateQueries({ queryKey: ["solicitation-attachments", solicitationId] });
      if (fileRef.current) fileRef.current.value = "";
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (att: SolicitationAttachmentRow) => {
      const { error: sErr } = await supabase.storage
        .from("solicitation-attachments")
        .remove([att.storage_path]);
      if (sErr) throw sErr;
      const { error: dErr } = await supabase.from("solicitation_attachments").delete().eq("id", att.id);
      if (dErr) throw dErr;
    },
    onSuccess: () => {
      toast.success("Anexo removido");
      qc.invalidateQueries({ queryKey: ["solicitation-attachments", solicitationId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  async function openFile(att: SolicitationAttachmentRow) {
    const { data, error } = await supabase.storage
      .from("solicitation-attachments")
      .createSignedUrl(att.storage_path, 60 * 5);
    if (error || !data) {
      toast.error(error?.message ?? "Falha ao gerar link");
      return;
    }
    window.open(data.signedUrl, "_blank");
  }

  return (
    <Card className="p-6">
      <div className="mb-4 flex items-center gap-2">
        <Paperclip className="h-4 w-4" />
        <h2 className="font-heading text-lg font-semibold">Anexos</h2>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Select value={kind} onValueChange={setKind}>
          <SelectTrigger className="w-[220px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(KINDS).map(([k, l]) => (
              <SelectItem key={k} value={k}>{l}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload.mutate(f);
          }}
        />
        <Button
          variant="outline"
          onClick={() => fileRef.current?.click()}
          disabled={upload.isPending}
        >
          <Upload className="mr-2 h-4 w-4" />
          {upload.isPending ? "Enviando..." : "Enviar arquivo"}
        </Button>
      </div>

      {attsQ.isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : (attsQ.data ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum anexo.</p>
      ) : (
        <ul className="divide-y divide-border">
          {(attsQ.data ?? []).map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{a.filename}</div>
                <div className="text-xs text-muted-foreground">
                  {KINDS[a.kind] ?? a.kind} · {formatDateTime(a.created_at)}
                  {a.size_bytes ? ` · ${(a.size_bytes / 1024).toFixed(0)} KB` : ""}
                </div>
              </div>
              <Button variant="ghost" size="icon" onClick={() => openFile(a)}>
                <Download className="h-4 w-4" />
              </Button>
              {(auth.user?.id === a.uploader_id || auth.hasRole("admin")) && (
                <Button variant="ghost" size="icon" onClick={() => remove.mutate(a)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}