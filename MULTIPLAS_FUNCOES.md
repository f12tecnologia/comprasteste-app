# Sistema de Múltiplas Funções por Usuário

## 📋 Visão Geral

Agora é possível que um usuário tenha **múltiplas funções (roles)** simultaneamente. Isso permite maior flexibilidade na atribuição de permissões e responsabilidades.

## 🆕 Funcionalidades

### 1. Múltiplas Funções por Usuário
- Um usuário pode ter várias funções ativas ao mesmo tempo
- Uma função pode ser marcada como **primária** (principal)
- Funções podem ser ativadas/desativadas sem remover do histórico

### 2. Consolidação de Permissões
- As permissões são consolidadas de todas as funções do usuário (OR lógico)
- Se o usuário tiver múltiplas funções, ele terá a união de todas as permissões

### 3. Compatibilidade
- O campo `role` na tabela `users` é mantido para compatibilidade
- Sistema funciona com roles antigos e novos simultaneamente

## 🔌 Endpoints da API

### Listar Funções de um Usuário

```
GET /api/users/{user_id}/roles
```

**Resposta:**
```json
[
  {
    "id": 1,
    "role_id": 3,
    "role_code": "perfil3",
    "role_name": "Compras",
    "is_primary": true,
    "is_active": true,
    "created_at": "2024-01-23T10:00:00"
  },
  {
    "id": 2,
    "role_id": 5,
    "role_code": "perfil5",
    "role_name": "Financeiro",
    "is_primary": false,
    "is_active": true,
    "created_at": "2024-01-23T10:05:00"
  }
]
```

### Adicionar Função a um Usuário

```
POST /api/users/{user_id}/roles?role_id=3&is_primary=false
```

**Parâmetros:**
- `role_id` (query) - ID da função a adicionar
- `is_primary` (query, opcional) - Se é a função primária (default: false)

**Resposta:**
```json
{
  "message": "Função adicionada",
  "id": 1
}
```

### Atualizar Função de um Usuário

```
PUT /api/users/{user_id}/roles/{user_role_id}
```

**Body:**
```json
{
  "is_primary": true,
  "is_active": true
}
```

**Resposta:**
```json
{
  "message": "Função atualizada",
  "id": 1,
  "is_primary": true,
  "is_active": true
}
```

### Remover Função de um Usuário

```
DELETE /api/users/{user_id}/roles/{user_role_id}
```

**Resposta:**
```json
{
  "message": "Função desativada"
}
```

**Nota:** Não é possível remover a última função ativa de um usuário.

### Definir Múltiplas Funções de Uma Vez

```
POST /api/users/{user_id}/roles/batch
```

**Body:**
```json
{
  "role_ids": [2, 3, 5],
  "primary_role_id": 3
}
```

**Resposta:**
```json
{
  "message": "3 função(ões) definida(s) para o usuário",
  "role_ids": [2, 3, 5],
  "primary_role_id": 3
}
```

### Listar Todas as Funções Disponíveis

```
GET /api/roles
```

**Resposta:**
```json
[
  {
    "id": 1,
    "code": "perfil1",
    "name": "Solicitante",
    "description": "Usuário com acesso básico",
    "approval_level": null,
    "is_active": true
  },
  {
    "id": 2,
    "code": "perfil2",
    "name": "Gestor",
    "description": "Recebe solicitações do Perfil 1",
    "approval_level": 2,
    "is_active": true
  }
  // ... outras funções
]
```

## 💻 Exemplo de Uso no Frontend

### Dropdown Multi-Seleção (HTML/JavaScript)

```html
<!-- HTML -->
<select id="userRoles" multiple class="form-select" size="5">
  <!-- Opções serão preenchidas via JavaScript -->
</select>
<button onclick="saveUserRoles()">Salvar Funções</button>
```

```javascript
// JavaScript
let allRoles = [];
let userRoles = [];

// Carregar todas as funções disponíveis
async function loadAllRoles() {
  const response = await fetch('/api/roles', {
    headers: {
      'Authorization': `Bearer ${token}`
    }
  });
  allRoles = await response.json();
  populateRolesDropdown();
}

// Carregar funções do usuário
async function loadUserRoles(userId) {
  const response = await fetch(`/api/users/${userId}/roles`, {
    headers: {
      'Authorization': `Bearer ${token}`
    }
  });
  userRoles = await response.json();
  updateRolesDropdown();
}

// Popular dropdown
function populateRolesDropdown() {
  const select = document.getElementById('userRoles');
  select.innerHTML = '';
  
  allRoles.forEach(role => {
    const option = document.createElement('option');
    option.value = role.id;
    option.textContent = `${role.name} (${role.code})`;
    option.dataset.code = role.code;
    select.appendChild(option);
  });
}

// Atualizar seleções
function updateRolesDropdown() {
  const select = document.getElementById('userRoles');
  const selectedIds = userRoles.map(ur => ur.role_id);
  
  Array.from(select.options).forEach(option => {
    option.selected = selectedIds.includes(parseInt(option.value));
  });
}

// Salvar funções
async function saveUserRoles(userId) {
  const select = document.getElementById('userRoles');
  const selectedOptions = Array.from(select.selectedOptions);
  const roleIds = selectedOptions.map(opt => parseInt(opt.value));
  
  // Encontrar função primária (primeira selecionada ou marcada)
  const primaryOption = selectedOptions.find(opt => opt.dataset.primary === 'true');
  const primaryRoleId = primaryOption ? parseInt(primaryOption.value) : roleIds[0];
  
  const response = await fetch(`/api/users/${userId}/roles/batch`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      role_ids: roleIds,
      primary_role_id: primaryRoleId
    })
  });
  
  const result = await response.json();
  alert(result.message);
  loadUserRoles(userId); // Recarregar
}
```

