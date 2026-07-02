import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SolicitationRow } from "@/lib/solicitations";

/**
 * Editing area for the financeiro/compras stages:
 * - Compras registers invoice / tracking after purchase.
 * - Financeiro registers payment method / final total before completing.
 */
export function PaymentSection({ solicitation }: { solicitation: SolicitationRow }) {
  const auth = useAuth();
  const qc = useQueryClient();
  const canEdit = auth.hasAnyRole(["admin", "compras", "gerente_compras", "financeiro"]);
  const [paymentMethod, setPaymentMethod] = useState(solicitation.payment_method ?? "");
  const [invoice, setInvoice] = useState(solicitation.invoice_number ?? "");
  const [tracking, setTracking] = useState(solicitation.tracking_code ?? "");
  const [finalTotal, setFinalTotal] = useState(String(solicitation.final_total ?? solicitation.estimated_total ?? ""));

  useEffect(() => {
    setPaymentMethod(solicitation.payment_method ?? "");
    setInvoice(solicitation.invoice_number ?? "");
    setTracking(solicitation.tracking_code ?? "");
    setFinalTotal(String(solicitation.final_total ?? solicitation.estimated_total ?? ""));
  }, [solicitation.id, solicitation.payment_method, solicitation.invoice_number, solicitation.tracking_code, solicitation.final_total, solicitation.estimated_total]);

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("solicitations")
        .update({
          payment_method: paymentMethod || null,
          invoice_number: invoice || null,
          tracking_code: tracking || null,
          final_total: finalTotal ? Number(finalTotal) : null,
        })
        .eq("id", solicitation.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Dados salvos");
      qc.invalidateQueries({ queryKey: ["solicitation", solicitation.id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!canEdit) return null;

  return (
    <Card className="p-6">
      <div className="mb-4 flex items-center gap-2">
        <Wallet className="h-4 w-4" />
        <h2 className="font-heading text-lg font-semibold">Compra e pagamento</h2>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <Label>Forma de pagamento</Label>
          <Input value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} placeholder="Boleto, PIX, cartão..." />
        </div>
        <div>
          <Label>Valor final</Label>
          <Input type="number" step="0.01" value={finalTotal} onChange={(e) => setFinalTotal(e.target.value)} />
        </div>
        <div>
          <Label>Número da NF</Label>
          <Input value={invoice} onChange={(e) => setInvoice(e.target.value)} />
        </div>
        <div>
          <Label>Código de rastreio</Label>
          <Input value={tracking} onChange={(e) => setTracking(e.target.value)} />
        </div>
      </div>
      <div className="mt-4 flex justify-end">
        <Button onClick={() => save.mutate()} disabled={save.isPending}>Salvar</Button>
      </div>
    </Card>
  );
}