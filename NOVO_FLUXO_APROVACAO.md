# Novo Fluxo de Aprovação Otimizado

## 📋 Resumo das Mudanças

O fluxo de aprovação foi otimizado para incluir duas novas etapas intermediárias que melhoram o controle e rastreabilidade do processo de compras.

## 🔄 Novo Fluxo Completo

### Fluxo Anterior:
```
Nível 0 (Admin) → Nível 1 (Solicitante) → Nível 2 (Gerentes) → 
Nível 3 (Compras) → Nível 4 (Gerente de Compras) → Nível 5 (Financeiro) → Concluído
```

### Novo Fluxo:
```
Nível 0 (Admin) → Nível 1 (Solicitante) → Nível 2 (Gerentes) → 
Nível 3 (Compras) → Nível 4 (Gerente de Compras) → 
**Nível 3.1 (Anexar Comprovante)** → 
**Nível 5.1 (Liberação de Pagamento)** → Concluído
```

## 🆕 Novos Estágios

### Nível 3.1 - Anexar Comprovante de Compra (`purchase_receipt`)

**Quando ocorre:** Após a aprovação do Nível 4 (Gerente de Compras)

**O que acontece:**
- A solicitação retorna para o Nível 3 (Compras)
- O responsável deve anexar o comprovante de compra
- Após anexar, a solicitação é automaticamente encaminhada para o Nível 5.1

**Endpoint:**
```
POST /api/solicitations/{solicitation_id}/purchase-receipt
```

**Body:**
```json
{
  "file_type": "image",
  "file_name": "comprovante.pdf",
  "file_path": "base64_encoded_data",
  "url": null,
  "description": "Comprovante de compra"
}
```

**Resposta:**
```json
{
  "id": 123,
  "file_type": "image",
  "file_name": "comprovante.pdf",
  "message": "Comprovante anexado com sucesso. Solicitação encaminhada para liberação de pagamento.",
  "next_stage": "payment_release"
}
```

### Nível 5.1 - Liberação de Pagamento (`payment_release`)

**Quando ocorre:** Após anexar o comprovante no Nível 3.1

**O que acontece:**
- O financeiro pode liberar o pagamento
- Após liberar, a solicitação é automaticamente concluída

**Endpoint:**
```
POST /api/solicitations/{solicitation_id}/release-payment
```

**Body:**
```json
{
  "notes": "Pagamento liberado conforme aprovado"
}
```

**Resposta:**
```json
{
  "message": "Pagamento liberado com sucesso. Solicitação concluída.",
  "solicitation_id": 123,
  "status": "concluida",
  "stage": "completed",
  "released_by": "Nome do Usuário",
  "released_at": "2024-01-23T12:00:00"
}
```

## 👥 Múltiplos Níveis de Aprovação

Agora é possível que um usuário participe de múltiplos níveis de aprovação simultaneamente.

### Adicionar Nível de Aprovação a um Usuário

**Endpoint:**
```
POST /api/users/{user_id}/approval-levels?approval_level=3
```

**Resposta:**
```json
{
  "message": "Nível de aprovação adicionado",
  "id": 1
}
```

### Listar Níveis de Aprovação de um Usuário

**Endpoint:**
```
GET /api/users/{user_id}/approval-levels
```

**Resposta:**
```json
[
  {
    "id": 1,
    "approval_level": 3,
    "approval_level_name": "Compras",
    "is_active": true,
    "created_at": "2024-01-23T10:00:00"
  },
  {
    "id": 2,
    "approval_level": 5,
    "approval_level_name": "Financeiro",
    "is_active": true,
    "created_at": "2024-01-23T10:05:00"
  }
]
```

### Remover Nível de Aprovação

**Endpoint:**
```
DELETE /api/users/{user_id}/approval-levels/{level_id}
```

**Resposta:**
```json
{
  "message": "Nível de aprovação desativado"
}
```

## 🗄️ Mudanças no Banco de Dados

### Novos Campos na Tabela `solicitations`:

- `purchase_receipt_attached` (BOOLEAN) - Indica se comprovante foi anexado
- `purchase_receipt_attached_at` (TIMESTAMP) - Data/hora do anexo
- `purchase_receipt_attached_by` (INTEGER) - ID do usuário que anexou
- `payment_released` (BOOLEAN) - Indica se pagamento foi liberado
- `payment_released_at` (TIMESTAMP) - Data/hora da liberação
- `payment_released_by` (INTEGER) - ID do usuário que liberou

### Nova Tabela `user_approval_levels`:

Permite que usuários tenham múltiplos níveis de aprovação:

- `id` (SERIAL PRIMARY KEY)
- `user_id` (INTEGER) - Referência a users.id
- `approval_level` (INTEGER) - Nível de aprovação (2, 3, 4, 5)
- `is_active` (BOOLEAN) - Se o nível está ativo
- `created_at` (TIMESTAMP)

## 🚀 Como Aplicar as Mudanças

### 1. Aplicar schema do banco

O schema já inclui as tabelas e campos necessários. Se o banco for novo ou precisar ser recriado:

```powershell
npm run create-schema
```

### 2. Reiniciar a Aplicação

```powershell
npm start
```
(ou `npm run dev` em desenvolvimento)

## 📝 Exemplos de Uso

### Exemplo 1: Anexar Comprovante (Nível 3.1)

```javascript
// Frontend - JavaScript
async function attachPurchaseReceipt(solicitationId, fileData) {
  const response = await fetch(`/api/solicitations/${solicitationId}/purchase-receipt`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      file_type: 'image',
      file_name: 'comprovante.pdf',
      file_path: fileData, // Base64 ou URL
      description: 'Comprovante de compra'
    })
  });
  
  const result = await response.json();
  console.log(result.message); // "Comprovante anexado com sucesso..."
}
```

### Exemplo 2: Liberar Pagamento (Nível 5.1)

```javascript
// Frontend - JavaScript
async function releasePayment(solicitationId, notes) {
  const response = await fetch(`/api/solicitations/${solicitationId}/release-payment`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      notes: notes || 'Pagamento liberado'
    })
  });
  
  const result = await response.json();
  console.log(result.message); // "Pagamento liberado com sucesso..."
}
```

### Exemplo 3: Adicionar Múltiplos Níveis a um Usuário

```javascript
// Frontend - JavaScript (Admin apenas)
async function addApprovalLevel(userId, approvalLevel) {
  const response = await fetch(`/api/users/${userId}/approval-levels?approval_level=${approvalLevel}`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`
    }
  });
  
  const result = await response.json();
  console.log(result.message);
}
```

## ⚠️ Observações Importantes

1. **Validações:**
   - O comprovante deve ser anexado antes da liberação do pagamento
   - Apenas usuários com permissão no nível correto podem executar as ações
   - Usuários com múltiplos níveis podem aprovar em qualquer um deles

2. **Compatibilidade:**
   - O fluxo antigo ainda funciona para solicitações já em andamento
   - Novas solicitações seguirão o novo fluxo automaticamente

3. **Permissões:**
   - Apenas administradores podem gerenciar múltiplos níveis de aprovação
   - Usuários podem ver seus próprios níveis de aprovação

4. **Notificações:**
   - Notificações automáticas são criadas em cada etapa
   - Histórico completo é registrado

## 🔍 Verificação

Após aplicar as mudanças, verifique:

1. ✅ Tabela `user_approval_levels` foi criada
2. ✅ Novos campos foram adicionados em `solicitations`
3. ✅ Endpoints estão respondendo corretamente
4. ✅ Fluxo está funcionando conforme esperado

## 📞 Suporte

Para problemas ou dúvidas:
1. Verifique os logs da aplicação
2. Acesse http://localhost:5000/health para diagnóstico (com o servidor rodando)
3. Consulte os logs do PostgreSQL

---

**Última atualização:** Janeiro 2024