### Exemplo com Bootstrap Select (Multi-Select)

```html
<select id="userRoles" class="selectpicker" multiple data-live-search="true">
  <!-- Opções preenchidas via JavaScript -->
</select>
```

```javascript
// Inicializar Bootstrap Select
$('#userRoles').selectpicker();

// Carregar e selecionar funções
async function loadAndSelectRoles(userId) {
  await loadAllRoles();
  await loadUserRoles(userId);
  
  // Atualizar seleções
  const selectedIds = userRoles.map(ur => ur.role_id);
  $('#userRoles').val(selectedIds);
  $('#userRoles').selectpicker('refresh');
}
```

## 🗄️ Estrutura do Banco de Dados

### Tabela `user_roles`

```sql
CREATE TABLE user_roles (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    is_primary BOOLEAN DEFAULT FALSE,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, role_id)
);
```

### Campos:
- `id` - ID único do relacionamento
- `user_id` - ID do usuário
- `role_id` - ID da função
- `is_primary` - Se é a função primária (apenas uma por usuário)
- `is_active` - Se a função está ativa
- `created_at` - Data de criação

## 🔄 Migração

A migração está incluída no schema do banco. Execute (se o banco for novo ou precisar recriar tabelas):

```powershell
npm run create-schema
```

Isso irá:
1. ✅ Criar a tabela `user_roles`
2. ✅ Migrar roles existentes da coluna `user.role` para `user_roles`
3. ✅ Criar índices para performance

## 📝 Respostas dos Endpoints

### GET /api/users/{id}
Agora inclui o campo `roles`:

```json
{
  "id": 1,
  "username": "joao",
  "email": "joao@empresa.com",
  "full_name": "João Silva",
  "role": "perfil3",  // Role principal (compatibilidade)
  "role_name": "Compras",
  "roles": [  // Lista de todas as funções
    {
      "id": 1,
      "role_id": 3,
      "code": "perfil3",
      "name": "Compras",
      "is_primary": true
    },
    {
      "id": 2,
      "role_id": 5,
      "code": "perfil5",
      "name": "Financeiro",
      "is_primary": false
    }
  ],
  "department": "TI",
  "is_active": true
}
```

## ⚠️ Regras e Validações

1. **Função Primária:**
   - Apenas uma função pode ser primária por usuário
   - Ao marcar uma função como primária, outras são desmarcadas automaticamente

2. **Última Função:**
   - Não é possível remover a última função ativa de um usuário
   - Adicione outra função antes de remover

3. **Permissões:**
   - Apenas administradores podem gerenciar funções de usuários
   - Usuários podem ver suas próprias funções

4. **Consolidação de Permissões:**
   - Permissões são consolidadas com OR lógico
   - Se qualquer função tiver uma permissão, o usuário terá

## 🚀 Como Usar

### 1. Executar Migração / Schema

```powershell
npm run create-schema
```

### 2. Reiniciar Aplicação

```powershell
npm start
```
(ou `npm run dev` em desenvolvimento)

### 3. Usar no Frontend

- Implementar dropdown multi-seleção
- Usar endpoints para gerenciar funções
- Exibir todas as funções do usuário na interface

## 📚 Exemplos de Casos de Uso

### Caso 1: Usuário com Duas Funções
João é Gerente (perfil2) e também trabalha em Compras (perfil3):
- Pode aprovar no nível 2
- Pode gerenciar itens no nível 3
- Tem permissões consolidadas de ambas as funções

### Caso 2: Função Temporária
Maria é Solicitante (perfil1) mas temporariamente assume função de Gestor (perfil2):
- Adiciona função perfil2
- Quando não precisar mais, desativa (não remove)
- Mantém histórico

### Caso 3: Múltiplas Responsabilidades
Pedro é Gerente (perfil2), Compras (perfil3) e Financeiro (perfil5):
- Pode trabalhar em múltiplos níveis do fluxo
- Tem acesso a todas as funcionalidades das três funções

---

**Última atualização:** Janeiro 2024
