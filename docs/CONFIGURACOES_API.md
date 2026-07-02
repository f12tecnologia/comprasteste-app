# Configurações do Sistema – Endpoints e padrões

## Cadastros: incluir, editar e excluir

Na tela **Configurações do Sistema**, todos os itens de cadastro permitem **incluir**, **editar** e **excluir** (exceto onde indicado):

| Aba | Incluir | Editar | Excluir | Observação |
|-----|---------|--------|---------|------------|
| Usuários | Novo Usuário | Editar | Excluir | |
| Níveis de Acesso | Novo Nível | Editar | Excluir | Fluxo via /api/role-functions |
| Departamentos | Novo Departamento | Editar | Excluir | |
| Fornecedores | Novo Fornecedor | Editar | Excluir | |
| Produtos/Serviços | Novo Item | Editar | Excluir | |
| Categorias | Nova Categoria | Editar | Excluir | + botão "Configurar Departamento" (roteamento) |
| Destinos | Novo Destino | Editar | Excluir | |
| Cidades | Nova Cidade | Editar | Excluir | |
| Empresas | Nova Empresa | Editar | Excluir | |
| Roteamento | Novo Roteamento | Editar | Excluir | Roteamento categoria → departamento |
| SLA | — | Editar (por etapa) | — | Apenas edição de parâmetros por etapa |
| Gerais / Interface / Limites | — | Salvar (formulário único) | — | Não são listas; apenas salvar configurações |

Ao abrir Configurações, a aba **Gerais** é carregada com os dados atuais (nome do sistema, empresa, tempo de aprovação, etc.) via `loadGeneralSettings`.

## Endpoints de escrita (Configurações)

Todos os endpoints de escrita abaixo exigem autenticação (Bearer token) e, salvo indicação, acesso **admin** (requireAdmin ou is_admin).

| Método | Path | Corpo (exemplo) | Permissão |
|--------|------|------------------|-----------|
| PUT | /api/system-settings | system_name, company_name, approval_timeout_days, auto_escalation, email_notifications; ou primary_color, secondary_color, hide_watermark, company_logo_data | admin |
| PUT | /api/users/:id | user data | admin |
| POST | /api/users | user data | admin |
| PUT | /api/role-functions/:id | name, description, approval_level, can_approve, can_request, … | admin |
| POST | /api/role-functions | code, name, description, … | admin |
| DELETE | /api/role-functions/:id | - | admin |
| PUT | /api/departments/:id | name, … | admin |
| POST | /api/departments | name, … | admin |
| PUT | /api/system-settings | (limites de aprovação) | admin |
| PUT | /api/suppliers/:id, POST /api/suppliers | supplier data | admin |
| PUT | /api/items/:id, POST /api/items | item data | admin |
| PUT | /api/categories/:id, POST /api/categories | category data | admin |
| PUT | /api/destinations/:id, POST /api/destinations | name, city_id, company_id, … | admin |
| PUT | /api/cities/:id, POST /api/cities | name, uf, is_active | admin |
| PUT | /api/companies/:id, POST /api/companies | company data | admin |
| PUT | /api/category-routing/:id, POST /api/category-routing | category_id, department_id | admin |
| PUT | /api/sla-config/:id | max_hours, warning_hours, critical_hours, is_active | admin |

**Nota:** O fluxo de “Funções” em Configurações usa **/api/role-functions** (POST/PUT/DELETE). Não existem rotas POST/PUT em **/api/roles**; o modal legado que usava submitRole com /api/roles foi descontinuado em favor do fluxo de Funções (role-functions).

## Padrão de tratamento de erro no frontend

Em todas as funções de “salvar” em Configurações:

1. **Não** usar `response.json()` diretamente quando `!response.ok` (o servidor pode retornar HTML, ex.: 404 do Vite), o que gera `SyntaxError: Unexpected token '<'`.
2. Usar o helper **`parseErrorResponse(response, defaultMessage)`**:
   - Lê o corpo com `response.text()`, tenta `JSON.parse` e usa `detail` ou `message` da resposta.
   - Em caso de exceção ou corpo começando com `'<'`, retorna mensagem fixa (ex.: “Servidor da API não respondeu. Inicie o backend na porta 5000.”).
3. Após obter a mensagem: `throw new Error(msg)` e exibir ao usuário.

Exemplo:

```js
if (!response.ok) {
  const msg = await parseErrorResponse(response, 'Erro ao salvar X');
  throw new Error(msg);
}
```

Novas funções de salvar em Configurações devem seguir esse padrão.
