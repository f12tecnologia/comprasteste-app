// ===========================
// CONFIGURAÇÃO GLOBAL
// ===========================
const API_BASE_URL = '';
let currentUser = null;
let userPermissions = null;
let allowLevel3FinancialAccess = false;
let currentThemeMode = 'light';

// Variáveis para armazenar foto do produto
let productPhotoDataInline = null;
let productPhotoNameInline = null;

// ===========================
// FUNÇÃO DE SANITIZAÇÃO HTML (Proteção XSS)
// ===========================
function escapeHtml(unsafe) {
    if (unsafe === null || unsafe === undefined) return '';
    return String(unsafe)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

// ===========================
// SISTEMA DE NOTIFICAÇÕES TOAST
// ===========================
function showToast(message, type = 'info', duration = 5000) {
    const container = document.getElementById('toast-container');
    if (!container) {
        console.warn('Toast container não encontrado');
        return;
    }

    const icons = {
        success: 'fa-check',
        error: 'fa-times',
        warning: 'fa-exclamation',
        info: 'fa-info'
    };

    const titles = {
        success: 'Sucesso',
        error: 'Erro',
        warning: 'Atenção',
        info: 'Informação'
    };

    const toastId = 'toast-' + Date.now();
    const toastHtml = `
        <div id="${toastId}" class="toast custom-toast toast-${type}" role="alert" aria-live="assertive" aria-atomic="true">
            <div class="toast-header">
                <div class="toast-icon">
                    <i class="fas ${icons[type] || icons.info}"></i>
                </div>
                <div class="flex-grow-1">
                    <p class="toast-title">${titles[type] || titles.info}</p>
                </div>
                <button type="button" class="btn-close" onclick="hideToast('${toastId}')" aria-label="Fechar"></button>
            </div>
            <div class="toast-body">
                ${message}
            </div>
            <div class="toast-progress" style="animation-duration: ${duration}ms;"></div>
        </div>
    `;

    container.insertAdjacentHTML('beforeend', toastHtml);

    const toastElement = document.getElementById(toastId);
    
    setTimeout(() => {
        hideToast(toastId);
    }, duration);

    return toastId;
}

function hideToast(toastId) {
    const toast = document.getElementById(toastId);
    if (toast) {
        toast.classList.add('hiding');
        setTimeout(() => {
            toast.remove();
        }, 300);
    }
}

function showSuccess(message) {
    return showToast(message, 'success');
}

function showError(message) {
    return showToast(message, 'error', 7000);
}

function showWarning(message) {
    return showToast(message, 'warning');
}

function showInfo(message) {
    return showToast(message, 'info');
}

// ===========================
// AUTENTICAÇÃO E INICIALIZAÇÃO
// ===========================
async function checkAuth() {
    const token = localStorage.getItem('token');
    if (!token) {
        if (window.location.pathname !== '/login') {
            window.location.href = '/login';
        }
        return false;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/profile`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            console.log('Token inválido, limpando sessão e redirecionando para login');
            localStorage.removeItem('token');
            if (window.location.pathname !== '/login') {
                window.location.href = '/login';
            }
            return false;
        }

        currentUser = await response.json();
        console.log('Usuário logado:', currentUser);

        const permResponse = await fetch(`${API_BASE_URL}/api/user/permissions`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (permResponse.ok) {
            userPermissions = await permResponse.json();
            console.log('Permissões carregadas:', userPermissions);

            // Chamar updateUIBasedOnPermissions imediatamente após carregar permissões
            updateUIBasedOnPermissions();
            await loadThemeSettings();
        } else {
            console.error('Erro ao carregar permissões');
        }

        if (window.location.pathname === '/login') {
            window.location.href = '/';
            return false;
        }

        return true;
    } catch (error) {
        console.error('Erro ao verificar autenticação:', error);
        localStorage.removeItem('token');
        if (window.location.pathname !== '/login') {
            window.location.href = '/login';
        }
        return false;
    }
}

function updateUIBasedOnPermissions() {
    console.log('=== INICIANDO updateUIBasedOnPermissions ===');
    console.log('userPermissions:', userPermissions);
    console.log('currentUser:', currentUser);

    if (!userPermissions) {
        console.error('❌ userPermissions não definido');
        return;
    }

    if (!currentUser) {
        console.error('❌ currentUser não definido');
        return;
    }

    // Atualizar informações do usuário
    const userInfoEl = document.getElementById('user-info');
    if (userInfoEl) {
        userInfoEl.innerHTML = `
            <i class="fas fa-user-circle"></i>
            <span>${currentUser.full_name}</span>
        `;
        console.log('✓ Informações do usuário atualizadas');
    }

    // Obter referências dos elementos do menu
    const navAllSolicitations = document.getElementById('nav-all-solicitations');
    const navPendingApprovals = document.getElementById('nav-pending-approvals');
    const navFinancialManagement = document.getElementById('nav-financial-management');
    const navManagerReviews = document.getElementById('nav-manager-reviews');
    const navPurchasingManager = document.getElementById('nav-purchasing-manager');
    const navSuppliers = document.getElementById('nav-suppliers');
    const navProducts = document.getElementById('nav-products');
    const navToolLoans = document.getElementById('nav-tool-loans');
    const navSettings = document.getElementById('nav-settings');
    const navAwaitingConfirmation = document.getElementById('nav-awaiting-confirmation');
    const navTaskPool = document.getElementById('nav-task-pool');
    const navReports = document.getElementById('nav-reports');

    console.log('Elementos do menu encontrados:', {
        'nav-all-solicitations': !!navAllSolicitations,
        'nav-pending-approvals': !!navPendingApprovals,
        'nav-financial-management': !!navFinancialManagement,
        'nav-manager-reviews': !!navManagerReviews,
        'nav-purchasing-manager': !!navPurchasingManager,
        'nav-suppliers': !!navSuppliers,
        'nav-products': !!navProducts,
        'nav-tool-loans': !!navToolLoans,
        'nav-settings': !!navSettings,
        'nav-awaiting-confirmation': !!navAwaitingConfirmation,
        'nav-task-pool': !!navTaskPool
    });

    // Resetar todos os menus (ocultar)
    [navAllSolicitations, navPendingApprovals, navFinancialManagement, navManagerReviews,
     navPurchasingManager, navSuppliers, navProducts, navToolLoans, navSettings, navAwaitingConfirmation, navTaskPool].forEach(el => {
        if (el) el.style.display = 'none';
    });

    // Todas as Solicitações - disponível para níveis 3, 4, 5, admins e quem tem permissão explícita
    if (userPermissions.can_view_all_solicitations || userPermissions.is_admin || 
        [3, 4, 5].includes(userPermissions.approval_level)) {
        if (navAllSolicitations) {
            navAllSolicitations.style.display = 'block';
            console.log('✓ Mostrando: Todas Solicitações');
        }
    }

    // Cotações Pendentes para nível 3 (Compras) e Admin
    if (userPermissions.approval_level === 3 || userPermissions.is_admin) {
        if (navPendingApprovals) {
            navPendingApprovals.style.display = 'block';
            console.log('✓ Mostrando: Aguardando Cotação (Compras)');
        }
    }

    // Aguardando Confirmação para nível 2 (Gestor)
    if (userPermissions.approval_level === 2 || userPermissions.is_admin) {
        if (navAwaitingConfirmation) {
            navAwaitingConfirmation.style.display = 'block';
            console.log('✓ Mostrando: Pré Solicitação (Gestor)');
        }
    }

    // Revisões Gerenciais para nível 4 (Gerência)
    if (userPermissions.can_approve && (userPermissions.approval_level === 4 || userPermissions.is_admin)) {
        if (navManagerReviews) {
            navManagerReviews.style.display = 'block';
            console.log('✓ Mostrando: Revisões Gerenciais');
        }
    }

    // Gerência de Compras para nível 4
    if (userPermissions.approval_level === 4 || userPermissions.is_admin) {
        if (navPurchasingManager) {
            navPurchasingManager.style.display = 'block';
            console.log('✓ Mostrando: Gerência de Compras');
        }
    }

    // Gestão Financeira para nível 5, admin e nível 3 quando habilitado
    if (userPermissions.approval_level === 5 || userPermissions.is_admin || (allowLevel3FinancialAccess && userPermissions.approval_level === 3)) {
        if (navFinancialManagement) {
            navFinancialManagement.style.display = 'block';
            console.log('✓ Mostrando: Gestão Financeira');
        }
    }

    // Fornecedores e Produtos para nível 3 (Compras), nível 4 (Gerência Compras) e Admin
    if (userPermissions.approval_level === 3 || userPermissions.approval_level === 4 || userPermissions.is_admin) {
        if (userPermissions.can_manage_items || userPermissions.is_admin) {
            if (navSuppliers) {
                navSuppliers.style.display = 'block';
                console.log('✓ Mostrando: Fornecedores');
            }
            if (navProducts) {
                navProducts.style.display = 'block';
                console.log('✓ Mostrando: Produtos');
            }
        }
    }

    // Empréstimo de Ferramentas: disponível para qualquer usuário autenticado
    if (navToolLoans) {
        navToolLoans.style.display = 'block';
        console.log('✓ Mostrando: Empréstimo de Ferramentas');
    }

    // Garantia explícita para administrador visualizar módulos operacionais
    if (userPermissions.is_admin) {
        if (navToolLoans) navToolLoans.style.display = 'block';
        if (navProducts) navProducts.style.display = 'block';
        if (navSuppliers) navSuppliers.style.display = 'block';
        if (navFinancialManagement) navFinancialManagement.style.display = 'block';
        console.log('✓ Garantia admin: módulos estratégicos habilitados');
    }

    // Pool de Tarefas para nível 2 (Gestor) e nível 3 (Compras)
    if (userPermissions.approval_level === 2 || userPermissions.approval_level === 3 || userPermissions.is_admin) {
        if (navTaskPool) {
            navTaskPool.style.display = 'block';
            console.log('✓ Mostrando: Pool de Tarefas');
        }
    }

    // Relatórios - disponível para todos os usuários autenticados
    if (navReports) {
        navReports.style.display = 'block';
        console.log('✓ Mostrando: Relatórios');
    }

    // Configurações apenas para Admin
    if (userPermissions.is_admin) {
        if (navSettings) {
            navSettings.style.display = 'block';
            console.log('✓ Mostrando: Configurações');
        }
    }

    console.log('=== UI ATUALIZADA COM SUCESSO ===');
}

async function login(event) {
    event.preventDefault();

    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    const errorDiv = document.getElementById('error-message');

    try {
        const formData = new FormData();
        formData.append('username', username);
        formData.append('password', password);

        const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
            method: 'POST',
            body: formData
        });

        const data = await response.json();

        if (response.ok) {
            localStorage.setItem('token', data.access_token);
            console.log('Login bem-sucedido, redirecionando...');
            window.location.href = '/';
        } else {
            errorDiv.textContent = data.detail || 'Erro ao fazer login';
            errorDiv.style.display = 'block';
        }
    } catch (error) {
        console.error('Erro ao fazer login:', error);
        errorDiv.textContent = 'Erro de conexão. Tente novamente.';
        errorDiv.style.display = 'block';
    }
}

function logout() {
    localStorage.removeItem('token');
    window.location.href = '/login';
}

// ===========================
// NOTIFICAÇÕES
// ===========================
async function loadNotifications() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/notifications`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            console.error('Erro ao carregar notificações');
            return;
        }

        const notifications = await response.json();
        console.log('Notificações carregadas:', notifications.length);
        
        const notificationsList = document.getElementById('notifications-list');
        const badge = document.getElementById('notification-badge');
        
        console.log('Badge element:', badge ? 'encontrado' : 'NÃO ENCONTRADO');

        if (!notificationsList) {
            console.log('Lista de notificações não encontrada');
            return;
        }

        if (notifications.length === 0) {
            notificationsList.innerHTML = '<div class="dropdown-item text-center text-muted">Nenhuma notificação</div>';
            if (badge) badge.style.display = 'none';
            return;
        }

        const unreadCount = notifications.filter(n => !n.is_read).length;
        console.log('Notificações não lidas:', unreadCount);
        
        if (badge) {
            if (unreadCount > 0) {
                badge.textContent = unreadCount;
                badge.style.display = 'inline-block';
                console.log('Badge atualizado:', unreadCount);
            } else {
                badge.style.display = 'none';
            }
        }

        notificationsList.innerHTML = notifications.map(notif => `
            <div class="notification-item ${notif.is_read ? '' : 'unread'}" onclick="markNotificationAsRead(${notif.id})">
                <strong>${notif.title}</strong>
                <p class="mb-1">${notif.message}</p>
                <small class="text-muted">${formatDate(notif.created_at)}</small>
            </div>
        `).join('');

    } catch (error) {
        console.error('Erro ao carregar notificações:', error);
    }
}

async function markNotificationAsRead(notificationId) {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        await fetch(`${API_BASE_URL}/api/notifications/${notificationId}/read`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        loadNotifications();
    } catch (error) {
        console.error('Erro ao marcar notificação como lida:', error);
    }
}

async function markAllAsRead() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        await fetch(`${API_BASE_URL}/api/notifications/mark-all-read`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        loadNotifications();
    } catch (error) {
        console.error('Erro ao marcar todas como lidas:', error);
    }
}

// ===========================
// NAVEGAÇÃO
// ===========================
function showView(viewName, event) {
    if (event) {
        event.preventDefault();
    }

    const allViews = [
        'dashboard-content',
        'my-solicitations-content',
        'all-solicitations-content',
        'pending-approvals-content',
        'financial-management-content',
        'manager-reviews-content',
        'awaiting-confirmation-content',
        'purchasing-manager-content',
        'suppliers-content',
        'products-content',
        'tool-loans-content',
        'task-pool-content',
        'reports-content',
        'settings-content'
    ];

    allViews.forEach(view => {
        const el = document.getElementById(view);
        if (el) el.style.display = 'none';
    });

    document.querySelectorAll('.sidebar .nav-link').forEach(link => {
        link.classList.remove('active');
    });

    const viewMap = {
        'dashboard': 'dashboard-content',
        'my-solicitations': 'my-solicitations-content',
        'all-solicitations': 'all-solicitations-content',
        'pending-approvals': 'pending-approvals-content',
        'financial-management': 'financial-management-content',
        'manager-reviews': 'manager-reviews-content',
        'awaiting-confirmation': 'awaiting-confirmation-content',
        'purchasing-manager': 'purchasing-manager-content',
        'suppliers': 'suppliers-content',
        'products': 'products-content',
        'tool-loans': 'tool-loans-content',
        'task-pool': 'task-pool-content',
        'reports': 'reports-content',
        'settings': 'settings-content'
    };

    const contentId = viewMap[viewName];
    if (contentId) {
        const contentEl = document.getElementById(contentId);
        if (contentEl) contentEl.style.display = 'block';
    }

    if (event && event.target) {
        event.target.classList.add('active');
    }

    const loadFunctions = {
        'dashboard': loadDashboard,
        'my-solicitations': loadMySolicitations,
        'all-solicitations': loadAllSolicitationsWithFilters,
        'pending-approvals': loadPendingApprovals,
        'financial-management': loadScheduledReleases,
        'manager-reviews': loadManagerReviews,
        'awaiting-confirmation': loadAwaitingConfirmation,
        'purchasing-manager': loadPurchasingManagerView,
        'suppliers': loadSuppliersMain,
        'products': loadItemsMain,
        'tool-loans': loadToolLoansModule,
        'task-pool': loadTaskPool,
        'reports': loadReports,
        'settings': loadApprovalLimits
    };

    const loadFn = loadFunctions[viewName];
    if (loadFn) {
        loadFn();
    }
}

// Função para trocar entre abas das configurações
function showSettingsTab(tabName) {
    // Esconder todas as abas
    const tabs = ['general-settings', 'users-tab', 'roles-tab', 'departments-tab', 'approval-levels-tab', 'suppliers-settings-tab', 'items-settings-tab'];
    tabs.forEach(tab => {
        const el = document.getElementById(tab);
        if (el) el.style.display = 'none';
    });

    // Mostrar a aba selecionada
    const selectedTab = document.getElementById(`${tabName}-tab`) || document.getElementById(tabName);
    if (selectedTab) selectedTab.style.display = 'block';

    // Carregar dados da aba
    const loadFunctions = {
        'general-settings': loadGeneralSettings,
        'users': loadUsers,
        'roles': loadRoleFunctions,
        'departments': loadDepartments,
        'approval-levels': loadApprovalLimits,
        'suppliers-settings': loadSuppliersForSettings,
        'items-settings': loadItems
    };

    const loadFn = loadFunctions[tabName];
    if (loadFn) {
        loadFn();
    }
}


function formatCurrency(value) {
    return parseFloat(value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// ===========================
// DASHBOARD
// ===========================
async function loadDashboard() {
    console.log('=== INICIANDO loadDashboard ===');

    const token = localStorage.getItem('token');
    if (!token) {
        console.error('❌ Token não encontrado');
        return;
    }
    console.log('✓ Token encontrado');

    const container = document.getElementById('dashboard-cards');
    if (!container) {
        console.error('❌ Container dashboard-cards não encontrado no DOM');
        console.log('Elementos disponíveis no DOM:', document.querySelectorAll('[id]').length);
        return;
    }
    console.log('✓ Container dashboard-cards encontrado');

    console.log('Inserindo spinner de carregamento...');
    container.innerHTML = '<div class="text-center py-5"><div class="spinner-border text-primary" role="status"></div><p class="mt-2">Carregando dashboard...</p></div>';

    try {
        console.log('Fazendo requisição para /api/dashboard/stats...');
        const response = await fetch(`${API_BASE_URL}/api/dashboard/stats`, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });

        console.log('✓ Resposta recebida. Status:', response.status);

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            console.error('❌ Erro na resposta:', errorData);
            throw new Error(errorData.detail || 'Erro ao carregar dashboard');
        }

        const data = await response.json();
        console.log('✓ Dados do dashboard recebidos:', data);
        console.log('Chamando renderDashboard...');
        renderDashboard(data);
        console.log('✓ Dashboard renderizado com sucesso');
    } catch (error) {
        console.error('❌ Erro ao carregar dashboard:', error);
        container.innerHTML = '<div class="alert alert-danger">Erro ao carregar dashboard: ' + error.message + '<br><button class="btn btn-primary mt-2" onclick="loadDashboard()">Tentar Novamente</button></div>';
    }

    console.log('=== FIM loadDashboard ===');
}

function renderDashboard(data) {
    const container = document.getElementById('dashboard-cards');
    if (!container) return;

    const { user, stats, permissions } = data;
    let cardsHTML = '';

    cardsHTML += `
        <div class="col-12 mb-4">
            <div class="alert alert-primary d-flex align-items-center" role="alert">
                <i class="fas fa-user-circle fa-2x me-3"></i>
                <div>
                    <h5 class="mb-1">Bem-vindo(a), ${user.name}!</h5>
                    <small>Perfil: ${user.role} | Nível: ${user.level} ${user.is_admin ? '(Administrador)' : ''}</small>
                </div>
            </div>
        </div>
    `;

    cardsHTML += `<div class="col-12 mb-3"><h5 class="text-muted"><i class="fas fa-clipboard-list me-2"></i>Minhas Estatísticas</h5></div>`;
    cardsHTML += `
        <div class="col-md-3 col-6 mb-3">
            <div class="card dashboard-card h-100 border-0 shadow-sm" onclick="showView('my-solicitations')" style="cursor:pointer">
                <div class="card-body text-center">
                    <div class="rounded-circle bg-primary bg-opacity-10 d-inline-flex p-3 mb-3">
                        <i class="fas fa-file-alt fa-2x text-primary"></i>
                    </div>
                    <h3 class="mb-1">${stats.my_total}</h3>
                    <p class="text-muted mb-0">Total Solicitações</p>
                </div>
            </div>
        </div>
        <div class="col-md-3 col-6 mb-3">
            <div class="card dashboard-card h-100 border-0 shadow-sm" onclick="showView('my-solicitations')" style="cursor:pointer">
                <div class="card-body text-center">
                    <div class="rounded-circle bg-warning bg-opacity-10 d-inline-flex p-3 mb-3">
                        <i class="fas fa-clock fa-2x text-warning"></i>
                    </div>
                    <h3 class="mb-1">${stats.my_pending}</h3>
                    <p class="text-muted mb-0">Pendentes</p>
                </div>
            </div>
        </div>
        <div class="col-md-3 col-6 mb-3">
            <div class="card dashboard-card h-100 border-0 shadow-sm" onclick="showView('my-solicitations')" style="cursor:pointer">
                <div class="card-body text-center">
                    <div class="rounded-circle bg-success bg-opacity-10 d-inline-flex p-3 mb-3">
                        <i class="fas fa-check-circle fa-2x text-success"></i>
                    </div>
                    <h3 class="mb-1">${stats.my_approved}</h3>
                    <p class="text-muted mb-0">Aprovadas</p>
                </div>
            </div>
        </div>
        <div class="col-md-3 col-6 mb-3">
            <div class="card dashboard-card h-100 border-0 shadow-sm" onclick="showView('my-solicitations')" style="cursor:pointer">
                <div class="card-body text-center">
                    <div class="rounded-circle bg-danger bg-opacity-10 d-inline-flex p-3 mb-3">
                        <i class="fas fa-times-circle fa-2x text-danger"></i>
                    </div>
                    <h3 class="mb-1">${stats.my_rejected}</h3>
                    <p class="text-muted mb-0">Rejeitadas</p>
                </div>
            </div>
        </div>
    `;

    cardsHTML += `<div class="col-12 mb-3 mt-4"><h5 class="text-muted"><i class="fas fa-th-large me-2"></i>Acesso Rápido</h5></div>`;

    if (permissions.can_view_my_solicitations) {
        cardsHTML += `
            <div class="col-lg-3 col-md-4 col-6 mb-3">
                <div class="card menu-card h-100 border-0 shadow-sm" onclick="showView('my-solicitations')" style="cursor:pointer">
                    <div class="card-body text-center py-4">
                        <i class="fas fa-list fa-3x text-primary mb-3"></i>
                        <h6 class="mb-0">Minhas Solicitações</h6>
                    </div>
                </div>
            </div>
        `;
    }

    if (permissions.can_view_all_solicitations) {
        cardsHTML += `
            <div class="col-lg-3 col-md-4 col-6 mb-3">
                <div class="card menu-card h-100 border-0 shadow-sm" onclick="showView('all-solicitations')" style="cursor:pointer">
                    <div class="card-body text-center py-4">
                        <i class="fas fa-list-alt fa-3x text-info mb-3"></i>
                        <h6 class="mb-0">Todas Solicitações</h6>
                    </div>
                </div>
            </div>
        `;
    }

    // Cotações Pendentes para nível 3 (Compras) e Admin
    if (user.level === 3 || user.is_admin) {
        cardsHTML += `
            <div class="col-lg-3 col-md-4 col-6 mb-3">
                <div class="card menu-card h-100 border-0 shadow-sm position-relative" onclick="showView('pending-approvals')" style="cursor:pointer">
                    <div class="card-body text-center py-4">
                        <i class="fas fa-file-invoice-dollar fa-3x text-warning mb-3"></i>
                        <h6 class="mb-0">Aguardando Cotação</h6>
                        ${stats.pending_approvals > 0 ? `<span class="position-absolute top-0 end-0 badge bg-danger m-2">${stats.pending_approvals}</span>` : ''}
                    </div>
                </div>
            </div>
        `;
    }

    // Card Pré Solicitação para Nível 2
    if (user.level === 2 || user.is_admin) {
        cardsHTML += `
            <div class="col-lg-3 col-md-4 col-6 mb-3">
                <div class="card menu-card h-100 border-0 shadow-sm position-relative" onclick="showView('awaiting-confirmation')" style="cursor:pointer">
                    <div class="card-body text-center py-4">
                        <i class="fas fa-clipboard-check fa-3x text-warning mb-3"></i>
                        <h6 class="mb-0">Pré Solicitação</h6>
                        ${stats.awaiting_confirmation > 0 ? `<span class="position-absolute top-0 end-0 badge bg-warning m-2">${stats.awaiting_confirmation}</span>` : ''}
                    </div>
                </div>
            </div>
        `;
    }

    if (permissions.can_view_manager_reviews && user.level !== 5) {
        cardsHTML += `
            <div class="col-lg-3 col-md-4 col-6 mb-3">
                <div class="card menu-card h-100 border-0 shadow-sm" onclick="showView('manager-reviews')" style="cursor:pointer">
                    <div class="card-body text-center py-4">
                        <i class="fas fa-clipboard-check fa-3x text-purple mb-3" style="color: #6f42c1;"></i>
                        <h6 class="mb-0">Revisões Gerenciais</h6>
                    </div>
                </div>
            </div>
        `;
    }

    if (permissions.can_view_financial) {
        cardsHTML += `
            <div class="col-lg-3 col-md-4 col-6 mb-3">
                <div class="card menu-card h-100 border-0 shadow-sm" onclick="showView('financial-management')" style="cursor:pointer">
                    <div class="card-body text-center py-4">
                        <i class="fas fa-dollar-sign fa-3x text-success mb-3"></i>
                        <h6 class="mb-0">Gestão Financeira</h6>
                    </div>
                </div>
            </div>
        `;
    }

    // Card para Nível 4 - Avaliar Cotações
    if (user.level === 4 || user.is_admin) {
        cardsHTML += `
            <div class="col-lg-3 col-md-4 col-6 mb-3">
                <div class="card menu-card h-100 border-0 shadow-sm position-relative" onclick="showView('purchasing-manager')" style="cursor:pointer">
                    <div class="card-body text-center py-4">
                        <i class="fas fa-clipboard-check fa-3x text-info mb-3"></i>
                        <h6 class="mb-0">Avaliar Cotações</h6>
                        ${stats.pending_level4 > 0 ? `<span class="position-absolute top-0 end-0 badge bg-danger m-2">${stats.pending_level4}</span>` : ''}
                    </div>
                </div>
            </div>
        `;
    }

    // Fornecedores e Produtos para nível 3, 4 (Compras) e Admin
    const canAccessSuppliers = user.is_admin || user.level === 3 || user.level === 4;
    const canAccessProducts = user.is_admin || user.level === 3 || user.level === 4;

    if (canAccessSuppliers && permissions.can_view_suppliers) {
        cardsHTML += `
            <div class="col-lg-3 col-md-4 col-6 mb-3">
                <div class="card menu-card h-100 border-0 shadow-sm" onclick="showView('suppliers')" style="cursor:pointer">
                    <div class="card-body text-center py-4">
                        <i class="fas fa-truck fa-3x text-secondary mb-3"></i>
                        <h6 class="mb-0">Fornecedores</h6>
                    </div>
                </div>
            </div>
        `;
    }

    if (canAccessProducts && permissions.can_view_products) {
        cardsHTML += `
            <div class="col-lg-3 col-md-4 col-6 mb-3">
                <div class="card menu-card h-100 border-0 shadow-sm" onclick="showView('products')" style="cursor:pointer">
                    <div class="card-body text-center py-4">
                        <i class="fas fa-box fa-3x text-orange mb-3" style="color: #fd7e14;"></i>
                        <h6 class="mb-0">Produtos e Serviços</h6>
                    </div>
                </div>
            </div>
        `;
    }

    // Módulo de empréstimos no dashboard para acesso rápido
    cardsHTML += `
        <div class="col-lg-3 col-md-4 col-6 mb-3">
            <div class="card menu-card h-100 border-0 shadow-sm" onclick="showView('tool-loans')" style="cursor:pointer">
                <div class="card-body text-center py-4">
                    <i class="fas fa-toolbox fa-3x text-primary mb-3"></i>
                    <h6 class="mb-0">Empréstimos</h6>
                </div>
            </div>
        </div>
    `;

    if (permissions.can_view_settings) {
        cardsHTML += `
            <div class="col-lg-3 col-md-4 col-6 mb-3">
                <div class="card menu-card h-100 border-0 shadow-sm" onclick="showView('settings')" style="cursor:pointer">
                    <div class="card-body text-center py-4">
                        <i class="fas fa-cog fa-3x text-dark mb-3"></i>
                        <h6 class="mb-0">Configurações</h6>
                    </div>
                </div>
            </div>
        `;
    }

    // My Tasks Widget para níveis 2 e 3
    if (user.level === 2 || user.level === 3) {
        cardsHTML += `
            <div class="col-12 mb-3 mt-4"><h5 class="text-muted"><i class="fas fa-tasks me-2"></i>Minhas Tarefas do Pool</h5></div>
            <div class="col-12 mb-3">
                <div class="card border-0 shadow-sm">
                    <div class="card-body">
                        <div class="d-flex justify-content-between align-items-center mb-3">
                            <div>
                                <i class="fas fa-hand-paper text-primary me-2"></i>
                                <span class="fw-bold" id="dashboard-my-tasks-count">0</span> tarefas atribuídas a mim
                            </div>
                            <button class="btn btn-sm btn-primary" onclick="showView('task-pool')">
                                <i class="fas fa-tasks me-1"></i>Ver Pool
                            </button>
                        </div>
                        <div id="dashboard-my-tasks-list" class="small">
                            <div class="text-muted">Carregando...</div>
                        </div>
                    </div>
                </div>
            </div>
        `;
        // Load my tasks widget data
        loadMyTasksWidget();
    }

    if (user.is_admin || user.level >= 4) {
        cardsHTML += `
            <div class="col-12 mb-3 mt-4"><h5 class="text-muted"><i class="fas fa-chart-bar me-2"></i>Visão Geral do Sistema</h5></div>
            <div class="col-md-3 col-6 mb-3">
                <div class="card h-100 border-0 shadow-sm bg-primary text-white">
                    <div class="card-body text-center">
                        <h2 class="mb-1">${stats.total_solicitations}</h2>
                        <p class="mb-0 opacity-75">Total Geral</p>
                    </div>
                </div>
            </div>
            <div class="col-md-3 col-6 mb-3">
                <div class="card h-100 border-0 shadow-sm bg-warning text-dark">
                    <div class="card-body text-center">
                        <h2 class="mb-1">${stats.total_pending}</h2>
                        <p class="mb-0 opacity-75">Pendentes</p>
                    </div>
                </div>
            </div>
            <div class="col-md-3 col-6 mb-3">
                <div class="card h-100 border-0 shadow-sm bg-success text-white">
                    <div class="card-body text-center">
                        <h2 class="mb-1">${stats.total_approved}</h2>
                        <p class="mb-0 opacity-75">Aprovadas</p>
                    </div>
                </div>
            </div>
        `;

        if (user.is_admin || user.level >= 5) {
            cardsHTML += `
                <div class="col-md-3 col-6 mb-3">
                    <div class="card h-100 border-0 shadow-sm bg-info text-white">
                        <div class="card-body text-center">
                            <h2 class="mb-1">R$ ${formatCurrency(stats.total_value)}</h2>
                            <p class="mb-0 opacity-75">Valor Total</p>
                        </div>
                    </div>
                </div>
            `;
        }

        // Métricas por Nível de Aprovação
        if (stats.by_level) {
            cardsHTML += `
                <div class="col-12 mb-3 mt-4"><h5 class="text-muted"><i class="fas fa-layer-group me-2"></i>Fila por Nível de Aprovação</h5></div>
                <div class="col-12 mb-3">
                    <div class="card border-0 shadow-sm">
                        <div class="card-body">
                            <div class="row text-center">
                                <div class="col">
                                    <div class="border-end">
                                        <h4 class="mb-0 text-primary">${stats.by_level.level_1 || 0}</h4>
                                        <small class="text-muted">Nível 1</small>
                                    </div>
                                </div>
                                <div class="col">
                                    <div class="border-end">
                                        <h4 class="mb-0 text-warning">${stats.by_level.level_2 || 0}</h4>
                                        <small class="text-muted">Nível 2</small>
                                    </div>
                                </div>
                                <div class="col">
                                    <div class="border-end">
                                        <h4 class="mb-0 text-info">${stats.by_level.level_3 || 0}</h4>
                                        <small class="text-muted">Nível 3</small>
                                    </div>
                                </div>
                                <div class="col">
                                    <div class="border-end">
                                        <h4 class="mb-0 text-secondary">${stats.by_level.level_4 || 0}</h4>
                                        <small class="text-muted">Nível 4</small>
                                    </div>
                                </div>
                                <div class="col">
                                    <h4 class="mb-0 text-success">${stats.by_level.level_5 || 0}</h4>
                                    <small class="text-muted">Nível 5</small>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }

        // SLA e Task Pool
        cardsHTML += `
            <div class="col-12 mb-3 mt-4"><h5 class="text-muted"><i class="fas fa-exclamation-triangle me-2"></i>Monitoramento SLA e Tarefas</h5></div>
            <div class="col-md-3 col-6 mb-3">
                <div class="card h-100 border-0 shadow-sm ${stats.sla_critical > 0 ? 'border-danger border-2' : ''}">
                    <div class="card-body text-center">
                        <i class="fas fa-clock fa-2x ${stats.sla_critical > 0 ? 'text-danger' : 'text-warning'} mb-2"></i>
                        <h3 class="mb-0">${stats.sla_alerts || 0}</h3>
                        <small class="text-muted">Alertas SLA</small>
                        ${stats.sla_critical > 0 ? `<br><span class="badge bg-danger">${stats.sla_critical} críticos</span>` : ''}
                    </div>
                </div>
            </div>
            <div class="col-md-3 col-6 mb-3">
                <div class="card h-100 border-0 shadow-sm">
                    <div class="card-body text-center">
                        <i class="fas fa-tasks fa-2x text-primary mb-2"></i>
                        <h3 class="mb-0">${stats.task_pool_pending || 0}</h3>
                        <small class="text-muted">Tarefas Pendentes</small>
                    </div>
                </div>
            </div>
            <div class="col-md-3 col-6 mb-3">
                <div class="card h-100 border-0 shadow-sm">
                    <div class="card-body text-center">
                        <i class="fas fa-user-check fa-2x text-success mb-2"></i>
                        <h3 class="mb-0">${stats.task_pool_assigned || 0}</h3>
                        <small class="text-muted">Tarefas Atribuídas</small>
                    </div>
                </div>
            </div>
            <div class="col-md-3 col-6 mb-3">
                <div class="card h-100 border-0 shadow-sm">
                    <div class="card-body text-center">
                        <i class="fas fa-bell fa-2x text-info mb-2"></i>
                        <h3 class="mb-0">${stats.unread_notifications || 0}</h3>
                        <small class="text-muted">Notificações</small>
                    </div>
                </div>
            </div>
        `;
    }

    container.innerHTML = cardsHTML;
}

// ===========================
// MINHAS SOLICITAÇÕES
// ===========================
async function loadMySolicitations() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/my-solicitations`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            throw new Error('Erro ao carregar solicitações');
        }

        const solicitations = await response.json();
        renderMySolicitations(solicitations);
    } catch (error) {
        console.error('Erro ao carregar solicitações:', error);
    }
}

function renderMySolicitations(solicitations) {
    const tbody = document.getElementById('my-solicitations-table');
    if (!tbody) return;

    if (!solicitations || solicitations.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="text-center text-muted">
                    <i class="fas fa-inbox fa-3x mb-2"></i>
                    <p>Nenhuma solicitação criada ainda</p>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = solicitations.map(sol => {
        const canEdit = sol.status === 'pendente' || sol.status === 'em_analise';
        return `
            <tr>
                <td class="d-none d-md-table-cell">${sol.id}</td>
                <td>
                    <div class="fw-bold">${sol.title}</div>
                    <small class="text-muted d-md-none">
                        #${sol.id} | ${sol.category}<br>
                        R$ ${parseFloat(sol.total_value).toFixed(2)} | ${formatDate(sol.created_at)}
                    </small>
                </td>
                <td class="d-none d-lg-table-cell">${sol.category}</td>
                <td class="d-none d-md-table-cell">R$ ${parseFloat(sol.total_value).toFixed(2)}</td>
                <td class="d-none d-sm-table-cell"><span class="badge badge-priority bg-${getPriorityColor(sol.priority)}">${sol.priority.toUpperCase()}</span></td>
                <td><span class="badge bg-${getStatusColor(sol.status)}">${getStatusLabel(sol.status)}</span></td>
                <td class="d-none d-lg-table-cell">${formatDate(sol.created_at)}</td>
                <td>
                    <div class="btn-group-vertical btn-group-sm d-md-none">
                        <button class="btn btn-info btn-sm" onclick="viewSolicitationDetails(${sol.id})" title="Ver">
                            <i class="fas fa-eye"></i>
                        </button>
                        ${canEdit ? `
                            <button class="btn btn-sm btn-warning" onclick="editMySolicitation(${sol.id})" title="Editar">
                                <i class="fas fa-edit"></i>
                            </button>
                        ` : ''}
                    </div>
                    <div class="btn-group d-none d-md-inline-flex">
                        <button class="btn btn-sm btn-info" onclick="viewSolicitationDetails(${sol.id})" title="Ver Detalhes">
                            <i class="fas fa-eye"></i>
                        </button>
                        ${canEdit ? `
                            <button class="btn btn-sm btn-warning" onclick="editMySolicitation(${sol.id})" title="Editar">
                                <i class="fas fa-edit"></i>
                            </button>
                        ` : ''}
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

async function showNewSolicitationForm() {
    const formContainer = document.getElementById('new-solicitation-form-container');
    if (!formContainer) {
        console.error('Container do formulário não encontrado');
        return;
    }

    // Resetar formulário
    const form = document.getElementById('solicitation-form-inline');
    if (form) form.reset();

    // Limpar ID (modo criação)
    const idField = document.getElementById('solicitation-id-inline');
    if (idField) idField.value = '';

    // Atualizar título do formulário
    const formTitle = formContainer.querySelector('.card-header h5');
    if (formTitle) {
        formTitle.innerHTML = '<i class="fas fa-plus-circle me-2"></i>Nova Solicitação';
    }

    // Mostrar formulário primeiro
    formContainer.style.display = 'block';

    // Carregar categorias e destinos em paralelo
    await Promise.all([
        loadCategoriesForSolicitation('category-inline'),
        loadDestinationsForSolicitation('destination-inline')
    ]);

    // Scroll para o formulário
    formContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function hideNewSolicitationForm() {
    const formContainer = document.getElementById('new-solicitation-form-container');
    if (formContainer) {
        formContainer.style.display = 'none';
    }
    // Limpar foto do produto ao fechar
    clearProductPhoto('inline');
}

// ===========================
// UPLOAD DE FOTO DO PRODUTO
// ===========================
function handleProductPhotoSelect(event, formId) {
    const file = event.target.files[0];
    if (!file) return;

    // Validar tipo de arquivo
    if (!file.type.startsWith('image/')) {
        showWarning('Por favor, selecione um arquivo de imagem válido');
        event.target.value = '';
        return;
    }

    // Validar tamanho (máximo 10MB)
    const maxSize = 10 * 1024 * 1024;
    if (file.size > maxSize) {
        showWarning('A imagem é muito grande. O tamanho máximo é 10MB');
        event.target.value = '';
        return;
    }

    // Converter para base64 e exibir preview
    const reader = new FileReader();
    reader.onload = function(e) {
        const base64Data = e.target.result;
        
        if (formId === 'inline') {
            productPhotoDataInline = base64Data;
            productPhotoNameInline = file.name;
        }

        showProductPhotoPreview(formId, base64Data, file.name);
    };
    reader.readAsDataURL(file);
}

function showProductPhotoPreview(formId, base64Data, fileName) {
    const previewContainer = document.getElementById(`product-photo-preview-${formId}`);
    if (!previewContainer) return;

    previewContainer.innerHTML = `
        <div class="d-flex align-items-center gap-2 p-2 border rounded bg-light">
            <img src="${base64Data}" alt="Preview" style="max-width: 80px; max-height: 80px; object-fit: cover; border-radius: 4px;">
            <div class="flex-grow-1">
                <small class="text-muted d-block">${escapeHtml(fileName)}</small>
                <small class="text-success"><i class="fas fa-check-circle me-1"></i>Foto selecionada</small>
            </div>
            <button type="button" class="btn btn-sm btn-outline-danger" onclick="clearProductPhoto('${formId}')">
                <i class="fas fa-times"></i>
            </button>
        </div>
    `;
}

function clearProductPhoto(formId) {
    // Limpar variáveis
    if (formId === 'inline') {
        productPhotoDataInline = null;
        productPhotoNameInline = null;
    }

    // Limpar input file
    const fileInput = document.getElementById(`product-photo-${formId}`);
    if (fileInput) {
        fileInput.value = '';
    }

    // Limpar preview
    const previewContainer = document.getElementById(`product-photo-preview-${formId}`);
    if (previewContainer) {
        previewContainer.innerHTML = '';
    }
}

function openCameraCapture(formId) {
    // Criar input temporário para captura de câmera
    const tempInput = document.createElement('input');
    tempInput.type = 'file';
    tempInput.accept = 'image/*';
    tempInput.capture = 'environment';
    
    tempInput.onchange = function(e) {
        // Passar o arquivo para a função de tratamento
        handleProductPhotoSelect(e, formId);
        
        // Atualizar o input principal com o arquivo selecionado
        const mainInput = document.getElementById(`product-photo-${formId}`);
        if (mainInput && e.target.files.length > 0) {
            const dataTransfer = new DataTransfer();
            dataTransfer.items.add(e.target.files[0]);
            mainInput.files = dataTransfer.files;
        }
    };
    
    tempInput.click();
}

async function uploadProductPhoto(solicitationId, base64Data, fileName) {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}/attachments`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                file_name: fileName || 'foto_produto.jpg',
                file_path: base64Data,  // Backend expects file_path for base64 data
                file_type: 'product_photo',
                description: 'Foto do produto anexada na criação da solicitação'
            })
        });

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.detail || 'Erro ao enviar foto');
        }

        console.log('Foto do produto enviada com sucesso');
        return await response.json();
    } catch (error) {
        console.error('Erro ao enviar foto do produto:', error);
        throw error;
    }
}

// Expor funções para uso em eventos HTML
window.handleProductPhotoSelect = handleProductPhotoSelect;
window.clearProductPhoto = clearProductPhoto;
window.openCameraCapture = openCameraCapture;

async function editMySolicitation(solicitationId) {
    const token = localStorage.getItem('token');
    if (!token) {
        showError('Sessão expirada. Faça login novamente.');
        return;
    }

    try {
        // Buscar dados da solicitação
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao carregar solicitação');

        const data = await response.json();
        const sol = data.solicitation;

        // Carregar categorias e destinos antes de preencher
        await Promise.all([
            loadCategoriesForSolicitation('category-inline'),
            loadDestinationsForSolicitation('destination-inline')
        ]);

        // Preencher formulário inline
        document.getElementById('solicitation-id-inline').value = sol.id;
        document.getElementById('title-inline').value = sol.title;
        document.getElementById('category-inline').value = sol.category;
        document.getElementById('destination-inline').value = sol.destination_id || '';
        document.getElementById('description-inline').value = sol.description;
        document.getElementById('priority-inline').value = sol.priority;
        document.getElementById('expected_delivery-inline').value = sol.expected_delivery || '';
        document.getElementById('justification-inline').value = sol.justification;
        document.getElementById('observations-inline').value = sol.observations || '';


        // Preencher itens se existirem
        if (data.items && data.items.length > 0) {
            const itemsContainer = document.getElementById('items-container-inline');
            const itemsSection = document.getElementById('items-section-inline');

            if (itemsContainer && itemsSection) {
                itemsSection.style.display = 'block';
                itemsContainer.innerHTML = '';

                data.items.forEach(item => {
                    addItemInline();
                    const lastItem = itemsContainer.lastElementChild;
                    if (lastItem) {
                        lastItem.querySelector('.item-name').value = item.item_name;
                        lastItem.querySelector('.item-description').value = item.description || '';
                        lastItem.querySelector('.item-quantity').value = item.quantity;
                        lastItem.querySelector('.item-price').value = item.unit_price;
                        lastItem.querySelector('.item-supplier').value = item.supplier || '';
                    }
                });

                calculateTotalInline();
            }
        }

        // Atualizar título do formulário
        const formContainer = document.getElementById('new-solicitation-form-container');
        const formTitle = formContainer.querySelector('.card-header h5');
        if (formTitle) {
            formTitle.innerHTML = `<i class="fas fa-edit me-2"></i>Editar Solicitação #${sol.id}`;
        }

        // Mostrar formulário
        formContainer.style.display = 'block';

        // Scroll para o formulário
        formContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });

    } catch (error) {
        console.error('Erro ao carregar solicitação para edição:', error);
        showError('Erro ao carregar solicitação para edição');
    }
}

async function loadDepartmentsForSolicitation(selectId) {
    const token = localStorage.getItem('token');
    if (!token) {
        console.warn('Token não encontrado');
        return;
    }

    const select = document.getElementById(selectId);
    if (!select) {
        console.warn(`Select com ID ${selectId} não encontrado`);
        return;
    }

    try {
        console.log('Carregando departamentos...');
        const response = await fetch(`${API_BASE_URL}/api/departments`, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });

        console.log('Resposta departamentos:', response.status);

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            console.error('Erro ao carregar departamentos:', errorData);
            throw new Error(errorData.detail || 'Erro ao carregar departamentos');
        }

        const departments = await response.json();
        console.log('Departamentos carregados:', departments);

        if (!departments || departments.length === 0) {
            select.innerHTML = '<option value="">Nenhum departamento disponível</option>';
            return;
        }

        select.innerHTML = '<option value="">Selecione um departamento...</option>' +
            departments.map(dept =>
                `<option value="${dept.id}">${dept.name}</option>`
            ).join('');
    } catch (error) {
        console.error('Erro ao carregar departamentos:', error);
        select.innerHTML = '<option value="">Erro ao carregar departamentos</option>';
        showError('Erro ao carregar departamentos. Por favor, recarregue a página.');
    }
}

async function loadCategoriesForSolicitation(selectId) {
    const token = localStorage.getItem('token');
    if (!token) {
        console.warn('Token não encontrado');
        return;
    }

    const select = document.getElementById(selectId);
    if (!select) {
        console.warn(`Select com ID ${selectId} não encontrado`);
        return;
    }

    try {
        console.log('Carregando categorias...');
        const response = await fetch(`${API_BASE_URL}/api/categories`, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });

        console.log('Resposta categorias:', response.status);

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            console.error('Erro ao carregar categorias:', errorData);
            throw new Error(errorData.detail || 'Erro ao carregar categorias');
        }

        const categories = await response.json();
        console.log('Categorias carregadas:', categories);

        if (!categories || categories.length === 0) {
            select.innerHTML = '<option value="">Nenhuma categoria disponível</option>';
            return;
        }

        select.innerHTML = '<option value="">Selecione uma categoria...</option>' +
            categories.map(cat =>
                `<option value="${cat.name}">${cat.name}</option>`
            ).join('');
    } catch (error) {
        console.error('Erro ao carregar categorias:', error);
        select.innerHTML = '<option value="">Erro ao carregar categorias</option>';
    }
}

async function loadDestinationsForSolicitation(selectId) {
    const token = localStorage.getItem('token');
    if (!token) {
        console.warn('Token não encontrado');
        return;
    }

    const select = document.getElementById(selectId);
    if (!select) {
        console.warn(`Select com ID ${selectId} não encontrado`);
        return;
    }

    try {
        console.log('Carregando destinos...');
        const response = await fetch(`${API_BASE_URL}/api/destinations`, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });

        console.log('Resposta destinos:', response.status);

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            console.error('Erro ao carregar destinos:', errorData);
            throw new Error(errorData.detail || 'Erro ao carregar destinos');
        }

        const destinations = await response.json();
        console.log('Destinos carregados:', destinations);

        if (!destinations || destinations.length === 0) {
            select.innerHTML = '<option value="">Nenhum destino disponível</option>';
            return;
        }

        select.innerHTML = '<option value="">Selecione um destino...</option>' +
            destinations.map(dest =>
                `<option value="${dest.id}">${escapeHtml(dest.name)}</option>`
            ).join('');
    } catch (error) {
        console.error('Erro ao carregar destinos:', error);
        select.innerHTML = '<option value="">Erro ao carregar destinos</option>';
    }
}

function addItemInline() {
    const container = document.getElementById('items-container-inline');
    const itemsSection = document.getElementById('items-section-inline');

    if (!container || !itemsSection) return;

    itemsSection.style.display = 'block';

    const itemIndex = container.children.length;
    const itemDiv = document.createElement('div');
    itemDiv.className = 'card mb-3';
    itemDiv.innerHTML = `
        <div class="card-body">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <h6 class="mb-0">Item ${itemIndex + 1}</h6>
                <button type="button" class="btn btn-sm btn-danger" onclick="this.closest('.card').remove(); calculateTotalInline();">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
            <div class="row">
                <div class="col-md-6 mb-2">
                    <label class="form-label">Nome do Item *</label>
                    <input type="text" class="form-control item-name" required>
                </div>
                <div class="col-md-6 mb-2">
                    <label class="form-label">Fornecedor</label>
                    <input type="text" class="form-control item-supplier">
                </div>
            </div>
            <div class="row">
                <div class="col-md-12 mb-2">
                    <label class="form-label">Descrição</label>
                    <textarea class="form-control item-description" rows="2"></textarea>
                </div>
            </div>
            <div class="row">
                <div class="col-md-4 mb-2">
                    <label class="form-label">Quantidade *</label>
                    <input type="number" class="form-control item-quantity" min="1" value="1" required onchange="calculateTotalInline()">
                </div>
                <div class="col-md-4 mb-2">
                    <label class="form-label">Preço Unitário (R$) *</label>
                    <input type="number" class="form-control item-price" step="0.01" min="0" value="0" required onchange="calculateTotalInline()">
                </div>
                <div class="col-md-4 mb-2">
                    <label class="form-label">Total</label>
                    <input type="text" class="form-control item-total" readonly>
                </div>
            </div>
        </div>
    `;

    container.appendChild(itemDiv);
    calculateTotalInline();
}

function calculateTotalInline() {
    const container = document.getElementById('items-container-inline');
    if (!container) return;

    let total = 0;
    const items = container.querySelectorAll('.card');

    items.forEach(item => {
        const quantity = parseFloat(item.querySelector('.item-quantity').value) || 0;
        const price = parseFloat(item.querySelector('.item-price').value) || 0;
        const itemTotal = quantity * price;

        const totalInput = item.querySelector('.item-total');
        if (totalInput) {
            totalInput.value = `R$ ${itemTotal.toFixed(2)}`;
        }

        total += itemTotal;
    });

    const totalValueSpan = document.getElementById('total-value-inline');
    if (totalValueSpan) {
        totalValueSpan.textContent = formatCurrency(total);
    }
}

// Handler para submissão do formulário inline
document.addEventListener('DOMContentLoaded', function() {
    const formInline = document.getElementById('solicitation-form-inline');
    if (formInline) {
        formInline.addEventListener('submit', async function(e) {
            e.preventDefault();
            await submitSolicitationInline();
        });
    }

    // Listener para busca em tempo real em Todas as Solicitações
    const searchAllInput = document.getElementById('search-all-solicitations');
    if (searchAllInput) {
        searchAllInput.addEventListener('input', function() {
            filterAllSolicitations();
        });
    }

    const checkoutForm = document.getElementById('tool-checkout-form');
    if (checkoutForm) {
        checkoutForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            await submitToolCheckout();
        });
    }

    const inventoryForm = document.getElementById('internal-inventory-form');
    if (inventoryForm) {
        inventoryForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            await submitInternalInventoryForm();
        });
    }

    const checkinConfirmBtn = document.getElementById('checkin-confirm-btn');
    if (checkinConfirmBtn) {
        checkinConfirmBtn.addEventListener('click', async function() {
            await submitToolCheckinModal();
        });
    }

    const checkinForm = document.getElementById('tool-checkin-form');
    if (checkinForm) {
        checkinForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            await submitToolCheckinModal();
        });
    }

    // Carregar dashboard ao carregar a página
    if (window.location.pathname !== '/login') {
        checkAuth().then((isAuthenticated) => {
            if (isAuthenticated) {
                console.log('Autenticação bem-sucedida, carregando dashboard...');
                // Carregar configurações do sistema (cores, logo, etc.) imediatamente
                loadSystemSettings();
                // Garantir que o dashboard seja carregado após um pequeno delay
                setTimeout(() => {
                    console.log('Chamando loadDashboard()');
                    loadDashboard();
                }, 200);
                loadNotifications();
            }
        }).catch((error) => {
            console.error('Erro na autenticação:', error);
            window.location.href = '/login';
        });
    }
});

async function submitSolicitationInline() {
    const token = localStorage.getItem('token');
    if (!token) {
        showError('Sessão expirada. Faça login novamente.');
        return;
    }

    const solicitationId = document.getElementById('solicitation-id-inline').value;
    const title = document.getElementById('title-inline').value.trim();
    const category = document.getElementById('category-inline').value;
    const destinationId = document.getElementById('destination-inline').value;
    const description = document.getElementById('description-inline').value.trim();
    const priority = document.getElementById('priority-inline').value;
    const expectedDelivery = document.getElementById('expected_delivery-inline').value;
    const justification = document.getElementById('justification-inline').value.trim();
    const observations = document.getElementById('observations-inline').value.trim();

    // Validação de campos obrigatórios
    if (!title) {
        showWarning('Por favor, preencha o título da solicitação');
        document.getElementById('title-inline').focus();
        return;
    }

    if (!category) {
        showWarning('Por favor, selecione uma categoria');
        document.getElementById('category-inline').focus();
        return;
    }

    if (!destinationId) {
        showWarning('Por favor, selecione um destino');
        document.getElementById('destination-inline').focus();
        return;
    }

    if (!description) {
        showWarning('Por favor, preencha a descrição');
        document.getElementById('description-inline').focus();
        return;
    }

    if (!justification) {
        showWarning('Por favor, preencha a justificativa');
        document.getElementById('justification-inline').focus();
        return;
    }

    const data = {
        title: title,
        category: category,
        destination_id: parseInt(destinationId),
        description: description,
        priority: priority,
        expected_delivery: expectedDelivery || null,
        justification: justification,
        observations: observations || null,
        items: []
    };

    console.log('Enviando solicitação:', data);

    try {
        const url = solicitationId
            ? `${API_BASE_URL}/api/solicitations/${solicitationId}`
            : `${API_BASE_URL}/api/solicitations/`;

        const method = solicitationId ? 'PUT' : 'POST';

        const response = await fetch(url, {
            method: method,
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(data)
        });

        if (!response.ok) {
            const error = await response.json().catch(() => ({ detail: 'Erro desconhecido' }));
            console.error('Erro da API:', error);
            throw new Error(error.detail || 'Erro ao salvar solicitação');
        }

        const result = await response.json();
        console.log('Resposta da API:', result);

        // Se houver foto do produto, fazer upload como anexo
        if (result.solicitation_id && productPhotoDataInline) {
            try {
                await uploadProductPhoto(result.solicitation_id, productPhotoDataInline, productPhotoNameInline);
            } catch (photoError) {
                console.error('Erro ao enviar foto do produto:', photoError);
            }
        }

        showSuccess(solicitationId
            ? 'Solicitação atualizada com sucesso!'
            : 'Solicitação criada com sucesso!');

        // Limpar formulário e foto
        document.getElementById('solicitation-form-inline').reset();
        document.getElementById('solicitation-id-inline').value = '';
        clearProductPhoto('inline');

        // Ocultar formulário
        hideNewSolicitationForm();

        // Recarregar lista
        await loadMySolicitations();

    } catch (error) {
        console.error('Erro ao salvar solicitação:', error);
        showError('Erro ao salvar solicitação: ' + error.message);
    }
}

// ===========================
// AGUARDANDO CONFIRMAÇÃO (NÍVEL 2)
// ===========================
async function loadAwaitingConfirmation() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const tbody = document.getElementById('awaiting-confirmation-table');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="8" class="text-center"><div class="spinner-border text-primary" role="status"></div></td></tr>';

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/awaiting-confirmation`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            throw new Error('Erro ao carregar solicitações');
        }

        const solicitations = await response.json();
        renderAwaitingConfirmation(solicitations);
    } catch (error) {
        console.error('Erro ao carregar solicitações aguardando confirmação:', error);
        tbody.innerHTML = '<tr><td colspan="8" class="text-center text-danger">Erro ao carregar dados</td></tr>';
    }
}

function renderAwaitingConfirmation(solicitations) {
    const tbody = document.getElementById('awaiting-confirmation-table');
    if (!tbody) return;

    if (!solicitations || solicitations.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="text-center text-muted">
                    <i class="fas fa-check-circle fa-3x mb-2 text-success"></i>
                    <p>Nenhuma solicitação aguardando sua confirmação</p>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = solicitations.map(sol => `
        <tr>
            <td>${sol.id}</td>
            <td>
                <div class="fw-bold">${sol.title}</div>
                <small class="text-muted">${sol.category}</small>
            </td>
            <td>${sol.requester_name}</td>
            <td>${sol.department_name}</td>
            <td>${sol.category}</td>
            <td><span class="badge badge-priority bg-${getPriorityColor(sol.priority)}">${sol.priority.toUpperCase()}</span></td>
            <td>${formatDate(sol.created_at)}</td>
            <td>
                <div class="btn-group">
                    <button class="btn btn-sm btn-info" onclick="viewSolicitationDetails(${sol.id})" title="Ver Detalhes">
                        <i class="fas fa-eye"></i>
                    </button>
                    <button class="btn btn-sm btn-warning" onclick="editSolicitationLevel2(${sol.id})" title="Adicionar Informações">
                        <i class="fas fa-edit"></i> Confirmar
                    </button>
                </div>
            </td>
        </tr>
    `).join('');
}

// ===========================
// TODAS AS SOLICITAÇÕES
// ===========================
async function loadAllSolicitations() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/all`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            throw new Error('Erro ao carregar todas as solicitações');
        }

        const solicitations = await response.json();
        renderAllSolicitations(solicitations);
    } catch (error) {
        console.error('Erro ao carregar todas as solicitações:', error);
    }
}

function renderAllSolicitations(solicitations) {
    const tbody = document.getElementById('all-solicitations-table');
    if (!tbody) return;

    // Verificar se é admin
    const isAdmin = userPermissions && (userPermissions.is_admin || userPermissions.approval_level === 0);

    if (!solicitations || solicitations.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="10" class="text-center text-muted">Nenhuma solicitação encontrada</td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = solicitations.map(sol => {
        // Verificar se pode editar
        const canEditLevel2 = sol.can_edit_level2 === true;

        console.log(`Solicitação ${sol.id}: can_edit_level2=${canEditLevel2}, nivel=${sol.current_approval_level}, status=${sol.status}`);

        return `
        <tr>
            <td class="d-none d-lg-table-cell">${sol.id}</td>
            <td>
                <div class="fw-bold">${escapeHtml(sol.title)}</div>
                <small class="text-muted d-lg-none">
                    #${sol.id} | ${escapeHtml(sol.requester_name)}<br>
                    ${escapeHtml(sol.department_name)} | ${escapeHtml(sol.category || '-')}<br>
                    R$ ${parseFloat(sol.total_value).toFixed(2)}
                </small>
            </td>
            <td class="d-none d-lg-table-cell">${escapeHtml(sol.requester_name)}</td>
            <td class="d-none d-md-table-cell">${escapeHtml(sol.department_name)}</td>
            <td class="d-none d-lg-table-cell">${escapeHtml(sol.category || '-')}</td>
            <td class="d-none d-lg-table-cell">R$ ${parseFloat(sol.total_value).toFixed(2)}</td>
            <td class="d-none d-sm-table-cell"><span class="badge badge-priority bg-${getPriorityColor(sol.priority)}">${sol.priority.toUpperCase()}</span></td>
            <td><span class="badge bg-${getStatusColor(sol.status)}">${getStatusLabel(sol.status)}</span></td>
            <td class="d-none d-md-table-cell">${formatDate(sol.created_at)}</td>
            <td>
                <div class="btn-group-vertical btn-group-sm d-md-none">
                    <button class="btn btn-info btn-sm" onclick="viewSolicitationDetails(${sol.id})">
                        <i class="fas fa-eye"></i>
                    </button>
                    ${canEditLevel2 ? `
                        <button class="btn btn-warning btn-sm" onclick="editSolicitationLevel2(${sol.id})" title="Adicionar Informações">
                            <i class="fas fa-edit"></i>
                        </button>
                    ` : ''}
                    ${isAdmin ? `
                        <button class="btn btn-danger btn-sm" onclick="deleteSolicitation(${sol.id})" title="Excluir Solicitação">
                            <i class="fas fa-trash"></i>
                        </button>
                    ` : ''}
                </div>
                <div class="btn-group d-none d-md-inline-flex">
                    <button class="btn btn-sm btn-info" onclick="viewSolicitationDetails(${sol.id})" title="Ver Detalhes">
                        <i class="fas fa-eye"></i>
                    </button>
                    ${canEditLevel2 ? `
                        <button class="btn btn-sm btn-warning" onclick="editSolicitationLevel2(${sol.id})" title="Adicionar Informações">
                            <i class="fas fa-edit"></i>
                        </button>
                    ` : ''}
                    ${isAdmin ? `
                        <button class="btn btn-sm btn-danger" onclick="deleteSolicitation(${sol.id})" title="Excluir Solicitação">
                            <i class="fas fa-trash"></i>
                        </button>
                    ` : ''}
                </div>
            </td>
        </tr>
        `;
    }).join('');
}

let allSolicitationsCache = [];

async function loadAllSolicitationsWithFilters() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        // Carregar categorias e destinos para os filtros
        await Promise.all([
            loadFilterCategories(),
            loadFilterDestinations()
        ]);

        const response = await fetch(`${API_BASE_URL}/api/solicitations/all`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            throw new Error('Erro ao carregar todas as solicitações');
        }

        allSolicitationsCache = await response.json();
        renderAllSolicitations(allSolicitationsCache);
    } catch (error) {
        console.error('Erro ao carregar todas as solicitações:', error);
    }
}

async function loadFilterCategories() {
    const token = localStorage.getItem('token');
    const select = document.getElementById('filter-all-category');
    if (!select || !token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/categories`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (response.ok) {
            const categories = await response.json();
            select.innerHTML = '<option value="">Todas Categorias</option>' +
                categories.map(cat => `<option value="${escapeHtml(cat.name)}">${escapeHtml(cat.name)}</option>`).join('');
        }
    } catch (e) { console.error('Erro ao carregar categorias:', e); }
}

async function loadFilterDestinations() {
    const token = localStorage.getItem('token');
    const select = document.getElementById('filter-all-destination');
    if (!select || !token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/destinations`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (response.ok) {
            const destinations = await response.json();
            select.innerHTML = '<option value="">Todos Destinos</option>' +
                destinations.map(dest => `<option value="${dest.id}">${escapeHtml(dest.name)}</option>`).join('');
        }
    } catch (e) { console.error('Erro ao carregar destinos:', e); }
}

function filterAllSolicitations() {
    const statusFilter = document.getElementById('filter-all-status')?.value || '';
    const priorityFilter = document.getElementById('filter-all-priority')?.value || '';
    const categoryFilter = document.getElementById('filter-all-category')?.value || '';
    const destinationFilter = document.getElementById('filter-all-destination')?.value || '';
    const searchTerm = document.getElementById('search-all-solicitations')?.value?.toLowerCase() || '';

    let filtered = allSolicitationsCache.filter(sol => {
        if (statusFilter && sol.status !== statusFilter) return false;
        if (priorityFilter && sol.priority !== priorityFilter) return false;
        if (categoryFilter && sol.category !== categoryFilter) return false;
        if (destinationFilter && sol.destination_id != destinationFilter) return false;
        if (searchTerm) {
            const searchable = `${sol.id} ${sol.title} ${sol.requester_name} ${sol.department_name} ${sol.category || ''}`.toLowerCase();
            if (!searchable.includes(searchTerm)) return false;
        }
        return true;
    });

    renderAllSolicitations(filtered);
}

window.filterAllSolicitations = filterAllSolicitations;
window.loadAllSolicitationsWithFilters = loadAllSolicitationsWithFilters;

// ===========================
// FUNÇÕES AUXILIARES
// ===========================
function getPriorityColor(priority) {
    const colors = {
        'baixa': 'secondary',
        'media': 'primary',
        'alta': 'warning',
        'urgente': 'danger'
    };
    return colors[priority] || 'secondary';
}

function getStatusColor(status) {
    const colors = {
        'pendente': 'warning',
        'em_analise': 'info',
        'aprovada': 'success',
        'rejeitada': 'danger',
        'em_financeiro': 'primary'
    };
    return colors[status] || 'secondary';
}

function getStatusLabel(status) {
    const labels = {
        'pendente': 'Pendente',
        'em_analise': 'Em Análise',
        'aprovada': 'Aprovada',
        'rejeitada': 'Rejeitada',
        'em_financeiro': 'Aguard. Agendamento'
    };
    return labels[status] || status;
}

function formatDate(dateString) {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleDateString('pt-BR');
}

async function editSolicitationLevel2(solicitationId) {
    console.log('Iniciando edição de solicitação nível 2, ID:', solicitationId);

    const token = localStorage.getItem('token');
    if (!token) {
        console.error('Token não encontrado');
        showError('Você precisa estar logado para editar solicitações');
        return;
    }

    try {
        console.log('Buscando dados da solicitação...');
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        console.log('Resposta recebida:', response.status);

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            console.error('Erro na API:', errorData);
            throw new Error(errorData.detail || 'Erro ao carregar solicitação');
        }

        const data = await response.json();
        console.log('Dados da solicitação:', data);
        const sol = data.solicitation;

        // Usar o modal editLevel2Modal
        const modalElement = document.getElementById('editLevel2Modal');
        console.log('Modal element:', modalElement);

        if (!modalElement) {
            console.error('Modal editLevel2Modal não encontrado');
            showError('Modal de edição não encontrado. Por favor, recarregue a página.');
            return;
        }

        // Limpar completamente qualquer estado anterior do modal
        const existingBackdrops = document.querySelectorAll('.modal-backdrop');
        existingBackdrops.forEach(backdrop => backdrop.remove());
        document.body.classList.remove('modal-open');
        document.body.style.overflow = '';
        document.body.style.paddingRight = '';
        modalElement.classList.remove('show');
        modalElement.style.display = 'none';
        modalElement.setAttribute('aria-hidden', 'true');
        modalElement.removeAttribute('aria-modal');

        // Destruir instância anterior se existir
        const oldInstance = bootstrap.Modal.getInstance(modalElement);
        if (oldInstance) {
            oldInstance.dispose();
        }

        // Preencher informações da solicitação (somente leitura)
        const solIdInput = document.getElementById('edit-level2-solicitation-id');
        const titleSpan = document.getElementById('edit-level2-title');
        const descSpan = document.getElementById('edit-level2-description');
        const requesterSpan = document.getElementById('edit-level2-requester');
        const categorySpan = document.getElementById('edit-level2-category');
        const prioritySpan = document.getElementById('edit-level2-priority');
        const valueSpan = document.getElementById('edit-level2-value');

        if (solIdInput) solIdInput.value = sol.id;
        if (titleSpan) titleSpan.textContent = sol.title;
        if (descSpan) descSpan.textContent = sol.description;
        if (requesterSpan) requesterSpan.textContent = sol.requester?.name || 'N/A';
        if (categorySpan) categorySpan.textContent = sol.category;
        if (prioritySpan) prioritySpan.innerHTML = `<span class="badge badge-priority bg-${getPriorityColor(sol.priority)}">${sol.priority.toUpperCase()}</span>`;
        if (valueSpan) valueSpan.textContent = `R$ ${parseFloat(sol.total_value).toFixed(2)}`;

        // Preencher campos editáveis
        const additionalInfoInput = document.getElementById('edit-level2-additional-info');
        const productLinkInput = document.getElementById('edit-level2-product-link');
        const technicalSpecsInput = document.getElementById('edit-level2-technical-specs');
        const requiredQuantityInput = document.getElementById('edit-level2-required-quantity');
        const deliveryDateInput = document.getElementById('edit-level2-delivery-date');

        if (additionalInfoInput) additionalInfoInput.value = sol.additional_info || '';
        if (productLinkInput) productLinkInput.value = sol.product_link || '';
        if (technicalSpecsInput) technicalSpecsInput.value = sol.technical_specs || '';
        if (requiredQuantityInput) requiredQuantityInput.value = sol.required_quantity || '';
        if (deliveryDateInput) deliveryDateInput.value = sol.desired_delivery_date || '';

        // Carregar anexos existentes
        console.log('Carregando anexos...');
        await loadAttachmentsLevel2(solicitationId);
        console.log('Anexos carregados');

        // Mover o modal para o body (necessário porque pode estar em container com display:none)
        if (modalElement.parentElement !== document.body) {
            document.body.appendChild(modalElement);
        }

        // Criar e mostrar novo modal
        console.log('Criando nova instância do modal...');
        const modal = new bootstrap.Modal(modalElement, {
            backdrop: true,
            keyboard: true,
            focus: true
        });

        console.log('Modal criado, exibindo...');
        modal.show();
        console.log('Modal exibido com sucesso!');

    } catch (error) {
        console.error('Erro ao carregar solicitação:', error);
        showError('Erro ao carregar solicitação: ' + error.message);
    }
}

async function loadAttachmentsLevel2(solicitationId) {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}/attachments`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) return;

        const attachments = await response.json();
        const container = document.getElementById('edit-level2-attachments-list');

        if (attachments.length === 0) {
            container.innerHTML = '<p class="text-muted">Nenhum anexo adicionado ainda</p>';
            return;
        }

        container.innerHTML = attachments.map(att => `
            <div class="d-flex align-items-center justify-content-between mb-2 p-2 border rounded">
                <div>
                    ${att.file_type === 'image' ?
                        `<i class="fas fa-image text-primary me-2"></i>${att.file_name || 'Imagem'}` :
                        `<i class="fas fa-link text-info me-2"></i><a href="${att.url}" target="_blank">${att.url}</a>`
                    }
                    ${att.description ? `<br><small class="text-muted">${att.description}</small>` : ''}
                </div>
                <button class="btn btn-sm btn-danger" onclick="deleteAttachmentLevel2(${solicitationId}, ${att.id})">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        `).join('');

    } catch (error) {
        console.error('Erro ao carregar anexos:', error);
    }
}

async function handleImageUploadLevel2(event) {
    event.preventDefault();
    event.stopPropagation();

    const solicitationId = document.getElementById('edit-level2-solicitation-id').value;
    const files = event.dataTransfer ? event.dataTransfer.files : event.target.files;
    const token = localStorage.getItem('token');

    if (!files || files.length === 0) return;

    const uploadContainer = document.getElementById('edit-level2-upload-preview');
    uploadContainer.innerHTML = '<p class="text-info"><i class="fas fa-spinner fa-spin me-2"></i>Processando imagens...</p>';

    let successCount = 0;
    let errorCount = 0;

    const processFile = (file) => {
        return new Promise((resolve) => {
            if (!file.type.startsWith('image/')) {
                showWarning('Apenas imagens são permitidas: ' + file.name);
                errorCount++;
                resolve();
                return;
            }

            if (file.size > 5 * 1024 * 1024) {
                showWarning('Imagem muito grande. Máximo 5MB: ' + file.name);
                errorCount++;
                resolve();
                return;
            }

            const reader = new FileReader();
            reader.onload = async function(e) {
                try {
                    const base64Image = e.target.result;
                    const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}/attachments`, {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            file_type: 'image',
                            file_name: file.name,
                            file_path: base64Image,
                            description: ''
                        })
                    });

                    if (response.ok) {
                        successCount++;
                    } else {
                        errorCount++;
                        console.error('Erro ao fazer upload:', await response.text());
                    }
                } catch (err) {
                    errorCount++;
                    console.error('Erro ao fazer upload:', err);
                }
                resolve();
            };
            reader.onerror = function() {
                errorCount++;
                console.error('Erro ao ler arquivo:', file.name);
                resolve();
            };
            reader.readAsDataURL(file);
        });
    };

    try {
        for (const file of files) {
            await processFile(file);
        }

        await loadAttachmentsLevel2(solicitationId);

        if (successCount > 0 && errorCount === 0) {
            uploadContainer.innerHTML = '<p class="text-success"><i class="fas fa-check me-2"></i>Imagem(ns) adicionada(s) com sucesso!</p>';
        } else if (successCount > 0 && errorCount > 0) {
            uploadContainer.innerHTML = `<p class="text-warning"><i class="fas fa-exclamation-triangle me-2"></i>${successCount} imagem(ns) adicionada(s), ${errorCount} erro(s)</p>`;
        } else if (errorCount > 0) {
            uploadContainer.innerHTML = '<p class="text-danger"><i class="fas fa-times me-2"></i>Erro ao fazer upload das imagens</p>';
        }
        setTimeout(() => uploadContainer.innerHTML = '', 3000);
    } catch (error) {
        console.error('Erro ao fazer upload:', error);
        uploadContainer.innerHTML = '<p class="text-danger">Erro ao fazer upload</p>';
    }
}

async function addProductLinkLevel2() {
    const solicitationId = document.getElementById('edit-level2-solicitation-id').value;
    const link = document.getElementById('edit-level2-product-link').value.trim();
    const token = localStorage.getItem('token');

    if (!link) {
        showWarning('Digite um link válido');
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}/attachments`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                file_type: 'link',
                url: link,
                description: 'Link de referência do produto'
            })
        });

        if (response.ok) {
            await loadAttachmentsLevel2(solicitationId);
            document.getElementById('edit-level2-product-link').value = '';
            showSuccess('Link adicionado com sucesso!');
        }
    } catch (error) {
        console.error('Erro ao adicionar link:', error);
        showError('Erro ao adicionar link');
    }
}

async function deleteAttachmentLevel2(solicitationId, attachmentId) {
    if (!confirm('Deseja remover este anexo?')) return;

    const token = localStorage.getItem('token');

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}/attachments/${attachmentId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (response.ok) {
            await loadAttachmentsLevel2(solicitationId);
            showSuccess('Anexo removido com sucesso!');
        }
    } catch (error) {
        console.error('Erro ao deletar anexo:', error);
        showError('Erro ao deletar anexo');
    }
}

async function saveAndSendToQuotation(sendToCotacao = false) {
    const token = localStorage.getItem('token');
    if (!token) return;

    const solicitationId = document.getElementById('edit-level2-solicitation-id').value;
    const additionalInfo = document.getElementById('edit-level2-additional-info').value;
    const productLink = document.getElementById('edit-level2-product-link').value;
    const technicalSpecs = document.getElementById('edit-level2-technical-specs').value;
    const requiredQuantity = document.getElementById('edit-level2-required-quantity').value;
    const deliveryDate = document.getElementById('edit-level2-delivery-date').value;

    const data = {
        additional_info: additionalInfo || null,
        product_link: productLink || null,
        technical_specs: technicalSpecs || null,
        required_quantity: requiredQuantity ? parseInt(requiredQuantity) : null,
        desired_delivery_date: deliveryDate || null,
        send_to_quotation: sendToCotacao
    };

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}/review`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(data)
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao salvar');
        }

        const result = await response.json();
        showInfo(result.message);

        // Fechar modal
        const modal = bootstrap.Modal.getInstance(document.getElementById('editLevel2Modal'));
        if (modal) modal.hide();

        // Recarregar lista
        await loadAllSolicitationsWithFilters();

    } catch (error) {
        console.error('Erro ao salvar:', error);
        showError(error.message);
    }
}

async function handlePasteImage(event) {
    const solicitationId = document.getElementById('edit-level2-solicitation-id').value;
    if (!solicitationId) return;

    const items = (event.clipboardData || event.originalEvent.clipboardData).items;
    const token = localStorage.getItem('token');

    for (const item of items) {
        if (item.type.indexOf('image') === -1) continue;

        const file = item.getAsFile();
        if (!file) continue;

        const uploadContainer = document.getElementById('edit-level2-upload-preview');
        uploadContainer.innerHTML = '<p class="text-info"><i class="fas fa-spinner fa-spin me-2"></i>Processando imagem colada...</p>';

        const reader = new FileReader();
        reader.onload = async function(e) {
            const base64Image = e.target.result;

            try {
                const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}/attachments`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        file_type: 'image',
                        file_name: `imagem_colada_${Date.now()}.png`,
                        file_path: base64Image,
                        description: 'Imagem colada'
                    })
                });

                if (response.ok) {
                    await loadAttachmentsLevel2(solicitationId);
                    uploadContainer.innerHTML = '<p class="text-success"><i class="fas fa-check me-2"></i>Imagem colada adicionada com sucesso!</p>';
                    setTimeout(() => uploadContainer.innerHTML = '', 2000);
                } else {
                    throw new Error('Erro ao salvar imagem');
                }
            } catch (error) {
                console.error('Erro ao processar imagem colada:', error);
                uploadContainer.innerHTML = '<p class="text-danger">Erro ao processar imagem colada</p>';
            }
        };
        reader.readAsDataURL(file);
    }
}

async function viewSolicitationDetails(id) {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        // Buscar dados completos da solicitação
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${id}`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            throw new Error('Erro ao carregar solicitação');
        }

        const data = await response.json();
        const sol = data.solicitation;

        // Verificar se o modal existe antes de preencher
        const modalElement = document.getElementById('solicitationDetailModal');
        if (!modalElement) {
            console.error('Modal solicitationDetailModal não encontrado no DOM');
            showError('Modal de detalhes não encontrado. Por favor, recarregue a página.');
            return;
        }

        // Limpar completamente qualquer estado anterior do modal
        const existingBackdrops = document.querySelectorAll('.modal-backdrop');
        existingBackdrops.forEach(backdrop => backdrop.remove());
        document.body.classList.remove('modal-open');
        document.body.style.overflow = '';
        document.body.style.paddingRight = '';
        modalElement.classList.remove('show');
        modalElement.style.display = 'none';
        modalElement.setAttribute('aria-hidden', 'true');
        modalElement.removeAttribute('aria-modal');

        // Destruir instância anterior se existir
        const oldInstance = bootstrap.Modal.getInstance(modalElement);
        if (oldInstance) {
            oldInstance.dispose();
        }

        // Preencher modal com os dados - com verificações de segurança
        const setTextContent = (id, value) => {
            const element = document.getElementById(id);
            if (element) {
                element.textContent = value || '';
            } else {
                console.warn(`Elemento ${id} não encontrado`);
            }
        };

        const setInnerHTML = (id, value) => {
            const element = document.getElementById(id);
            if (element) {
                element.innerHTML = value || '';
            } else {
                console.warn(`Elemento ${id} não encontrado`);
            }
        };

        setTextContent('detail-id', sol.id);
        setTextContent('detail-title', sol.title);
        setTextContent('detail-category', sol.category);
        setTextContent('detail-destination', sol.destination?.name || '-');
        setInnerHTML('detail-priority', `<span class="badge badge-priority bg-${getPriorityColor(sol.priority)}">${sol.priority.toUpperCase()}</span>`);
        setInnerHTML('detail-status', `<span class="badge bg-${getStatusColor(sol.status)}">${getStatusLabel(sol.status)}</span>`);
        setTextContent('detail-value', `R$ ${parseFloat(sol.total_value).toFixed(2)}`);
        setTextContent('detail-requester', sol.requester?.name || 'N/A');
        setTextContent('detail-department', sol.department?.name || 'N/A');
        setTextContent('detail-description', sol.description);
        setTextContent('detail-justification', sol.justification);
        setTextContent('detail-observations', sol.observations || '-');
        setTextContent('detail-expected-delivery', sol.expected_delivery ? formatDate(sol.expected_delivery) : '-');
        setTextContent('detail-created-at', formatDate(sol.created_at));
        setTextContent('detail-current-level', sol.current_approval_level_name || `Nível ${sol.current_approval_level}`);

        // Informações adicionais (se existirem)
        const additionalInfoSection = document.getElementById('detail-additional-info-section');
        if (additionalInfoSection) {
            if (sol.additional_info || sol.product_link || sol.technical_specs || sol.required_quantity || sol.desired_delivery_date) {
                setTextContent('detail-additional-info', sol.additional_info || '-');
                setInnerHTML('detail-product-link', sol.product_link
                    ? `<a href="${sol.product_link}" target="_blank">${sol.product_link}</a>`
                    : '-');
                setTextContent('detail-technical-specs', sol.technical_specs || '-');
                setTextContent('detail-required-quantity', sol.required_quantity || '-');
                setTextContent('detail-desired-delivery', sol.desired_delivery_date ? formatDate(sol.desired_delivery_date) : '-');
                additionalInfoSection.style.display = 'block';
            } else {
                additionalInfoSection.style.display = 'none';
            }
        }

        // Carregar itens
        const itemsList = document.getElementById('detail-items-list');
        const itemsSection = document.getElementById('detail-items-section');

        if (itemsList && itemsSection) {
            if (data.items && data.items.length > 0) {
                itemsList.innerHTML = data.items.map((item, index) => `
                    <div class="card mb-2">
                        <div class="card-body">
                            <h6 class="mb-2">Item ${index + 1}: ${item.item_name}</h6>
                            ${item.description ? `<p class="mb-1 text-muted small">${item.description}</p>` : ''}
                            <div class="row">
                                <div class="col-md-3">
                                    <small><strong>Quantidade:</strong> ${item.quantity}</small>
                                </div>
                                <div class="col-md-3">
                                    <small><strong>Preço Unit.:</strong> R$ ${parseFloat(item.unit_price).toFixed(2)}</small>
                                </div>
                                <div class="col-md-3">
                                    <small><strong>Total:</strong> R$ ${(item.quantity * item.unit_price).toFixed(2)}</small>
                                </div>
                                ${item.supplier ? `<div class="col-md-3"><small><strong>Fornecedor:</strong> ${item.supplier}</small></div>` : ''}
                            </div>
                        </div>
                    </div>
                `).join('');
                itemsSection.style.display = 'block';
            } else {
                itemsSection.style.display = 'none';
            }
        }

        // Carregar histórico de aprovações
        const approvalsList = document.getElementById('detail-approvals-list');
        const approvalsSection = document.getElementById('detail-approvals-section');

        if (approvalsList && approvalsSection) {
            if (data.approvals && data.approvals.length > 0) {
                approvalsList.innerHTML = data.approvals.map(approval => `
                    <div class="timeline-item">
                        <div class="timeline-marker bg-${approval.action === 'aprovada' ? 'success' : approval.action === 'rejeitada' ? 'danger' : 'warning'}">
                            <i class="fas fa-${approval.action === 'aprovada' ? 'check' : approval.action === 'rejeitada' ? 'times' : 'clock'} text-white"></i>
                        </div>
                        <div class="timeline-content">
                            <strong>${approval.approver_name}</strong> - ${getStatusLabel(approval.action)}
                            <br><small class="text-muted">Nível ${approval.approval_level} - ${formatDate(approval.created_at)}</small>
                            ${approval.comments ? `<p class="mb-0 mt-2">${approval.comments}</p>` : ''}
                            ${approval.approved_value ? `<p class="mb-0"><strong>Valor aprovado:</strong> R$ ${parseFloat(approval.approved_value).toFixed(2)}</p>` : ''}
                        </div>
                    </div>
                `).join('');
                approvalsSection.style.display = 'block';
            } else {
                if (approvalsList) {
                    approvalsList.innerHTML = '<p class="text-muted">Nenhuma aprovação registrada ainda.</p>';
                }
                approvalsSection.style.display = 'block';
            }
        }

        // Carregar anexos
        await loadDetailAttachments(id);

        // Carregar cotações
        await loadDetailQuotations(id);

        // Carregar comentários (disponível para todos os usuários)
        await loadSolicitationComments(id);

        // Carregar e exibir status SLA
        const slaStatusSection = document.getElementById('detail-sla-status-section');
        if (slaStatusSection) {
            const slaData = await loadSolicitationSLAStatus(id);
            if (slaData && slaData.sla_status) {
                document.getElementById('detail-sla-status').innerHTML = renderSLAProgressBar(slaData.sla_status);
                slaStatusSection.style.display = 'block';
            } else {
                slaStatusSection.style.display = 'none';
            }
        }

        // Mostrar/Ocultar seção de comprovantes de pagamento (apenas Nível 5 - Financeiro)
        const paymentReceiptsSection = document.getElementById('detail-payment-receipts-section');
        const userLevel = parseInt(localStorage.getItem('userApprovalLevel') || '0');
        const isAdmin = localStorage.getItem('userRole') === 'admin';
        
        if (paymentReceiptsSection) {
            if (userLevel === 5 || isAdmin) {
                paymentReceiptsSection.style.display = 'block';
                await loadPaymentReceipts(id);
            } else {
                paymentReceiptsSection.style.display = 'none';
            }
        }

        // Carregar documentos de confirmação de pagamento (notas fiscais)
        await loadPaymentDocuments(id);

        // Mover o modal para o body (necessário porque pode estar em container com display:none)
        if (modalElement.parentElement !== document.body) {
            document.body.appendChild(modalElement);
        }

        // Criar e mostrar novo modal
        const modal = new bootstrap.Modal(modalElement, {
            backdrop: true,
            keyboard: true,
            focus: true
        });

        modal.show();

    } catch (error) {
        console.error('Erro ao carregar detalhes:', error);
        showError('Erro ao carregar detalhes: ' + error.message);
    }
}

async function loadDetailQuotations(solicitationId) {
    const token = localStorage.getItem('token');
    if (!token) return;

    const quotationsList = document.getElementById('detail-quotations-list');
    const quotationsSection = document.getElementById('detail-quotations-section');

    if (!quotationsList || !quotationsSection) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}/quotations`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            quotationsSection.style.display = 'none';
            return;
        }

        const quotations = await response.json();

        if (quotations.length === 0) {
            quotationsSection.style.display = 'none';
            return;
        }

        // Ordenar por valor (menor primeiro)
        quotations.sort((a, b) => a.total_amount - b.total_amount);

        quotationsList.innerHTML = quotations.map((q, index) => `
            <div class="col-md-4">
                <div class="card ${index === 0 ? 'border-success' : ''} h-100">
                    <div class="card-header ${index === 0 ? 'bg-success text-white' : 'bg-light'}">
                        <div class="d-flex justify-content-between align-items-center">
                            <span>${index === 0 ? '<i class="fas fa-star me-1"></i>Melhor Preço' : `Cotação ${index + 1}`}</span>
                            <span class="badge ${index === 0 ? 'bg-light text-success' : 'bg-secondary'}">${escapeHtml(q.status === 'active' ? 'Ativa' : q.status)}</span>
                        </div>
                    </div>
                    <div class="card-body">
                        <h5 class="card-title text-primary">R$ ${parseFloat(q.total_amount).toLocaleString('pt-BR', {minimumFractionDigits: 2})}</h5>
                        <p class="mb-1"><strong>Fornecedor:</strong> ${escapeHtml(q.supplier_name)}</p>
                        ${q.supplier_cnpj ? `<p class="mb-1 text-muted small">${escapeHtml(q.supplier_cnpj)}</p>` : ''}
                        ${q.validity_date ? `<p class="mb-1"><strong>Válido até:</strong> ${escapeHtml(formatDate(q.validity_date))}</p>` : ''}
                        ${q.notes ? `<p class="mb-0 text-muted small mt-2">${escapeHtml(q.notes)}</p>` : ''}
                    </div>
                    <div class="card-footer text-muted small">
                        Adicionado em: ${escapeHtml(formatDate(q.created_at))}
                    </div>
                </div>
            </div>
        `).join('');

        quotationsSection.style.display = 'block';

    } catch (error) {
        console.error('Erro ao carregar cotações:', error);
        quotationsSection.style.display = 'none';
    }
}

async function loadDetailAttachments(solicitationId) {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}/attachments`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) return;

        const attachments = await response.json();
        const container = document.getElementById('detail-attachments-list');

        if (attachments.length === 0) {
            container.innerHTML = '<p class="text-muted">Nenhum anexo.</p>';
            return;
        }

        container.innerHTML = attachments.map(att => {
            let iconHtml = '';
            let contentHtml = '';
            
            if (att.file_type === 'image' || att.file_type === 'product_photo') {
                iconHtml = '<i class="fas fa-image text-primary me-2"></i>';
                contentHtml = `
                    <a href="#" onclick="viewAttachment(${att.id}, '${escapeHtml(att.file_name || 'Imagem')}'); return false;" class="text-decoration-none">
                        ${escapeHtml(att.file_name || 'Imagem')}
                    </a>
                    <button class="btn btn-sm btn-outline-primary ms-2" onclick="downloadAttachment(${att.id}, '${escapeHtml(att.file_name || 'imagem')}')">
                        <i class="fas fa-download"></i>
                    </button>
                `;
            } else if (att.file_type === 'payment_document') {
                iconHtml = '<i class="fas fa-file-invoice text-success me-2"></i>';
                contentHtml = `
                    <a href="#" onclick="viewAttachment(${att.id}, '${escapeHtml(att.file_name || 'Comprovante')}'); return false;" class="text-decoration-none">
                        ${escapeHtml(att.file_name || 'Comprovante')}
                    </a>
                    <button class="btn btn-sm btn-outline-primary ms-2" onclick="downloadAttachment(${att.id}, '${escapeHtml(att.file_name || 'comprovante')}')">
                        <i class="fas fa-download"></i>
                    </button>
                `;
            } else if (att.url) {
                iconHtml = '<i class="fas fa-link text-info me-2"></i>';
                contentHtml = `<a href="${escapeHtml(att.url)}" target="_blank">${escapeHtml(att.url)}</a>`;
            } else {
                iconHtml = '<i class="fas fa-paperclip text-secondary me-2"></i>';
                contentHtml = `
                    <a href="#" onclick="viewAttachment(${att.id}, '${escapeHtml(att.file_name || 'Anexo')}'); return false;" class="text-decoration-none">
                        ${escapeHtml(att.file_name || 'Anexo')}
                    </a>
                    <button class="btn btn-sm btn-outline-primary ms-2" onclick="downloadAttachment(${att.id}, '${escapeHtml(att.file_name || 'anexo')}')">
                        <i class="fas fa-download"></i>
                    </button>
                `;
            }
            
            return `
                <div class="d-flex align-items-center justify-content-between mb-2 p-2 border rounded">
                    <div>
                        ${iconHtml}${contentHtml}
                        ${att.description ? `<br><small class="text-muted">${escapeHtml(att.description)}</small>` : ''}
                    </div>
                </div>
            `;
        }).join('');

    } catch (error) {
        console.error('Erro ao carregar anexos:', error);
    }
}

// ===========================
// APROVAÇÕES PENDENTES
// ===========================
async function loadPendingApprovals() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/pending-approvals`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            throw new Error('Erro ao carregar aprovações pendentes');
        }

        const solicitations = await response.json();
        renderPendingApprovals(solicitations);
    } catch (error) {
        console.error('Erro ao carregar aprovações pendentes:', error);
    }
}

function renderPendingApprovals(solicitations) {
    const tbody = document.getElementById('pending-approvals-table');
    if (!tbody) return;

    if (!solicitations || solicitations.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="9" class="text-center text-muted">
                    <i class="fas fa-check-circle fa-3x mb-2"></i>
                    <p>Nenhuma solicitação pendente para criar orçamento</p>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = solicitations.map(sol => `
        <tr>
            <td>${sol.id}</td>
            <td>
                <div class="fw-bold">${sol.title}</div>
                ${sol.technical_specs ? `<small class="text-muted">Specs: ${sol.technical_specs.substring(0, 50)}...</small>` : ''}
            </td>
            <td>${sol.requester_name}</td>
            <td>${sol.department_name}</td>
            <td>R$ ${parseFloat(sol.total_value).toFixed(2)}</td>
            <td><span class="badge badge-priority bg-${getPriorityColor(sol.priority)}">${sol.priority.toUpperCase()}</span></td>
            <td><span class="badge bg-${getStatusColor(sol.status)}">${getStatusLabel(sol.status)}</span></td>
            <td>${formatDate(sol.created_at)}</td>
            <td>
                <div class="btn-group">
                    <button class="btn btn-sm btn-info" onclick="viewSolicitationDetails(${sol.id})" title="Ver Detalhes">
                        <i class="fas fa-eye"></i>
                    </button>
                    <button class="btn btn-sm btn-warning" onclick="showCreateBudgetModal(${sol.id})" title="Criar Orçamento">
                        <i class="fas fa-file-invoice-dollar"></i> Criar Orçamento
                    </button>
                </div>
            </td>
        </tr>
    `).join('');
}

// ===========================
// GESTÃO DE ORÇAMENTOS
// ===========================
async function showCreateBudgetModal(solicitationId) {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        // Buscar dados da solicitação
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao carregar solicitação');

        const data = await response.json();
        const sol = data.solicitation;

        // Buscar fornecedores
        const suppliersResponse = await fetch(`${API_BASE_URL}/api/suppliers`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!suppliersResponse.ok) throw new Error('Erro ao carregar fornecedores');

        const suppliers = await suppliersResponse.json();

        // Buscar produtos cadastrados
        const productsResponse = await fetch(`${API_BASE_URL}/api/items`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        let products = [];
        if (productsResponse.ok) {
            products = await productsResponse.json();
            products = products.filter(p => p.is_active !== false);
        }

        // Criar modal de orçamento
        const modalHtml = `
            <div class="modal fade" id="createBudgetModal" tabindex="-1">
                <div class="modal-dialog modal-xl">
                    <div class="modal-content">
                        <div class="modal-header bg-success text-white">
                            <h5 class="modal-title"><i class="fas fa-file-invoice-dollar me-2"></i>Criar Orçamento - Solicitação #${sol.id}</h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <input type="hidden" id="budget-solicitation-id" value="${sol.id}">

                            <!-- Informações da Solicitação -->
                            <div class="alert alert-info">
                                <strong>Solicitação:</strong> ${sol.title}<br>
                                <strong>Solicitante:</strong> ${sol.requester.name} | <strong>Departamento:</strong> ${sol.department.name}<br>
                                ${sol.description ? `<strong>Descrição:</strong> ${sol.description}` : ''}
                            </div>

                            <!-- Observações Gerais -->
                            <div class="mb-3">
                                <label class="form-label"><i class="fas fa-comment me-1"></i>Observações do Orçamento</label>
                                <textarea class="form-control" id="budget-notes" rows="2" placeholder="Observações gerais sobre este orçamento..."></textarea>
                            </div>

                            <!-- Tipo de Pagamento -->
                            <div class="row mb-3">
                                <div class="col-md-6">
                                    <label class="form-label"><i class="fas fa-credit-card me-1"></i>Tipo de Pagamento Negociado *</label>
                                    <select class="form-select" id="budget-payment-type" required>
                                        <option value="">Selecione o tipo de pagamento...</option>
                                        <option value="dinheiro">Dinheiro</option>
                                        <option value="boleto">Boleto</option>
                                        <option value="pix">PIX</option>
                                        <option value="faturado">Faturado</option>
                                    </select>
                                    <small class="text-muted">Escolha o tipo de pagamento acordado com o fornecedor</small>
                                </div>
                            </div>

                            <!-- Anexar Cotação Recebida -->
                            <div class="card mb-3 bg-light">
                                <div class="card-body">
                                    <h6 class="mb-2"><i class="fas fa-paperclip me-2"></i>Anexar Cotação Recebida (Opcional)</h6>
                                    <small class="text-muted d-block mb-2">Cole aqui a cotação recebida por e-mail ou outro meio</small>
                                    <textarea class="form-control" id="budget-attached-quotation" rows="6" placeholder="Cole aqui o conteúdo da cotação recebida (Ctrl+V)..."></textarea>
                                </div>
                            </div>

                            <!-- Itens do Orçamento -->
                            <div class="card">
                                <div class="card-header bg-primary text-white">
                                    <h6 class="mb-0"><i class="fas fa-box me-2"></i>Itens e Fornecedores</h6>
                                </div>
                                <div class="card-body">
                                    <div id="budget-items-container"></div>
                                    <button type="button" class="btn btn-outline-primary btn-sm" onclick="addBudgetItem()">
                                        <i class="fas fa-plus me-1"></i>Adicionar Item
                                    </button>
                                </div>
                            </div>

                            <!-- Total do Orçamento -->
                            <div class="alert alert-success mt-3">
                                <strong>Valor Total Estimado:</strong> R$ <span id="budget-total-value">0,00</span>
                                <br><small class="text-muted">Baseado nos menores preços selecionados</small>
                            </div>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                                <i class="fas fa-times me-1"></i> Cancelar
                            </button>
                            <button type="button" class="btn btn-info" onclick="saveBudgetDraft()">
                                <i class="fas fa-save me-1"></i> Salvar Rascunho
                            </button>
                            <button type="button" class="btn btn-success" onclick="submitBudget()">
                                <i class="fas fa-paper-plane me-1"></i> Enviar para Aprovação
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;

        // Remover modal antigo
        const oldModal = document.getElementById('createBudgetModal');
        if (oldModal) oldModal.remove();

        // Adicionar novo modal
        document.body.insertAdjacentHTML('beforeend', modalHtml);

        // Armazenar fornecedores e produtos globalmente
        window.budgetSuppliers = suppliers;
        window.budgetProducts = products;

        // Adicionar primeiro item automaticamente
        addBudgetItem();

        // Mostrar modal
        const modal = new bootstrap.Modal(document.getElementById('createBudgetModal'));
        modal.show();

    } catch (error) {
        console.error('Erro ao preparar orçamento:', error);
        showError('Erro ao preparar orçamento: ' + error.message);
    }
}

function addBudgetItem() {
    const container = document.getElementById('budget-items-container');
    if (!container) return;

    const itemIndex = container.children.length;
    const suppliers = window.budgetSuppliers || [];
    const products = window.budgetProducts || [];

    const itemDiv = document.createElement('div');
    itemDiv.className = 'card mb-3';
    itemDiv.innerHTML = `
        <div class="card-header d-flex justify-content-between align-items-center">
            <h6 class="mb-0">Item ${itemIndex + 1}</h6>
            <button type="button" class="btn btn-sm btn-danger" onclick="this.closest('.card').remove(); calculateBudgetTotal();">
                <i class="fas fa-trash"></i> Remover
            </button>
        </div>
        <div class="card-body">
            <div class="row mb-3">
                <div class="col-md-6">
                    <label class="form-label">Nome do Item *</label>
                    <select class="form-select budget-item-name-select" onchange="onProductSelect(this)">
                        <option value="">Selecione um produto cadastrado...</option>
                        ${products.map(p => `<option value="${p.id}" data-name="${escapeHtml(p.name)}" data-description="${escapeHtml(p.description || '')}" data-price="${p.default_price || 0}">${escapeHtml(p.name)}${p.category ? ' - ' + escapeHtml(p.category) : ''}</option>`).join('')}
                        <option value="custom">+ Digitar manualmente...</option>
                    </select>
                    <input type="text" class="form-control budget-item-name mt-2" style="display: none;" placeholder="Digite o nome do item">
                </div>
                <div class="col-md-3">
                    <label class="form-label">Quantidade *</label>
                    <input type="number" class="form-control budget-item-quantity" min="1" value="1" required onchange="updateItemSupplierPrices(this)">
                </div>
                <div class="col-md-3">
                    <label class="form-label">Menor Preço</label>
                    <input type="text" class="form-control budget-item-best-price" readonly>
                </div>
            </div>
            <div class="row mb-3">
                <div class="col-md-12">
                    <label class="form-label">Descrição</label>
                    <textarea class="form-control budget-item-description" rows="2"></textarea>
                </div>
            </div>

            <!-- Fornecedores -->
            <div class="mb-2">
                <label class="form-label"><i class="fas fa-truck me-1"></i>Fornecedores e Preços</label>
            </div>
            <div class="budget-item-suppliers">
                ${suppliers.length > 0 ? suppliers.slice(0, 3).map((supplier, idx) => `
                    <div class="row mb-2 supplier-price-row">
                        <div class="col-md-5">
                            <select class="form-select budget-supplier-select">
                                <option value="">Selecione fornecedor...</option>
                                ${suppliers.map(s => `<option value="${s.id}" ${s.id === supplier.id ? 'selected' : ''}>${s.name}</option>`).join('')}
                            </select>
                        </div>
                        <div class="col-md-3">
                            <input type="number" class="form-control budget-supplier-price" placeholder="Preço unitário" step="0.01" min="0" onchange="updateItemSupplierPrices(this)">
                        </div>
                        <div class="col-md-3">
                            <input type="text" class="form-control budget-supplier-total" placeholder="Total" readonly>
                        </div>
                        <div class="col-md-1">
                            ${idx > 0 ? `<button type="button" class="btn btn-sm btn-danger w-100" onclick="this.closest('.supplier-price-row').remove(); updateItemSupplierPrices(this); calculateBudgetTotal();"><i class="fas fa-trash"></i></button>` : ''}
                        </div>
                    </div>
                `).join('') : ''}
            </div>
            <button type="button" class="btn btn-sm btn-outline-secondary" onclick="addSupplierToItem(this)">
                <i class="fas fa-plus me-1"></i>Adicionar Fornecedor
            </button>
        </div>
    `;

    container.appendChild(itemDiv);
    calculateBudgetTotal();
}

function addSupplierToItem(button) {
    const itemCard = button.closest('.card');
    const suppliersContainer = itemCard.querySelector('.budget-item-suppliers');
    const suppliers = window.budgetSuppliers || [];

    const supplierRow = document.createElement('div');
    supplierRow.className = 'row mb-2 supplier-price-row';
    supplierRow.innerHTML = `
        <div class="col-md-5">
            <select class="form-select budget-supplier-select">
                <option value="">Selecione fornecedor...</option>
                ${suppliers.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}
            </select>
        </div>
        <div class="col-md-3">
            <input type="number" class="form-control budget-supplier-price" placeholder="Preço unitário" step="0.01" min="0" onchange="updateItemSupplierPrices(this)">
        </div>
        <div class="col-md-3">
            <input type="text" class="form-control budget-supplier-total" placeholder="Total" readonly>
        </div>
        <div class="col-md-1">
            <button type="button" class="btn btn-sm btn-danger w-100" onclick="this.closest('.supplier-price-row').remove(); updateItemSupplierPrices(this); calculateBudgetTotal();"><i class="fas fa-trash"></i></button>
        </div>
    `;

    suppliersContainer.appendChild(supplierRow);
}

function onProductSelect(selectElement) {
    const itemCard = selectElement.closest('.card');
    const manualInput = itemCard.querySelector('.budget-item-name');
    const descriptionTextarea = itemCard.querySelector('.budget-item-description');
    const selectedOption = selectElement.options[selectElement.selectedIndex];

    if (selectElement.value === 'custom') {
        manualInput.style.display = 'block';
        manualInput.focus();
    } else if (selectElement.value) {
        manualInput.style.display = 'none';
        manualInput.value = '';
        if (selectedOption.dataset.description && !descriptionTextarea.value) {
            descriptionTextarea.value = selectedOption.dataset.description;
        }
    } else {
        manualInput.style.display = 'none';
        manualInput.value = '';
    }
}

function updateItemSupplierPrices(element) {
    const itemCard = element ? element.closest('.card') : null;
    if (!itemCard) {
        calculateBudgetTotal();
        return;
    }
    
    const quantity = parseFloat(itemCard.querySelector('.budget-item-quantity')?.value) || 1;
    const supplierRows = itemCard.querySelectorAll('.supplier-price-row');

    let bestPrice = null;

    supplierRows.forEach(row => {
        const unitPrice = parseFloat(row.querySelector('.budget-supplier-price')?.value) || 0;
        const total = unitPrice * quantity;
        const totalField = row.querySelector('.budget-supplier-total');
        if (totalField) {
            totalField.value = `R$ ${total.toFixed(2)}`;
        }

        if (unitPrice > 0 && (bestPrice === null || total < bestPrice)) {
            bestPrice = total;
        }
    });

    const bestPriceInput = itemCard.querySelector('.budget-item-best-price');
    if (bestPriceInput) {
        bestPriceInput.value = bestPrice !== null ? `R$ ${bestPrice.toFixed(2)}` : '-';
    }

    calculateBudgetTotal();
}

function calculateBudgetTotal() {
    const container = document.getElementById('budget-items-container');
    if (!container) return;

    let total = 0;
    const items = container.querySelectorAll('.card');

    items.forEach(item => {
        const bestPriceText = item.querySelector('.budget-item-best-price').value;
        if (bestPriceText && bestPriceText !== '-') {
            const price = parseFloat(bestPriceText.replace('R$', '').replace(',', '.').trim()) || 0;
            total += price;
        }
    });

    const totalSpan = document.getElementById('budget-total-value');
    if (totalSpan) {
        totalSpan.textContent = formatCurrency(total);
    }
}

async function saveBudgetDraft() {
    const token = localStorage.getItem('token');
    if (!token) return;

    // Validar que todos os itens têm nomes preenchidos
    const container = document.getElementById('budget-items-container');
    if (container) {
        const itemCards = container.querySelectorAll('.card');
        for (const card of itemCards) {
            const selectElement = card.querySelector('.budget-item-name-select');
            const manualInput = card.querySelector('.budget-item-name');
            
            if (selectElement && selectElement.value === 'custom') {
                if (!manualInput || !manualInput.value.trim()) {
                    showWarning('Por favor, preencha o nome do item quando escolher "Digitar manualmente"');
                    manualInput.focus();
                    return;
                }
            } else if (selectElement && !selectElement.value) {
                showWarning('Por favor, selecione um produto ou escolha "Digitar manualmente"');
                selectElement.focus();
                return;
            }
        }
    }

    const solicitationId = document.getElementById('budget-solicitation-id').value;
    const notes = document.getElementById('budget-notes').value;
    const attachedQuotation = document.getElementById('budget-attached-quotation').value;
    const paymentType = document.getElementById('budget-payment-type')?.value || null;

    const items = collectBudgetItems();
    if (items.length === 0) {
        showWarning('Adicione pelo menos um item ao orçamento');
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/budgets`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                solicitation_id: parseInt(solicitationId),
                notes: notes || null,
                attached_quotation: attachedQuotation || null,
                payment_type: paymentType,
                items: items
            })
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao salvar orçamento');
        }

        const result = await response.json();
        showSuccess('Orçamento salvo como rascunho!');

        const modal = bootstrap.Modal.getInstance(document.getElementById('createBudgetModal'));
        if (modal) modal.hide();

        await loadPendingApprovals();

    } catch (error) {
        console.error('Erro ao salvar orçamento:', error);
        showError('Erro ao salvar orçamento: ' + error.message);
    }
}

async function submitBudget() {
    const token = localStorage.getItem('token');
    if (!token) return;

    // Validar que todos os itens têm nomes preenchidos
    const container = document.getElementById('budget-items-container');
    if (container) {
        const itemCards = container.querySelectorAll('.card');
        for (const card of itemCards) {
            const selectElement = card.querySelector('.budget-item-name-select');
            const manualInput = card.querySelector('.budget-item-name');
            
            if (selectElement && selectElement.value === 'custom') {
                if (!manualInput || !manualInput.value.trim()) {
                    showWarning('Por favor, preencha o nome do item quando escolher "Digitar manualmente"');
                    manualInput.focus();
                    return;
                }
            } else if (selectElement && !selectElement.value) {
                showWarning('Por favor, selecione um produto ou escolha "Digitar manualmente"');
                selectElement.focus();
                return;
            }
        }
    }

    const items = collectBudgetItems();
    if (items.length === 0) {
        showWarning('Adicione pelo menos um item ao orçamento');
        return;
    }

    // Validar que todos os itens têm pelo menos um fornecedor
    for (const item of items) {
        if (item.suppliers.length === 0) {
            showWarning(`O item "${item.item_name}" precisa ter pelo menos um fornecedor`);
            return;
        }
    }

    const paymentType = document.getElementById('budget-payment-type')?.value;
    if (!paymentType) {
        showWarning('Por favor, selecione o tipo de pagamento negociado');
        return;
    }

    if (!confirm('Confirma o envio do orçamento para aprovação da Gerência?')) {
        return;
    }

    try {
        // Primeiro salvar
        const solicitationId = document.getElementById('budget-solicitation-id').value;
        const notes = document.getElementById('budget-notes').value;
        const attachedQuotation = document.getElementById('budget-attached-quotation').value;

        const createResponse = await fetch(`${API_BASE_URL}/api/budgets`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                solicitation_id: parseInt(solicitationId),
                notes: notes || null,
                attached_quotation: attachedQuotation || null,
                payment_type: paymentType,
                items: items
            })
        });

        if (!createResponse.ok) {
            const error = await createResponse.json();
            throw new Error(error.detail || 'Erro ao criar orçamento');
        }

        const createResult = await createResponse.json();
        const budgetId = createResult.budget_id;

        // Depois submeter
        const submitResponse = await fetch(`${API_BASE_URL}/api/budgets/${budgetId}/submit`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!submitResponse.ok) {
            const error = await submitResponse.json();
            throw new Error(error.detail || 'Erro ao enviar orçamento');
        }

        showSuccess('Orçamento enviado para aprovação da Gerência!');

        const modal = bootstrap.Modal.getInstance(document.getElementById('createBudgetModal'));
        if (modal) modal.hide();

        await loadPendingApprovals();

    } catch (error) {
        console.error('Erro ao enviar orçamento:', error);
        showError('Erro ao enviar orçamento: ' + error.message);
    }
}

function collectBudgetItems() {
    const container = document.getElementById('budget-items-container');
    if (!container) return [];

    const items = [];
    const itemCards = container.querySelectorAll('.card');

    itemCards.forEach(card => {
        const selectElement = card.querySelector('.budget-item-name-select');
        const manualInput = card.querySelector('.budget-item-name');
        let itemName = '';
        
        if (selectElement && selectElement.value && selectElement.value !== 'custom') {
            const selectedOption = selectElement.options[selectElement.selectedIndex];
            itemName = selectedOption.dataset.name || selectedOption.text.split(' - ')[0];
        } else if (manualInput) {
            itemName = manualInput.value.trim();
        }
        
        const description = card.querySelector('.budget-item-description').value.trim();
        const quantity = parseInt(card.querySelector('.budget-item-quantity').value) || 1;

        if (!itemName) return;

        const suppliers = [];
        const supplierRows = card.querySelectorAll('.supplier-price-row');

        supplierRows.forEach(row => {
            const supplierId = row.querySelector('.budget-supplier-select').value;
            const unitPrice = parseFloat(row.querySelector('.budget-supplier-price').value) || 0;

            if (supplierId && unitPrice > 0) {
                suppliers.push({
                    supplier_id: parseInt(supplierId),
                    unit_price: unitPrice,
                    notes: null
                });
            }
        });

        if (suppliers.length > 0) {
            items.push({
                item_name: itemName,
                description: description || null,
                quantity: quantity,
                suppliers: suppliers
            });
        }
    });

    return items;
}

// Expor funções do Budget no escopo global para onclick handlers
window.addBudgetItem = addBudgetItem;
window.addSupplierToItem = addSupplierToItem;
window.onProductSelect = onProductSelect;
window.updateItemSupplierPrices = updateItemSupplierPrices;
window.calculateBudgetTotal = calculateBudgetTotal;
window.saveBudgetDraft = saveBudgetDraft;
window.submitBudget = submitBudget;

// ===========================
// GESTÃO FINANCEIRA
// ===========================
async function loadScheduledReleases() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        // 1. Carregar liberações já agendadas
        const scheduledResponse = await fetch(`${API_BASE_URL}/api/financial/scheduled-releases`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (scheduledResponse.ok) {
            const releases = await scheduledResponse.json();
            renderScheduledReleases(releases);
        } else {
            const tbody = document.getElementById('scheduled-releases-table');
            if (tbody) {
                tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted"><i class="fas fa-calendar-times fa-3x mb-2"></i><p>Nenhuma liberação agendada</p></td></tr>';
            }
        }

        // 2. Carregar solicitações aprovadas pelo nível 4 aguardando aprovação do nível 5
        const pendingApprovalResponse = await fetch(`${API_BASE_URL}/api/financial/pending-approval`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (pendingApprovalResponse.ok) {
            const pendingApproval = await pendingApprovalResponse.json();
            renderPendingFinancialApprovals(pendingApproval);
        } else {
            const tbody = document.getElementById('pending-financial-approvals-table');
            if (tbody) {
                tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted">Nenhuma solicitação aguardando aprovação financeira</td></tr>';
            }
        }

        // 3. Carregar solicitações aprovadas pelo nível 5 aguardando agendamento
        const pendingSchedulingResponse = await fetch(`${API_BASE_URL}/api/financial/pending-scheduling`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (pendingSchedulingResponse.ok) {
            const pendingScheduling = await pendingSchedulingResponse.json();
            renderPendingScheduling(pendingScheduling);
        } else {
            const tbody = document.getElementById('pending-scheduling-table');
            if (tbody) {
                tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Nenhuma solicitação aguardando agendamento</td></tr>';
            }
        }

        // Atualizar estatísticas
        updateFinancialStats();
    } catch (error) {
        console.error('Erro ao carregar gestão financeira:', error);
        const tables = ['scheduled-releases-table', 'pending-financial-approvals-table', 'pending-scheduling-table'];
        tables.forEach(tableId => {
            const tbody = document.getElementById(tableId);
            if (tbody) {
                tbody.innerHTML = '<tr><td colspan="9" class="text-center text-danger">Erro ao carregar dados</td></tr>';
            }
        });
    }
}

function renderPendingScheduling(solicitations) {
    const tbody = document.getElementById('pending-scheduling-table');
    if (!tbody) return;

    if (!solicitations || solicitations.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4"><i class="fas fa-calendar-alt fa-2x text-info mb-2"></i><br>Nenhuma solicitação aguardando agendamento</td></tr>';
        return;
    }

    tbody.innerHTML = solicitations.map(sol => {
        const approvedValue = sol.approved_value || sol.total_value;
        return `
        <tr class="align-middle">
            <td><span class="badge bg-secondary">#${sol.id}</span></td>
            <td>
                <div class="fw-bold">${escapeHtml(sol.title)}</div>
                <small class="text-success"><i class="fas fa-check"></i> Aprovado Financeiro</small>
            </td>
            <td>${escapeHtml(sol.requester_name)}</td>
            <td>${escapeHtml(sol.department_name)}</td>
            <td><span class="badge bg-success fs-6">R$ ${formatCurrency(approvedValue)}</span></td>
            <td>${formatDate(sol.created_at)}</td>
            <td>
                <button class="btn btn-sm btn-primary" onclick="showSchedulePaymentModal(${sol.id}, ${approvedValue})" title="Agendar Liberação">
                    <i class="fas fa-calendar-plus"></i> Agendar
                </button>
            </td>
        </tr>
    `}).join('');
}

function renderPendingFinancialApprovals(solicitations) {
    const tbody = document.getElementById('pending-financial-approvals-table');
    if (!tbody) return;

    if (!solicitations || solicitations.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted py-4"><i class="fas fa-check-circle fa-2x text-success mb-2"></i><br>Nenhuma solicitação aguardando aprovação financeira</td></tr>';
        return;
    }

    tbody.innerHTML = solicitations.map(sol => {
        const displayValue = sol.budget_value > 0 ? sol.budget_value : sol.total_value;
        return `
            <tr class="align-middle">
                <td><span class="badge bg-secondary">#${sol.id}</span></td>
                <td>
                    <div class="fw-bold">${escapeHtml(sol.title)}</div>
                    <small class="text-muted">Aprovado Nível 4</small>
                </td>
                <td>${escapeHtml(sol.requester_name)}</td>
                <td>${escapeHtml(sol.department_name)}</td>
                <td>
                    <span class="badge bg-primary fs-6">R$ ${formatCurrency(displayValue)}</span>
                </td>
                <td><span class="badge badge-priority bg-${getPriorityColor(sol.priority)}">${sol.priority.toUpperCase()}</span></td>
                <td>${formatDate(sol.created_at)}</td>
                <td>
                    <div class="btn-group-vertical btn-group-sm">
                        <button class="btn btn-info" onclick="viewSolicitationDetails(${sol.id})" title="Ver Detalhes">
                            <i class="fas fa-eye me-1"></i>Detalhes
                        </button>
                        <button class="btn btn-success" onclick="showSchedulePaymentModal(${sol.id}, ${displayValue})" title="Aprovar e Agendar">
                            <i class="fas fa-calendar-check me-1"></i>Agendar
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

let paymentCalendarData = [];
let paymentCalendarMonth = new Date().getMonth();
let paymentCalendarYear = new Date().getFullYear();

async function updateFinancialStats() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/financial/stats`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (response.ok) {
            const stats = await response.json();
            
            const totalScheduled = document.getElementById('total-scheduled');
            const countScheduled = document.getElementById('count-scheduled');
            const nextReleaseDate = document.getElementById('next-release-date');
            const nextReleaseValue = document.getElementById('next-release-value');
            const monthTotal = document.getElementById('month-total');
            const monthCount = document.getElementById('month-count');
            const nextMonthTotal = document.getElementById('next-month-total');
            const nextMonthCount = document.getElementById('next-month-count');

            if (totalScheduled) totalScheduled.textContent = `R$ ${parseFloat(stats.total_scheduled || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2})}`;
            if (countScheduled) countScheduled.textContent = `${stats.count_scheduled || 0} liberações`;
            if (nextReleaseDate) nextReleaseDate.textContent = stats.next_release_date ? formatDate(stats.next_release_date) : '-';
            if (nextReleaseValue) nextReleaseValue.textContent = stats.next_release_value ? `R$ ${parseFloat(stats.next_release_value).toLocaleString('pt-BR', {minimumFractionDigits: 2})}` : '-';
            if (monthTotal) monthTotal.textContent = `R$ ${parseFloat(stats.month_total || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2})}`;
            if (monthCount) monthCount.textContent = `${stats.month_count || 0} liberações`;
            if (nextMonthTotal) nextMonthTotal.textContent = `R$ ${parseFloat(stats.next_month_total || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2})}`;
            if (nextMonthCount) nextMonthCount.textContent = `${stats.next_month_count || 0} liberações`;

            paymentCalendarData = stats.releases_by_date || [];
            renderPaymentCalendar();
        }
    } catch (error) {
        console.error('Erro ao carregar estatísticas financeiras:', error);
    }
}

function renderPaymentCalendar() {
    const container = document.getElementById('payment-calendar');
    const monthLabel = document.getElementById('payment-calendar-month');
    if (!container) return;

    const monthNames = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 
                        'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

    if (monthLabel) monthLabel.textContent = `${monthNames[paymentCalendarMonth]} ${paymentCalendarYear}`;

    const firstDay = new Date(paymentCalendarYear, paymentCalendarMonth, 1);
    const lastDay = new Date(paymentCalendarYear, paymentCalendarMonth + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startDayOfWeek = firstDay.getDay();

    let html = `
        <div class="col-12">
            <div class="row text-center mb-2">
                <div class="col p-1"><small class="fw-bold text-muted">Dom</small></div>
                <div class="col p-1"><small class="fw-bold text-muted">Seg</small></div>
                <div class="col p-1"><small class="fw-bold text-muted">Ter</small></div>
                <div class="col p-1"><small class="fw-bold text-muted">Qua</small></div>
                <div class="col p-1"><small class="fw-bold text-muted">Qui</small></div>
                <div class="col p-1"><small class="fw-bold text-muted">Sex</small></div>
                <div class="col p-1"><small class="fw-bold text-muted">Sáb</small></div>
            </div>
            <div class="row text-center">`;

    for (let i = 0; i < startDayOfWeek; i++) {
        html += '<div class="col p-1"></div>';
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${paymentCalendarYear}-${String(paymentCalendarMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const releases = paymentCalendarData.filter(r => r.date === dateStr);
        const currentDate = new Date(paymentCalendarYear, paymentCalendarMonth, day);

        let bgClass = 'bg-light';
        let textClass = '';
        let totalValue = 0;

        if (releases.length > 0) {
            totalValue = releases.reduce((sum, r) => sum + parseFloat(r.value || 0), 0);
            const hasPaid = releases.some(r => r.status === 'paid');
            const hasScheduled = releases.some(r => r.status === 'scheduled');
            const isOverdue = currentDate < today && hasScheduled;

            if (hasPaid) {
                bgClass = 'bg-success text-white';
            } else if (isOverdue) {
                bgClass = 'bg-danger text-white';
            } else if (hasScheduled) {
                bgClass = 'bg-warning';
            }
        }

        const isToday = currentDate.getTime() === today.getTime();
        const todayBorder = isToday ? 'border border-2 border-primary' : '';

        html += `
            <div class="col p-1">
                <div class="rounded ${bgClass} ${todayBorder} p-2" style="min-height: 60px; cursor: ${releases.length > 0 ? 'pointer' : 'default'};"
                     ${releases.length > 0 ? `onclick="showDayPayments('${dateStr}')" title="R$ ${totalValue.toLocaleString('pt-BR', {minimumFractionDigits: 2})}"` : ''}>
                    <div class="fw-bold">${day}</div>
                    ${releases.length > 0 ? `<small>${releases.length} pgto(s)</small>` : ''}
                </div>
            </div>`;

        if ((startDayOfWeek + day) % 7 === 0 && day < daysInMonth) {
            html += '</div><div class="row text-center">';
        }
    }

    html += '</div></div>';
    container.innerHTML = html;
}

function changePaymentCalendarMonth(delta) {
    paymentCalendarMonth += delta;
    if (paymentCalendarMonth > 11) {
        paymentCalendarMonth = 0;
        paymentCalendarYear++;
    } else if (paymentCalendarMonth < 0) {
        paymentCalendarMonth = 11;
        paymentCalendarYear--;
    }
    updateFinancialStats();
}

function showDayPayments(dateStr) {
    const releases = paymentCalendarData.filter(r => r.date === dateStr);
    if (releases.length === 0) return;

    let message = `Pagamentos em ${formatDate(dateStr)}:\n\n`;
    releases.forEach(r => {
        message += `- ${r.title}: R$ ${parseFloat(r.value).toLocaleString('pt-BR', {minimumFractionDigits: 2})} (${r.status === 'paid' ? 'Pago' : 'Agendado'})\n`;
    });
    showInfo(message);
}

async function showSchedulePaymentModal(solicitationId, totalValue) {
    console.log('showSchedulePaymentModal chamado:', solicitationId, totalValue);
    
    const modalEl = document.getElementById('schedulePaymentModal');
    if (!modalEl) {
        console.error('Modal schedulePaymentModal não encontrado no DOM');
        showError('Erro: Modal de agendamento não encontrado. Recarregue a página.');
        return;
    }
    
    const solIdEl = document.getElementById('schedule-solicitation-id');
    const valueEl = document.getElementById('schedule-approved-value');
    const dateEl = document.getElementById('schedule-release-date');
    
    if (!solIdEl || !valueEl) {
        console.error('Campos do modal não encontrados');
        showError('Erro: Campos do modal não encontrados. Recarregue a página.');
        return;
    }
    
    solIdEl.value = solicitationId;
    valueEl.value = totalValue;
    
    if (dateEl) {
        const today = new Date();
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);
        dateEl.min = tomorrow.toISOString().split('T')[0];
    }
    
    const notesEl = document.getElementById('schedule-notes');
    if (notesEl) notesEl.value = '';
    
    try {
        const modal = new bootstrap.Modal(modalEl);
        modal.show();
        console.log('Modal exibido com sucesso');
    } catch (err) {
        console.error('Erro ao exibir modal:', err);
        showError('Erro ao abrir modal de agendamento: ' + err.message);
    }
}
window.showSchedulePaymentModal = showSchedulePaymentModal;

async function submitSchedulePayment() {
    console.log('=== submitSchedulePayment CHAMADA ===');
    
    const token = localStorage.getItem('token');
    if (!token) {
        console.log('Erro: Token não encontrado');
        showError('Sessão expirada. Faça login novamente.');
        return;
    }

    const solicitationId = document.getElementById('schedule-solicitation-id')?.value;
    const releaseDate = document.getElementById('schedule-release-date')?.value;
    const approvedValue = document.getElementById('schedule-approved-value')?.value;
    const notes = document.getElementById('schedule-notes')?.value || '';

    console.log('Dados do agendamento:', { solicitationId, releaseDate, approvedValue, notes });

    if (!solicitationId) {
        console.log('Erro: ID da solicitação não encontrado');
        showError('ID da solicitação não encontrado');
        return;
    }

    if (!releaseDate || !approvedValue) {
        console.log('Erro: Campos obrigatórios não preenchidos');
        showWarning('Preencha todos os campos obrigatórios');
        return;
    }

    try {
        console.log('Enviando requisição para API...');
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}/schedule-release`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                scheduled_release_date: releaseDate,
                final_approved_value: parseFloat(approvedValue),
                release_notes: notes
            })
        });

        console.log('Resposta recebida:', response.status);

        if (!response.ok) {
            const error = await response.json();
            console.log('Erro da API:', error);
            throw new Error(error.detail || 'Erro ao agendar pagamento');
        }

        console.log('Agendamento realizado com sucesso!');
        showSuccess('Pagamento agendado com sucesso!');

        const modal = bootstrap.Modal.getInstance(document.getElementById('schedulePaymentModal'));
        if (modal) modal.hide();

        // Recarregar a lista de liberações agendadas
        loadScheduledReleases();
    } catch (error) {
        console.error('Erro ao agendar pagamento:', error);
        showError('Erro ao agendar pagamento: ' + error.message);
    }
}
window.submitSchedulePayment = submitSchedulePayment;

function renderScheduledReleases(releases) {
    const tbody = document.getElementById('scheduled-releases-table');
    if (!tbody) return;

    if (!releases || releases.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="text-center text-muted">
                    <i class="fas fa-calendar-times fa-3x mb-2"></i>
                    <p>Nenhuma liberação agendada</p>
                </td>
            </tr>
        `;
        return;
    }

    const paymentTypeLabels = {
        'dinheiro': '<span class="badge bg-success">Dinheiro</span>',
        'boleto': '<span class="badge bg-primary">Boleto</span>',
        'pix': '<span class="badge bg-info">PIX</span>',
        'faturado': '<span class="badge bg-warning text-dark">Faturado</span>'
    };

    tbody.innerHTML = releases.map(rel => {
        const approvedValue = rel.approved_value || rel.final_approved_value || rel.total_value || 0;
        return `
        <tr>
            <td>${rel.id}</td>
            <td>${escapeHtml(rel.title)}</td>
            <td>${escapeHtml(rel.requester)}</td>
            <td>${escapeHtml(rel.department)}</td>
            <td>R$ ${parseFloat(approvedValue).toLocaleString('pt-BR', {minimumFractionDigits: 2})}</td>
            <td>${formatDate(rel.scheduled_release_date)}</td>
            <td>${rel.payment_type ? paymentTypeLabels[rel.payment_type] || rel.payment_type : '<span class="badge bg-secondary">Não definido</span>'}</td>
            <td>
                <div class="btn-group btn-group-sm">
                    <button class="btn btn-info" onclick="viewSolicitationDetails(${rel.id})" title="Ver Detalhes">
                        <i class="fas fa-eye"></i>
                    </button>
                    <button class="btn btn-success" onclick="showConfirmPaymentModal(${rel.id}, '${escapeHtml(rel.title)}', ${approvedValue}, '${rel.payment_type || ''}')" title="Confirmar Pagamento">
                        <i class="fas fa-check-circle"></i> Confirmar
                    </button>
                </div>
            </td>
        </tr>
    `;}).join('');
}

function showConfirmPaymentModal(solicitationId, title, value, currentPaymentType) {
    const existingModal = document.getElementById('confirmPaymentModal');
    if (existingModal) existingModal.remove();

    const modalHtml = `
        <div class="modal fade" id="confirmPaymentModal" tabindex="-1">
            <div class="modal-dialog modal-lg">
                <div class="modal-content">
                    <div class="modal-header bg-success text-white">
                        <h5 class="modal-title"><i class="fas fa-check-circle me-2"></i>Confirmar Pagamento</h5>
                        <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body">
                        <input type="hidden" id="confirm-payment-solicitation-id" value="${solicitationId}">
                        
                        <div class="alert alert-info">
                            <strong>Solicitação #${solicitationId}:</strong> ${escapeHtml(title)}<br>
                            <strong>Valor:</strong> R$ ${parseFloat(value).toLocaleString('pt-BR', {minimumFractionDigits: 2})}
                        </div>
                        
                        <div class="mb-3">
                            <label class="form-label"><i class="fas fa-credit-card me-1"></i>Tipo de Pagamento *</label>
                            <select class="form-select" id="confirm-payment-type" required>
                                <option value="">Selecione...</option>
                                <option value="dinheiro" ${currentPaymentType === 'dinheiro' ? 'selected' : ''}>Dinheiro</option>
                                <option value="boleto" ${currentPaymentType === 'boleto' ? 'selected' : ''}>Boleto</option>
                                <option value="pix" ${currentPaymentType === 'pix' ? 'selected' : ''}>PIX</option>
                                <option value="faturado" ${currentPaymentType === 'faturado' ? 'selected' : ''}>Faturado</option>
                            </select>
                            <small class="text-muted">Confirme ou altere o tipo de pagamento</small>
                        </div>
                        
                        <div class="mb-3">
                            <label class="form-label"><i class="fas fa-file-invoice me-1"></i>Anexar Comprovante/Nota Fiscal (opcional)</label>
                            <div class="border rounded p-3 bg-light">
                                <input type="file" class="form-control" id="confirm-payment-document" accept=".pdf,.jpg,.jpeg,.png,.gif" onchange="handlePaymentDocumentSelect(event)">
                                <small class="text-muted d-block mt-1">Formatos: PDF, JPG, PNG, GIF (máx. 10MB)</small>
                                <div id="confirm-payment-document-preview" class="mt-2"></div>
                            </div>
                        </div>
                        
                        <div class="mb-3">
                            <label class="form-label"><i class="fas fa-comment me-1"></i>Observações (opcional)</label>
                            <textarea class="form-control" id="confirm-payment-notes" rows="2" placeholder="Observações sobre o pagamento..."></textarea>
                        </div>
                        
                        <div class="alert alert-warning">
                            <i class="fas fa-exclamation-triangle me-2"></i>
                            <strong>Atenção:</strong> Ao confirmar o pagamento, a solicitação será marcada como <strong>Concluída</strong>.
                        </div>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                            <i class="fas fa-times me-1"></i>Cancelar
                        </button>
                        <button type="button" class="btn btn-success" onclick="submitPaymentConfirmation()">
                            <i class="fas fa-check me-1"></i>Confirmar Pagamento
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHtml);
    const modal = new bootstrap.Modal(document.getElementById('confirmPaymentModal'));
    modal.show();
}
window.showConfirmPaymentModal = showConfirmPaymentModal;

let paymentDocumentBase64 = null;
let paymentDocumentName = null;

function handlePaymentDocumentSelect(event) {
    const file = event.target.files[0];
    const preview = document.getElementById('confirm-payment-document-preview');
    
    if (!file) {
        paymentDocumentBase64 = null;
        paymentDocumentName = null;
        preview.innerHTML = '';
        return;
    }

    if (file.size > 10 * 1024 * 1024) {
        showWarning('Arquivo muito grande. Máximo 10MB');
        event.target.value = '';
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        paymentDocumentBase64 = e.target.result;
        paymentDocumentName = file.name;
        
        const isImage = file.type.startsWith('image/');
        preview.innerHTML = `
            <div class="d-flex align-items-center p-2 border rounded bg-white">
                <i class="fas ${isImage ? 'fa-image text-primary' : 'fa-file-pdf text-danger'} me-2 fa-lg"></i>
                <span class="flex-grow-1">${escapeHtml(file.name)}</span>
                <button type="button" class="btn btn-sm btn-outline-danger" onclick="clearPaymentDocument()">
                    <i class="fas fa-times"></i>
                </button>
            </div>
        `;
    };
    reader.readAsDataURL(file);
}
window.handlePaymentDocumentSelect = handlePaymentDocumentSelect;

function clearPaymentDocument() {
    paymentDocumentBase64 = null;
    paymentDocumentName = null;
    document.getElementById('confirm-payment-document').value = '';
    document.getElementById('confirm-payment-document-preview').innerHTML = '';
}
window.clearPaymentDocument = clearPaymentDocument;

async function submitPaymentConfirmation() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const solicitationId = document.getElementById('confirm-payment-solicitation-id').value;
    const paymentType = document.getElementById('confirm-payment-type').value;
    const notes = document.getElementById('confirm-payment-notes').value;

    if (!paymentType) {
        showWarning('Selecione o tipo de pagamento');
        return;
    }

    if (!confirm('Confirmar o pagamento e concluir esta solicitação?')) {
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}/confirm-payment`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                payment_type: paymentType,
                notes: notes || null,
                document_data: paymentDocumentBase64 || null,
                document_name: paymentDocumentName || null
            })
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao confirmar pagamento');
        }

        showSuccess('Pagamento confirmado! Solicitação concluída com sucesso.');

        paymentDocumentBase64 = null;
        paymentDocumentName = null;

        const modal = bootstrap.Modal.getInstance(document.getElementById('confirmPaymentModal'));
        if (modal) modal.hide();

        loadScheduledReleases();
    } catch (error) {
        console.error('Erro ao confirmar pagamento:', error);
        showError('Erro ao confirmar pagamento: ' + error.message);
    }
}
window.submitPaymentConfirmation = submitPaymentConfirmation;

// ===========================
// GESTÃO DE REVISÕES (Níveis 2 e 4)
// ===========================
async function loadManagerReviews() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const tbody = document.getElementById('manager-reviews-table');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="10" class="text-center"><div class="spinner-border text-primary" role="status"></div></td></tr>';

    try {
        const statusFilter = document.getElementById('status-filter-reviews')?.value || 'pending';
        const sortBy = document.getElementById('sort-reviews')?.value || 'date';

        // Buscar todas as solicitações que ainda não chegaram ao nível 5 (pendentes no fluxo)
        const response = await fetch(`${API_BASE_URL}/api/solicitations/manager-reviews?status=${statusFilter}&sort=${sortBy}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) throw new Error('Erro ao carregar solicitações');

        const solicitations = await response.json();
        renderManagerReviews(solicitations);

    } catch (error) {
        console.error('Erro ao carregar revisões:', error);
        tbody.innerHTML = '<tr><td colspan="10" class="text-center text-danger">Erro ao carregar dados</td></tr>';
    }
}

function renderManagerReviews(solicitations) {
    const tbody = document.getElementById('manager-reviews-table');
    if (!tbody) return;

    if (!solicitations || solicitations.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="10" class="text-center text-muted py-4">
                    <i class="fas fa-clipboard-check fa-2x mb-2"></i>
                    <p>Nenhuma solicitação encontrada</p>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = solicitations.map(sol => `
        <tr class="align-middle">
            <td><span class="badge bg-secondary">#${sol.id}</span></td>
            <td>
                <div class="fw-bold">${escapeHtml(sol.title)}</div>
                <small class="text-muted">${escapeHtml(sol.description || '').substring(0, 50)}${sol.description?.length > 50 ? '...' : ''}</small>
            </td>
            <td>${escapeHtml(sol.requester_name)}</td>
            <td>${escapeHtml(sol.department_name)}</td>
            <td>${escapeHtml(sol.category || '-')}</td>
            <td><span class="badge badge-priority bg-${getPriorityColor(sol.priority)}">${sol.priority.toUpperCase()}</span></td>
            <td>
                <span class="badge ${getStatusBadgeClass(sol.status)}">${getStatusName(sol.status)}</span>
                <br><small class="text-muted">Nível ${sol.current_approval_level}</small>
            </td>
            <td>${sol.expected_delivery ? formatDate(sol.expected_delivery) : '-'}</td>
            <td>${formatDate(sol.created_at)}</td>
            <td>
                <div class="btn-group btn-group-sm">
                    <button class="btn btn-info" onclick="viewSolicitationDetails(${sol.id})" title="Ver Detalhes">
                        <i class="fas fa-eye"></i>
                    </button>
                    ${sol.current_approval_level < 5 ? `
                        <button class="btn btn-primary" onclick="openApprovalModal(${sol.id})" title="Avaliar">
                            <i class="fas fa-clipboard-check"></i>
                        </button>
                    ` : ''}
                </div>
            </td>
        </tr>
    `).join('');
}

// ===========================
// FORNECEDORES
// ===========================
async function loadSuppliersMain() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const tbody = document.getElementById('suppliers-main-table');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="7" class="text-center"><div class="spinner-border" role="status"></div><p class="mt-2">Carregando...</p></td></tr>';

    try {
        const response = await fetch(`${API_BASE_URL}/api/suppliers`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao carregar fornecedores');

        const suppliers = await response.json();
        renderSuppliersMain(suppliers);
    } catch (error) {
        console.error('Erro ao carregar fornecedores:', error);
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-danger">Erro ao carregar fornecedores</td></tr>';
    }
}

function renderSuppliersMain(suppliers) {
    const tbody = document.getElementById('suppliers-main-table');
    if (!tbody) return;

    if (!suppliers || suppliers.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Nenhum fornecedor encontrado</td></tr>';
        return;
    }

    tbody.innerHTML = suppliers.map(supplier => `
        <tr>
            <td>${supplier.id}</td>
            <td>${supplier.name}</td>
            <td>${supplier.cnpj || '-'}</td>
            <td>
                ${supplier.email ? `<div><i class="fas fa-envelope me-1"></i>${supplier.email}</div>` : ''}
                ${supplier.phone ? `<div><i class="fas fa-phone me-1"></i>${supplier.phone}</div>` : ''}
                ${!supplier.email && !supplier.phone ? '-' : ''}
            </td>
            <td>
                <span class="badge bg-info">-</span>
            </td>
            <td><span class="badge bg-${supplier.is_active ? 'success' : 'danger'}">${supplier.is_active ? 'Ativo' : 'Inativo'}</span></td>
            <td>
                <button class="btn btn-sm btn-warning" onclick="editSupplier(${supplier.id})" title="Editar">
                    <i class="fas fa-edit"></i>
                </button>
                <button class="btn btn-sm btn-danger" onclick="deleteSupplier(${supplier.id})" title="Excluir">
                    <i class="fas fa-trash"></i>
                </button>
            </td>
        </tr>
    `).join('');
}

// ===========================
// PRODUTOS
// ===========================
async function loadItemsMain() {
    const token = localStorage.getItem('token');
    if (!token) {
        console.error('Token não encontrado');
        return;
    }

    const container = document.getElementById('products-content');
    if (!container) {
        console.error('Container products-content não encontrado');
        return;
    }

    // SEMPRE recriar a estrutura HTML completa
    container.innerHTML = `
        <div class="d-flex flex-column flex-md-row justify-content-between align-items-start align-items-md-center mb-4 gap-2">
            <h2 class="mb-0"><i class="fas fa-box me-2"></i>Gerenciar Produtos e Serviços</h2>
            <div class="btn-group">
                <button class="btn btn-outline-primary btn-sm" onclick="showNfeImportModal()">
                    <i class="fas fa-file-import me-1"></i>Importar XML NF
                </button>
                <button class="btn btn-success btn-sm" onclick="showCreateItemModal()">
                    <i class="fas fa-plus-circle me-1"></i>Novo Produto
                </button>
            </div>
        </div>
        <div class="card">
            <div class="card-header">
                <div class="row align-items-center">
                    <div class="col-md-6">
                        <h5 class="mb-0"><i class="fas fa-list me-2"></i>Lista de Produtos</h5>
                    </div>
                    <div class="col-md-6">
                        <input type="text" class="form-control" id="search-products-main" placeholder="🔍 Buscar produtos...">
                    </div>
                </div>
            </div>
            <div class="card-body p-0">
                <div class="table-responsive">
                    <table class="table table-hover mb-0">
                        <thead class="bg-light">
                            <tr>
                                <th width="60">ID</th>
                                <th>Nome</th>
                                <th>Categoria</th>
                                <th>Departamento</th>
                                <th>Estoque</th>
                                <th>Preço Padrão</th>
                                <th>Fornecedor Padrão</th>
                                <th width="100">Status</th>
                                <th width="120">Ações</th>
                            </tr>
                        </thead>
                        <tbody id="products-main-table">
                            <tr>
                                <td colspan="9" class="text-center"><div class="spinner-border" role="status"></div><p class="mt-2">Carregando produtos...</p></td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    `;

    // Aguardar um momento para garantir que o DOM foi atualizado
    await new Promise(resolve => setTimeout(resolve, 100));

    const tbody = document.getElementById('products-main-table');
    if (!tbody) {
        console.error('Tbody products-main-table não encontrado após criação');
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/items`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({ detail: 'Erro desconhecido' }));
            throw new Error(errorData.detail || 'Erro ao carregar produtos');
        }

        const items = await response.json();

        if (!Array.isArray(items)) {
            throw new Error('Resposta inválida da API');
        }

        renderItemsMain(items);
    } catch (error) {
        console.error('Erro ao carregar produtos:', error);
        const tbodyCheck = document.getElementById('products-main-table');
        if (tbodyCheck) {
            tbodyCheck.innerHTML = `<tr><td colspan="8" class="text-center text-danger">
                <i class="fas fa-exclamation-triangle fa-2x mb-2"></i>
                <p>Erro ao carregar produtos: ${error.message}</p>
                <button class="btn btn-sm btn-primary" onclick="loadItemsMain()">
                    <i class="fas fa-sync me-1"></i>Tentar Novamente
                </button>
            </td></tr>`;
        }
    }
}

function renderItemsMain(items) {
    const tbody = document.getElementById('products-main-table');
    if (!tbody) {
        console.error('Tbody não encontrado ao renderizar produtos');
        return;
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="9" class="text-center text-muted">
                    <i class="fas fa-inbox fa-3x mb-2"></i>
                    <p>Nenhum produto cadastrado ainda</p>
                    <button class="btn btn-sm btn-success" onclick="showCreateItemModal()">
                        <i class="fas fa-plus me-1"></i>Cadastrar Primeiro Produto
                    </button>
                </td>
            </tr>
        `;
        return;
    }

    try {
        tbody.innerHTML = items.map(item => `
            <tr>
                <td>${item.id || '-'}</td>
                <td>${item.name || '-'}</td>
                <td>${item.category || '-'}</td>
                <td>${item.department_name || '-'}</td>
                <td>${parseFloat(item.stock_quantity || 0).toFixed(3)}</td>
                <td>R$ ${parseFloat(item.default_price || 0).toFixed(2)}</td>
                <td>${item.default_supplier_name || '-'}</td>
                <td><span class="badge bg-${item.is_active ? 'success' : 'danger'}">${item.is_active ? 'Ativo' : 'Inativo'}</span></td>
                <td>
                    <button class="btn btn-sm btn-warning" onclick="editItem(${item.id})" title="Editar">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn btn-sm btn-danger" onclick="deleteItem(${item.id})" title="Excluir">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            </tr>
        `).join('');
    } catch (error) {
        console.error('Erro ao renderizar produtos:', error);
        tbody.innerHTML = `<tr><td colspan="9" class="text-center text-danger">Erro ao exibir produtos</td></tr>`;
    }
}

function showNfeImportModal() {
    const resultContainer = document.getElementById('nfe-import-result');
    const fileInput = document.getElementById('nfe-xml-file');
    if (resultContainer) resultContainer.innerHTML = '';
    if (fileInput) fileInput.value = '';

    const modalElement = document.getElementById('nfeImportModal');
    if (!modalElement) {
        showError('Modal de importação XML não encontrado');
        return;
    }
    const modal = bootstrap.Modal.getOrCreateInstance(modalElement);
    modal.show();
}

async function submitNfeImport() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const fileInput = document.getElementById('nfe-xml-file');
    const includeFinancial = document.getElementById('nfe-include-financial');
    const resultContainer = document.getElementById('nfe-import-result');
    const confirmBtn = document.getElementById('nfe-import-confirm-btn');

    if (!fileInput || !fileInput.files || fileInput.files.length === 0) {
        showWarning('Selecione um arquivo XML para importar');
        return;
    }

    const formData = new FormData();
    formData.append('file', fileInput.files[0]);
    const includeParam = includeFinancial && includeFinancial.checked ? 'true' : 'false';

    if (confirmBtn) {
        confirmBtn.disabled = true;
        confirmBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2" role="status"></span>Importando...';
    }
    if (resultContainer) {
        resultContainer.innerHTML = '<div class="text-muted">Processando XML...</div>';
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/items/import-nfe-xml?include_financial=${includeParam}`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` },
            body: formData
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.detail || 'Erro ao importar XML');
        }

        const summary = data.summary || {};
        const financialInfo = data.financial
            ? `<div><strong>Total Financeiro:</strong> R$ ${parseFloat(data.financial.total_import_value || 0).toFixed(2)}</div>`
            : '';

        if (resultContainer) {
            resultContainer.innerHTML = `
                <div class="alert alert-success mb-2 py-2">
                    <div><strong>Importação concluída.</strong></div>
                    <div>Itens no XML: ${summary.total_xml_items || 0}</div>
                    <div>Criados: ${summary.created_items || 0} | Atualizados: ${summary.updated_items || 0} | Erros: ${summary.errors_count || 0}</div>
                    ${financialInfo}
                </div>
            `;
        }

        showSuccess('XML importado com sucesso');
        await loadItemsMain();
    } catch (error) {
        console.error('Erro na importação XML:', error);
        if (resultContainer) {
            resultContainer.innerHTML = `<div class="alert alert-danger mb-2 py-2">${escapeHtml(error.message || 'Erro na importação')}</div>`;
        }
        showError(error.message || 'Erro ao importar XML');
    } finally {
        if (confirmBtn) {
            confirmBtn.disabled = false;
            confirmBtn.innerHTML = '<i class="fas fa-upload me-1"></i>Importar XML';
        }
    }
}

// ===========================
// EMPRÉSTIMO DE FERRAMENTAS
// ===========================
async function loadToolLoansModule() {
    await Promise.all([
        loadToolLoansDashboardCards(),
        loadInternalInventoryTable(),
        loadToolLoansTable()
    ]);
}

async function loadToolLoansDashboardCards() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/tool-loans/dashboard`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.detail || 'Erro ao carregar painel de empréstimos');
        }
        const data = await response.json();
        const totals = data.totals || {};
        const totalItemsEl = document.getElementById('tool-loans-total-items');
        const loanedItemsEl = document.getElementById('tool-loans-loaned-items');
        const overdueItemsEl = document.getElementById('tool-loans-overdue-items');
        const maintenanceItemsEl = document.getElementById('tool-loans-maintenance-items');

        if (totalItemsEl) totalItemsEl.textContent = totals.total_items || 0;
        if (loanedItemsEl) loanedItemsEl.textContent = totals.loaned_items || 0;
        if (overdueItemsEl) overdueItemsEl.textContent = totals.overdue_items || 0;
        if (maintenanceItemsEl) maintenanceItemsEl.textContent = totals.in_maintenance || 0;
    } catch (error) {
        console.error('Erro ao carregar cards de empréstimo:', error);
        showError(error.message || 'Erro ao carregar dashboard de empréstimos');
    }
}

function getInventoryStatusBadge(status) {
    const parsed = String(status || '').toUpperCase();
    const mapping = {
        DISPONIVEL: 'success',
        EMPRESTADO: 'warning',
        MANUTENCAO: 'danger',
        INATIVO: 'secondary'
    };
    return `<span class="badge bg-${mapping[parsed] || 'secondary'}">${parsed || '-'}</span>`;
}

function getLoanStatusBadge(status) {
    const parsed = String(status || '').toUpperCase();
    const mapping = {
        EMPRESTADO: 'warning',
        ATRASADO: 'danger',
        DEVOLVIDO: 'success',
        DEVOLVIDO_COM_RESSALVA: 'info'
    };
    return `<span class="badge bg-${mapping[parsed] || 'secondary'}">${parsed || '-'}</span>`;
}

async function loadInternalInventoryTable() {
    const token = localStorage.getItem('token');
    const tbody = document.getElementById('internal-inventory-table');
    if (!token || !tbody) return;

    const statusFilter = document.getElementById('inventory-status-filter');
    const statusValue = statusFilter ? statusFilter.value : '';
    const query = statusValue ? `?status=${encodeURIComponent(statusValue)}&only_internal_use=true` : '?only_internal_use=true';

    tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Carregando...</td></tr>';

    try {
        const response = await fetch(`${API_BASE_URL}/api/internal-inventory${query}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.detail || 'Erro ao carregar inventário interno');
        }
        const items = await response.json();
        if (!items.length) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Nenhuma ferramenta interna cadastrada</td></tr>';
            return;
        }

        tbody.innerHTML = items.map(item => `
            <tr>
                <td>${item.id}</td>
                <td>
                    <div class="fw-semibold">${escapeHtml(item.tool_name || '-')}</div>
                    <small class="text-muted">Origem: ${item.source_item_id || '-'}</small>
                </td>
                <td>${escapeHtml(item.conservation_state || '-')}</td>
                <td>${getInventoryStatusBadge(item.status)}</td>
                <td>${escapeHtml(item.warehouse_location || '-')}</td>
            </tr>
        `).join('');
    } catch (error) {
        console.error('Erro ao carregar inventário:', error);
        tbody.innerHTML = `<tr><td colspan="5" class="text-center text-danger">${escapeHtml(error.message || 'Erro ao carregar inventário')}</td></tr>`;
    }
}

async function loadToolLoansTable() {
    const token = localStorage.getItem('token');
    const tbody = document.getElementById('tool-loans-table');
    if (!token || !tbody) return;

    tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Carregando...</td></tr>';
    try {
        const response = await fetch(`${API_BASE_URL}/api/tool-loans`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.detail || 'Erro ao carregar empréstimos');
        }
        const loans = await response.json();
        if (!loans.length) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Nenhum empréstimo registrado</td></tr>';
            return;
        }

        tbody.innerHTML = loans.map(loan => `
            <tr>
                <td>${loan.id}</td>
                <td>${escapeHtml(loan.tool_name || '-')}</td>
                <td>${escapeHtml(loan.employee_identifier || '-')}</td>
                <td>${getLoanStatusBadge(loan.status)}</td>
                <td>
                    ${(loan.status === 'EMPRESTADO' || loan.status === 'ATRASADO')
                        ? `<button class="btn btn-sm btn-success" onclick="showCheckinModal(${loan.id})"><i class="fas fa-undo me-1"></i>Check-in</button>`
                        : '<span class="text-muted">Finalizado</span>'}
                </td>
            </tr>
        `).join('');
    } catch (error) {
        console.error('Erro ao carregar empréstimos:', error);
        tbody.innerHTML = `<tr><td colspan="5" class="text-center text-danger">${escapeHtml(error.message || 'Erro ao carregar empréstimos')}</td></tr>`;
    }
}

async function submitInternalInventoryForm() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const payload = {
        source_item_id: parseInt(document.getElementById('inventory-source-item-id').value, 10),
        tool_name: document.getElementById('inventory-tool-name').value.trim(),
        category: document.getElementById('inventory-category').value.trim(),
        conservation_state: document.getElementById('inventory-conservation-state').value,
        warehouse_location: document.getElementById('inventory-location').value.trim(),
        qr_code: (document.getElementById('inventory-qr-code').value || '').trim() || null,
        is_active: true
    };

    if (!payload.source_item_id || !payload.tool_name || !payload.category || !payload.warehouse_location) {
        showWarning('Preencha todos os campos obrigatórios do inventário interno');
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/internal-inventory`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.detail || 'Erro ao cadastrar ferramenta interna');
        }
        showSuccess('Ferramenta adicionada ao inventário interno com sucesso');
        document.getElementById('internal-inventory-form').reset();
        document.getElementById('inventory-category').value = 'Uso Interno';
        await loadToolLoansModule();
    } catch (error) {
        console.error('Erro ao cadastrar inventário interno:', error);
        showError(error.message || 'Erro ao cadastrar inventário interno');
    }
}

async function syncInternalInventory() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/internal-inventory/sync`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.detail || 'Erro ao sincronizar inventário interno');
        }
        const result = await response.json();
        showSuccess(`Sincronização concluída. Novos: ${result.created || 0} | Atualizados: ${result.updated || 0}`);
        await loadToolLoansModule();
    } catch (error) {
        console.error('Erro na sincronização do inventário:', error);
        showError(error.message || 'Erro ao sincronizar inventário');
    }
}

async function submitToolCheckout() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const inventoryIdRaw = document.getElementById('checkout-inventory-id').value;
    const qrCode = (document.getElementById('checkout-qr-code').value || '').trim();
    const employeeIdentifier = (document.getElementById('checkout-employee-id').value || '').trim();
    const expectedReturnRaw = document.getElementById('checkout-expected-return').value;
    const notes = (document.getElementById('checkout-notes').value || '').trim();

    if (!inventoryIdRaw && !qrCode) {
        showWarning('Informe ID da ferramenta ou QR Code para realizar checkout');
        return;
    }
    if (!employeeIdentifier || !expectedReturnRaw) {
        showWarning('Funcionário responsável e previsão de devolução são obrigatórios');
        return;
    }

    const payload = {
        inventory_id: inventoryIdRaw ? parseInt(inventoryIdRaw, 10) : null,
        qr_code: qrCode || null,
        employee_identifier: employeeIdentifier,
        expected_checkin_at: new Date(expectedReturnRaw).toISOString(),
        notes: notes || null
    };

    try {
        const response = await fetch(`${API_BASE_URL}/api/tool-loans/checkout`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.detail || 'Erro ao realizar checkout');
        }
        showSuccess('Checkout realizado com sucesso');
        document.getElementById('tool-checkout-form').reset();
        await loadToolLoansModule();
    } catch (error) {
        console.error('Erro no checkout:', error);
        showError(error.message || 'Erro ao realizar checkout');
    }
}

function showCheckinModal(loanId) {
    const loanIdInput = document.getElementById('checkin-loan-id');
    const stateInput = document.getElementById('checkin-conservation-state');
    const notesInput = document.getElementById('checkin-notes');
    const errorBox = document.getElementById('checkin-modal-error');
    const confirmBtn = document.getElementById('checkin-confirm-btn');
    const modalElement = document.getElementById('toolCheckinModal');

    if (!loanIdInput || !stateInput || !notesInput || !modalElement || !confirmBtn) {
        showError('Não foi possível abrir o modal de check-in');
        return;
    }

    loanIdInput.value = String(loanId);
    stateInput.value = 'BOM';
    notesInput.value = '';
    confirmBtn.disabled = false;
    confirmBtn.innerHTML = '<i class="fas fa-check me-1"></i>Confirmar Check-in';
    if (errorBox) {
        errorBox.style.display = 'none';
        errorBox.textContent = '';
    }

    const modal = bootstrap.Modal.getOrCreateInstance(modalElement);
    modal.show();
    setTimeout(() => {
        stateInput.focus();
    }, 120);
}

async function submitToolCheckinModal() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const loanId = parseInt((document.getElementById('checkin-loan-id') || {}).value || '0', 10);
    const conservationState = ((document.getElementById('checkin-conservation-state') || {}).value || '').toUpperCase().trim();
    const notes = ((document.getElementById('checkin-notes') || {}).value || '').trim();
    const confirmBtn = document.getElementById('checkin-confirm-btn');
    const errorBox = document.getElementById('checkin-modal-error');
    const modalElement = document.getElementById('toolCheckinModal');

    const validStates = ['NOVO', 'BOM', 'REGULAR', 'RUIM'];
    if (!loanId || Number.isNaN(loanId)) {
        showError('Empréstimo inválido para check-in');
        return;
    }
    if (!validStates.includes(conservationState)) {
        if (errorBox) {
            errorBox.textContent = 'Selecione um estado de conservação válido';
            errorBox.style.display = 'block';
        } else {
            showWarning('Selecione um estado de conservação válido');
        }
        return;
    }

    if (errorBox) {
        errorBox.style.display = 'none';
        errorBox.textContent = '';
    }
    if (confirmBtn) {
        confirmBtn.disabled = true;
        confirmBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2" role="status"></span>Processando...';
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/tool-loans/${loanId}/checkin`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                conservation_state: conservationState,
                notes: notes || null
            })
        });
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.detail || 'Erro ao realizar check-in');
        }

        const modal = modalElement ? bootstrap.Modal.getOrCreateInstance(modalElement) : null;
        if (modal) {
            modal.hide();
        }
        showSuccess('Check-in realizado com sucesso');
        await loadToolLoansModule();
    } catch (error) {
        console.error('Erro no check-in:', error);
        if (errorBox) {
            errorBox.textContent = error.message || 'Erro ao realizar check-in';
            errorBox.style.display = 'block';
        }
        showError(error.message || 'Erro ao realizar check-in');
    } finally {
        if (confirmBtn) {
            confirmBtn.disabled = false;
            confirmBtn.innerHTML = '<i class="fas fa-check me-1"></i>Confirmar Check-in';
        }
    }
}

async function refreshToolLoansData() {
    await Promise.all([loadToolLoansTable(), loadToolLoansDashboardCards()]);
}

// ===========================
// CONFIGURAÇÕES DO SISTEMA
// ===========================
async function loadGeneralSettings() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/system-settings`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            throw new Error('Erro ao carregar configurações');
        }

        const settings = await response.json();

        const systemNameInput = document.getElementById('system-name');
        const companyNameInput = document.getElementById('company-name');
        const approvalTimeoutInput = document.getElementById('approval-timeout');
        const autoEscalationInput = document.getElementById('auto-escalation');
        const emailNotificationsInput = document.getElementById('email-notifications');

        if (systemNameInput) systemNameInput.value = settings.system_name || '';
        if (companyNameInput) companyNameInput.value = settings.company_name || '';
        if (approvalTimeoutInput) approvalTimeoutInput.value = settings.approval_timeout_days || 7;
        if (autoEscalationInput) autoEscalationInput.checked = settings.auto_escalation !== false;
        if (emailNotificationsInput) emailNotificationsInput.checked = settings.email_notifications !== false;

        console.log('Configurações gerais carregadas:', settings);

    } catch (error) {
        console.error('Erro ao carregar configurações:', error);
        showError('Erro ao carregar configurações gerais');
    }
}

// Função removida - usar a versão unificada mais abaixo (linha ~5042)

// ===========================
// CONFIGURAÇÕES - USUÁRIOS
// ===========================
async function loadUsers() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const tbody = document.getElementById('users-table');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="8" class="text-center"><div class="spinner-border" role="status"></div></td></tr>';

    try {
        const response = await fetch(`${API_BASE_URL}/api/users`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao carregar usuários');

        const users = await response.json();
        renderUsers(users);
    } catch (error) {
        console.error('Erro ao carregar usuários:', error);
        tbody.innerHTML = '<tr><td colspan="8" class="text-center text-danger">Erro ao carregar usuários</td></tr>';
    }
}

function renderUsers(users) {
    const tbody = document.getElementById('users-table');
    if (!tbody) return;

    if (!users || users.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted">Nenhum usuário encontrado</td></tr>';
        return;
    }

    tbody.innerHTML = users.map(user => `
        <tr>
            <td>${user.id}</td>
            <td>${user.username}</td>
            <td>${user.full_name || '-'}</td>
            <td>${user.email || '-'}</td>
            <td>${user.role || '-'}</td>
            <td>${user.department || '-'}</td>
            <td><span class="badge bg-${user.is_active ? 'success' : 'danger'}">${user.is_active ? 'Ativo' : 'Inativo'}</span></td>
            <td>
                <button class="btn btn-sm btn-warning" onclick="editUser(${user.id})"><i class="fas fa-edit"></i></button>
                <button class="btn btn-sm btn-danger" onclick="deleteUser(${user.id})"><i class="fas fa-trash"></i></button>
            </td>
        </tr>
    `).join('');
}

async function showCreateUserModal() {
    const modal = new bootstrap.Modal(document.getElementById('userModal'));
    const modalTitle = document.getElementById('userModalTitle');
    const form = document.getElementById('user-form');

    // Resetar formulário
    form.reset();
    document.getElementById('user-id').value = '';
    modalTitle.textContent = 'Criar Novo Usuário';

    // Mostrar campo de senha para novo usuário
    const passwordField = document.getElementById('password-field-container');
    if (passwordField) {
        passwordField.style.display = 'block';
        document.getElementById('user-password').required = true;
    }

    // Carregar roles, departamentos e categorias
    await loadRolesForUserForm();
    await loadDepartmentsForUserForm();
    await loadCategoriesForUserForm();

    // Adicionar listener para mudança de role
    const roleSelect = document.getElementById('user-role');
    if (roleSelect) {
        roleSelect.removeEventListener('change', updateDepartmentRequirement);
        roleSelect.addEventListener('change', updateDepartmentRequirement);
    }

    // Ocultar campo de categoria gerenciada
    const categoryContainer = document.getElementById('managed-category-container');
    if (categoryContainer) categoryContainer.style.display = 'none';

    modal.show();
}

async function editUser(userId) {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        // Buscar dados do usuário
        const response = await fetch(`${API_BASE_URL}/api/users/${userId}`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao buscar usuário');

        const user = await response.json();

        // Preencher formulário
        document.getElementById('user-id').value = user.id;
        document.getElementById('user-username').value = user.username;
        document.getElementById('user-email').value = user.email || '';
        document.getElementById('user-fullname').value = user.full_name || '';

        // Carregar roles, departamentos e categorias antes de selecionar
        await loadRolesForUserForm();
        await loadDepartmentsForUserForm();
        await loadCategoriesForUserForm();

        // Selecionar role (código da role, ex: perfil2)
        const roleSelect = document.getElementById('user-role');
        if (roleSelect && user.role) {
            roleSelect.value = user.role;
        }

        // Selecionar departamento
        const deptSelect = document.getElementById('user-department');
        if (deptSelect && user.department) {
            deptSelect.value = user.department;
        }

        // Selecionar categoria gerenciada
        const categorySelect = document.getElementById('user-managed-category');
        if (categorySelect && user.managed_category_id) {
            categorySelect.value = user.managed_category_id;
        }

        // Verificar se departamento é obrigatório baseado na role
        updateDepartmentRequirement();

        // Ocultar campo de senha na edição
        const passwordField = document.getElementById('password-field-container');
        if (passwordField) {
            passwordField.style.display = 'none';
            document.getElementById('user-password').required = false;
        }

        // Mudar título do modal
        const modalTitle = document.getElementById('userModalTitle');
        if (modalTitle) modalTitle.textContent = 'Editar Usuário';

        // Mostrar modal
        const modal = new bootstrap.Modal(document.getElementById('userModal'));
        modal.show();

    } catch (error) {
        console.error('Erro ao editar usuário:', error);
        showError('Erro ao carregar dados do usuário');
    }
}

async function loadRolesForUserForm() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const select = document.getElementById('user-role');
    if (!select) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/roles`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao carregar funções');

        const roles = await response.json();
        select.innerHTML = '<option value="">Selecione...</option>' +
            roles.filter(r => r.is_active).map(role =>
                `<option value="${role.code}">${role.name}</option>`
            ).join('');
    } catch (error) {
        console.error('Erro ao carregar funções:', error);
        select.innerHTML = '<option value="">Erro ao carregar</option>';
    }
}

async function loadDepartmentsForUserForm() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const select = document.getElementById('user-department');
    if (!select) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/departments`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao carregar departamentos');

        const departments = await response.json();
        select.innerHTML = '<option value="">Nenhum (opcional)</option>' +
            departments.map(dept =>
                `<option value="${dept.name}">${dept.name}</option>`
            ).join('');
    } catch (error) {
        console.error('Erro ao carregar departamentos:', error);
        select.innerHTML = '<option value="">Erro ao carregar</option>';
    }
}

async function loadCategoriesForUserForm() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const select = document.getElementById('user-managed-category');
    if (!select) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/categories`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao carregar categorias');

        const categories = await response.json();
        select.innerHTML = '<option value="">Nenhuma (gerencia todas)</option>' +
            categories.filter(c => c.is_active !== false).map(cat =>
                `<option value="${cat.id}">${cat.name}</option>`
            ).join('');
    } catch (error) {
        console.error('Erro ao carregar categorias:', error);
        select.innerHTML = '<option value="">Erro ao carregar</option>';
    }
}

function updateDepartmentRequirement() {
    const roleSelect = document.getElementById('user-role');
    const deptSelect = document.getElementById('user-department');
    const deptLabel = document.querySelector('label[for="user-department"]');
    const categoryContainer = document.getElementById('managed-category-container');

    if (!roleSelect || !deptSelect) return;

    const selectedRole = roleSelect.value;

    // Departamento é obrigatório para perfil2, perfil3, perfil4, perfil5 e gestor (legado)
    const requiresDepartment = ['perfil2', 'perfil3', 'perfil4', 'perfil5', 'gestor', 'selecao', 'compras', 'gerencial', 'financeiro'].includes(selectedRole);

    // Mostrar campo de categoria apenas para perfil2 (Gerente)
    const isLevel2 = ['perfil2', 'gestor'].includes(selectedRole);
    if (categoryContainer) {
        categoryContainer.style.display = isLevel2 ? 'block' : 'none';
    }

    if (requiresDepartment) {
        deptSelect.required = true;
        if (deptLabel) {
            deptLabel.innerHTML = 'Departamento <span class="text-danger">*</span>';
        }
        // Remover opção "Nenhum" se existir
        const noneOption = deptSelect.querySelector('option[value=""]');
        if (noneOption) {
            noneOption.remove();
        }
    } else {
        deptSelect.required = false;
        if (deptLabel) {
            deptLabel.textContent = 'Departamento';
        }
        // Adicionar opção "Nenhum" se não existir
        if (!deptSelect.querySelector('option[value=""]')) {
            const noneOption = document.createElement('option');
            noneOption.value = '';
            noneOption.textContent = 'Nenhum (opcional)';
            deptSelect.insertBefore(noneOption, deptSelect.firstChild);
        }
    }
}

async function submitUser() {
    const token = localStorage.getItem('token');
    if (!token) {
        showError('Sessão expirada. Faça login novamente.');
        return;
    }

    const userId = document.getElementById('user-id').value;
    const username = document.getElementById('user-username').value.trim();
    const email = document.getElementById('user-email').value.trim();
    const fullName = document.getElementById('user-fullname').value.trim();
    const password = document.getElementById('user-password').value;
    const role = document.getElementById('user-role').value;
    const department = document.getElementById('user-department').value;
    const managedCategoryId = document.getElementById('user-managed-category')?.value || null;

    console.log('Salvando usuário:', { userId, username, email, fullName, role, department, managedCategoryId });

    // Validações
    if (!username) {
        showWarning('O nome de usuário é obrigatório');
        return;
    }

    if (!role) {
        showWarning('Selecione uma função para o usuário');
        return;
    }

    if (!userId && !password) {
        showWarning('A senha é obrigatória para novos usuários');
        return;
    }

    if (password && password.length < 6) {
        showWarning('A senha deve ter pelo menos 6 caracteres');
        return;
    }

    // Validar departamento obrigatório para níveis específicos
    const requiresDepartment = ['perfil2', 'perfil3', 'perfil4', 'perfil5', 'gestor', 'selecao', 'compras', 'gerencial', 'financeiro'].includes(role);
    if (requiresDepartment && !department) {
        showWarning('O departamento é obrigatório para esta função');
        return;
    }

    const data = {
        username,
        email: email || null,
        full_name: fullName || null,
        role,
        department: department || null,
        is_active: true,
        managed_category_id: managedCategoryId ? parseInt(managedCategoryId) : null
    };

    // Adicionar senha apenas se fornecida
    if (password) {
        data.password = password;
    }

    console.log('Dados a enviar:', data);

    try {
        let response;
        if (userId) {
            // Editar usuário existente
            console.log('Atualizando usuário ID:', userId);
            response = await fetch(`${API_BASE_URL}/api/users/${userId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });
        } else {
            // Criar novo usuário
            console.log('Criando novo usuário');
            response = await fetch(`${API_BASE_URL}/api/users`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });
        }

        console.log('Resposta do servidor:', response.status);

        if (!response.ok) {
            const error = await response.json();
            console.error('Erro na resposta:', error);
            throw new Error(error.detail || 'Erro ao salvar usuário');
        }

        const result = await response.json();
        console.log('Usuário salvo com sucesso:', result);

        showSuccess(userId ? 'Usuário atualizado!' : 'Usuário criado com sucesso!');

        // Fechar modal
        const modal = bootstrap.Modal.getInstance(document.getElementById('userModal'));
        if (modal) {
            modal.hide();
        }

        // Recarregar lista
        await loadUsers();

    } catch (error) {
        console.error('Erro ao salvar usuário:', error);
        showError('Erro ao salvar usuário: ' + error.message);
    }
}

async function deleteUser(userId) {
    if (!confirm('Tem certeza que deseja excluir este usuário?')) {
        return;
    }

    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/users/${userId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao excluir usuário');
        }

        showSuccess('Usuário excluído com sucesso!');
        loadUsers();

    } catch (error) {
        console.error('Erro ao excluir usuário:', error);
        showError('Erro ao excluir usuário: ' + error.message);
    }
}

// ===========================
// CONFIGURAÇÕES - FUNÇÕES/ROLES
// ===========================
function showCreateRoleFunctionModal() {
    const modal = new bootstrap.Modal(document.getElementById('roleFunctionModal'));
    const modalTitle = document.getElementById('roleFunctionModalTitle');
    const form = document.getElementById('role-function-form');

    // Resetar formulário
    form.reset();
    document.getElementById('role-function-id').value = '';
    document.getElementById('role-function-code').disabled = false;
    modalTitle.textContent = 'Criar Nova Função';

    // Marcar permissões padrão
    document.getElementById('perm-can-request').checked = true;
    document.getElementById('perm-can-view-values').checked = true;
    document.getElementById('role-function-active').checked = true;

    modal.show();
}

async function editRoleFunction(roleCode) {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/role-functions/by-code/${roleCode}`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao buscar função');

        const role = await response.json();

        document.getElementById('role-function-id').value = role.id;
        document.getElementById('role-function-code').value = role.code;
        document.getElementById('role-function-code').disabled = true; // Código não pode ser alterado
        document.getElementById('role-function-name').value = role.name;
        document.getElementById('role-function-description').value = role.description || '';
        document.getElementById('role-function-approval-level').value = role.approval_level || '';

        // Marcar permissões
        document.getElementById('perm-can-request').checked = role.can_request || false;
        document.getElementById('perm-can-approve').checked = role.can_approve || false;
        document.getElementById('perm-can-view-all').checked = role.can_view_all_solicitations || false;
        document.getElementById('perm-can-edit-data').checked = role.can_edit_solicitation_data || false;
        document.getElementById('perm-can-view-items').checked = role.can_view_items || false;
        document.getElementById('perm-can-manage-items').checked = role.can_manage_items || false;
        document.getElementById('perm-can-view-values').checked = role.can_view_values !== false; // default true
        document.getElementById('role-function-active').checked = role.is_active;

        const modalTitle = document.getElementById('roleFunctionModalTitle');
        if (modalTitle) modalTitle.textContent = 'Editar Função';

        const modal = new bootstrap.Modal(document.getElementById('roleFunctionModal'));
        modal.show();

    } catch (error) {
        console.error('Erro ao editar função:', error);
        showError('Erro ao carregar dados da função');
    }
}

async function submitRoleFunction() {
    const token = localStorage.getItem('token');
    if (!token) {
        showError('Sessão expirada. Faça login novamente.');
        return;
    }

    const roleId = document.getElementById('role-function-id').value;
    const code = document.getElementById('role-function-code').value.trim();
    const name = document.getElementById('role-function-name').value.trim();
    const description = document.getElementById('role-function-description').value.trim();
    const approvalLevel = document.getElementById('role-function-approval-level').value;

    if (!code || !name) {
        showWarning('Código e Nome são obrigatórios');
        return;
    }

    // Validar código (sem espaços, apenas letras e números)
    if (!/^[a-zA-Z0-9_]+$/.test(code)) {
        showWarning('O código deve conter apenas letras, números e underscores');
        return;
    }

    const data = {
        code: code,
        name: name,
        description: description || null,
        approval_level: approvalLevel ? parseInt(approvalLevel) : null,
        can_request: document.getElementById('perm-can-request').checked,
        can_approve: document.getElementById('perm-can-approve').checked,
        can_view_all_solicitations: document.getElementById('perm-can-view-all').checked,
        can_edit_solicitation_data: document.getElementById('perm-can-edit-data').checked,
        can_view_items: document.getElementById('perm-can-view-items').checked,
        can_manage_items: document.getElementById('perm-can-manage-items').checked,
        can_view_values: document.getElementById('perm-can-view-values').checked,
        is_active: document.getElementById('role-function-active').checked
    };

    console.log('Salvando função:', data);

    try {
        let response;
        if (roleId) {
            // Editar
            console.log('Atualizando função ID:', roleId);
            response = await fetch(`${API_BASE_URL}/api/role-functions/${roleId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });
        } else {
            // Criar
            console.log('Criando nova função');
            response = await fetch(`${API_BASE_URL}/api/role-functions`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });
        }

        console.log('Resposta do servidor:', response.status);

        if (!response.ok) {
            const error = await response.json();
            console.error('Erro na resposta:', error);
            throw new Error(error.detail || 'Erro ao salvar função');
        }

        const result = await response.json();
        console.log('Função salva com sucesso:', result);

        showSuccess(roleId ? 'Nível de acesso atualizado!' : 'Nível de acesso criado!');

        const modal = bootstrap.Modal.getInstance(document.getElementById('roleFunctionModal'));
        if (modal) {
            modal.hide();
        }

        // Resetar o campo de código para permitir criar novos
        document.getElementById('role-function-code').disabled = false;

        // Recarregar a lista de funções para mostrar o novo item
        await loadRoleFunctions();

    } catch (error) {
        console.error('Erro ao salvar função:', error);
        showError('Erro ao salvar função: ' + error.message);
    }
}

async function deleteRoleFunction(roleId) {
    if (!confirm('Tem certeza que deseja excluir esta função?\n\nUsuários com esta função precisarão ser reatribuídos.')) {
        return;
    }

    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/role-functions/${roleId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao excluir função');
        }

        showSuccess('Função excluída com sucesso!');
        loadRoleFunctions();

    } catch (error) {
        console.error('Erro ao excluir função:', error);
        showError('Erro ao excluir função: ' + error.message);
    }
}

async function loadRoleFunctions() {
    const token = localStorage.getItem('token');
    if (!token) {
        console.error('Token não encontrado');
        return;
    }

    const tbody = document.getElementById('roles-table');
    if (!tbody) {
        console.error('Tabela roles-table não encontrada no DOM');
        return;
    }

    tbody.innerHTML = '<tr><td colspan="6" class="text-center"><div class="spinner-border" role="status"></div><p class="mt-2">Carregando...</p></td></tr>';

    try {
        console.log('Carregando níveis de acesso...');
        const response = await fetch(`${API_BASE_URL}/api/roles`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        console.log('Resposta da API /api/roles:', response.status);

        if (!response.ok) {
            const errorData = await response.json();
            console.error('Erro na resposta:', errorData);
            throw new Error(errorData.detail || 'Erro ao carregar níveis de acesso');
        }

        const roles = await response.json();
        console.log('Níveis de acesso carregados:', roles);

        if (!roles || roles.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Nenhum nível de acesso encontrado</td></tr>';
            return;
        }

        renderRoles(roles);
    } catch (error) {
        console.error('Erro ao carregar níveis de acesso:', error);
        tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger">Erro ao carregar níveis de acesso: ${error.message}</td></tr>`;
    }
}

function renderRoles(roles) {
    const tbody = document.getElementById('roles-table');
    if (!tbody) {
        console.error('Elemento roles-table não encontrado');
        return;
    }

    console.log('Renderizando roles:', roles);

    if (!roles || roles.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Nenhuma função encontrada</td></tr>';
        return;
    }

    tbody.innerHTML = roles.map(role => {
        // Contar permissões ativas
        const permissions = [];
        if (role.can_approve) permissions.push('Aprovar');
        if (role.can_request) permissions.push('Solicitar');
        if (role.can_manage_items) permissions.push('Ger. Produtos');
        if (role.can_view_all_solicitations) permissions.push('Ver Todas');

        const permText = permissions.length > 0 ? permissions.join(', ') : 'Nenhuma';

        return `
            <tr>
                <td><code>${role.code || role.name}</code></td>
                <td>${role.display_name || role.name}</td>
                <td>${role.approval_level !== null && role.approval_level !== undefined ? `<span class="badge bg-primary">Nível ${role.approval_level}</span>` : '-'}</td>
                <td><small>${permText}</small></td>
                <td><span class="badge bg-${role.is_active ? 'success' : 'danger'}">${role.is_active ? 'Ativa' : 'Inativa'}</span></td>
                <td>
                    <button class="btn btn-sm btn-warning" onclick="editRoleFunction('${role.code || role.name}')" title="Editar"><i class="fas fa-edit"></i></button>
                    <button class="btn btn-sm btn-danger" onclick="deleteRoleFunction(${role.id})" title="Excluir"><i class="fas fa-trash"></i></button>
                </td>
            </tr>
        `;
    }).join('');
}

function showCreateRoleModal() {
    showCreateRoleFunctionModal();
}

async function editRole(roleName) {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/roles/${roleName}`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao buscar função');

        const role = await response.json();

        document.getElementById('role-id').value = role.name;
        document.getElementById('role-name').value = role.name;
        document.getElementById('role-name').disabled = true; // Nome não pode ser alterado
        document.getElementById('role-display-name').value = role.display_name;
        document.getElementById('role-description').value = role.description || '';
        document.getElementById('role-permissions').value = role.permissions ? JSON.stringify(role.permissions, null, 2) : '{}';
        document.getElementById('role-active').checked = role.is_active;

        const modalTitle = document.getElementById('roleModalTitle');
        if (modalTitle) modalTitle.textContent = 'Editar Função';

        const modal = new bootstrap.Modal(document.getElementById('roleModal'));
        modal.show();

    } catch (error) {
        console.error('Erro ao editar função:', error);
        showError('Erro ao carregar dados da função');
    }
}

async function submitRole() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const roleId = document.getElementById('role-id').value;
    const name = document.getElementById('role-name').value;
    const displayName = document.getElementById('role-display-name').value;
    const description = document.getElementById('role-description').value;
    const permissionsText = document.getElementById('role-permissions').value;
    const isActive = document.getElementById('role-active').checked;

    if (!name || !displayName) {
        showWarning('Preencha todos os campos obrigatórios');
        return;
    }

    let permissions = {};
    if (permissionsText.trim()) {
        try {
            permissions = JSON.parse(permissionsText);
        } catch (e) {
            showError('JSON de permissões inválido');
            return;
        }
    }

    const data = {
        name,
        display_name: displayName,
        description: description || null,
        permissions,
        is_active: isActive
    };

    try {
        let response;
        if (roleId) {
            response = await fetch(`${API_BASE_URL}/api/roles/${roleId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });
        } else {
            response = await fetch(`${API_BASE_URL}/api/roles`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });
        }

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao salvar função');
        }

        showSuccess(roleId ? 'Função atualizada!' : 'Função criada!');

        const modal = bootstrap.Modal.getInstance(document.getElementById('roleModal'));
        modal.hide();

        document.getElementById('role-name').disabled = false;
        loadRoleFunctions();

    } catch (error) {
        console.error('Erro ao salvar função:', error);
        showError('Erro ao salvar função: ' + error.message);
    }
}

async function deleteRole(roleName) {
    if (!confirm('Tem certeza que deseja excluir esta função?')) {
        return;
    }

    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/roles/${roleName}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao excluir função');
        }

        showSuccess('Função excluída com sucesso!');
        loadRoleFunctions();

    } catch (error) {
        console.error('Erro ao excluir função:', error);
        showError('Erro ao excluir função: ' + error.message);
    }
}

// ===========================
// CONFIGURAÇÕES - DEPARTAMENTOS
// ===========================
async function loadDepartments() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const tbody = document.getElementById('departments-table');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="5" class="text-center"><div class="spinner-border" role="status"></div></td></tr>';

    try {
        const response = await fetch(`${API_BASE_URL}/api/departments`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao carregar departamentos');

        const departments = await response.json();
        renderDepartments(departments);
    } catch (error) {
        console.error('Erro ao carregar departamentos:', error);
        tbody.innerHTML = '<tr><td colspan="5" class="text-center text-danger">Erro ao carregar departamentos</td></tr>';
    }
}

function renderDepartments(departments) {
    const tbody = document.getElementById('departments-table');
    if (!tbody) return;

    if (!departments || departments.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Nenhum departamento encontrado</td></tr>';
        return;
    }

    tbody.innerHTML = departments.map(dept => `
        <tr>
            <td>${dept.id}</td>
            <td>${dept.name}</td>
            <td>R$ ${parseFloat(dept.budget_limit || 0).toFixed(2)}</td>
            <td>${formatDate(dept.created_at)}</td>
            <td>
                <button class="btn btn-sm btn-warning" onclick="editDepartment(${dept.id})"><i class="fas fa-edit"></i></button>
                <button class="btn btn-sm btn-danger" onclick="deleteDepartment(${dept.id})"><i class="fas fa-trash"></i></button>
            </td>
        </tr>
    `).join('');
}

function showCreateDepartmentModal() {
    const modal = new bootstrap.Modal(document.getElementById('departmentModal'));
    const modalTitle = document.getElementById('departmentModalTitle');
    const form = document.getElementById('department-form');

    form.reset();
    document.getElementById('department-id').value = '';
    modalTitle.textContent = 'Criar Novo Departamento';

    modal.show();
}

async function editDepartment(deptId) {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/departments/${deptId}`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao buscar departamento');

        const dept = await response.json();

        document.getElementById('department-id').value = dept.id;
        document.getElementById('department-name').value = dept.name;
        document.getElementById('department-budget').value = dept.budget_limit || 0;

        const modalTitle = document.getElementById('departmentModalTitle');
        if (modalTitle) modalTitle.textContent = 'Editar Departamento';

        const modal = new bootstrap.Modal(document.getElementById('departmentModal'));
        modal.show();

    } catch (error) {
        console.error('Erro ao editar departamento:', error);
        showError('Erro ao carregar dados do departamento');
    }
}

async function submitDepartment() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const deptId = document.getElementById('department-id').value;
    const name = document.getElementById('department-name').value;
    const budgetLimit = document.getElementById('department-budget').value;

    if (!name || !budgetLimit) {
        showWarning('Preencha todos os campos obrigatórios');
        return;
    }

    const data = {
        name,
        budget_limit: parseFloat(budgetLimit)
    };

    try {
        let response;
        if (deptId) {
            response = await fetch(`${API_BASE_URL}/api/departments/${deptId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });
        } else {
            response = await fetch(`${API_BASE_URL}/api/departments`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });
        }

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao salvar departamento');
        }

        showSuccess(deptId ? 'Departamento atualizado!' : 'Departamento criado!');

        const modal = bootstrap.Modal.getInstance(document.getElementById('departmentModal'));
        modal.hide();

        loadDepartments();

    } catch (error) {
        console.error('Erro ao salvar departamento:', error);
        showError('Erro ao salvar departamento: ' + error.message);
    }
}

async function deleteDepartment(deptId) {
    if (!confirm('Tem certeza que deseja excluir este departamento?')) {
        return;
    }

    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/departments/${deptId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao excluir departamento');
        }

        showSuccess('Departamento excluído com sucesso!');
        loadDepartments();

    } catch (error) {
        console.error('Erro ao excluir departamento:', error);
        showError('Erro ao excluir departamento: ' + error.message);
    }
}

// ===========================
// CONFIGURAÇÕES - FORNECEDORES
// ===========================
async function loadSuppliersForSettings() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const tbody = document.getElementById('suppliers-settings-table');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="7" class="text-center"><div class="spinner-border" role="status"></div></td></tr>';

    try {
        const response = await fetch(`${API_BASE_URL}/api/suppliers`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao carregar fornecedores');

        const suppliers = await response.json();
        renderSuppliersForSettings(suppliers);
    } catch (error) {
        console.error('Erro ao carregar fornecedores:', error);
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-danger">Erro ao carregar fornecedores</td></tr>';
    }
}

function renderSuppliersForSettings(suppliers) {
    const tbody = document.getElementById('suppliers-settings-table');
    if (!tbody) return;

    if (!suppliers || suppliers.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Nenhum fornecedor encontrado</td></tr>';
        return;
    }

    tbody.innerHTML = suppliers.map(supplier => `
        <tr>
            <td>${supplier.id}</td>
            <td>${supplier.name}</td>
            <td>${supplier.cnpj || '-'}</td>
            <td>${supplier.email || '-'}</td>
            <td>${supplier.phone || '-'}</td>
            <td><span class="badge bg-${supplier.is_active ? 'success' : 'danger'}">${supplier.is_active ? 'Ativo' : 'Inativo'}</span></td>
            <td>
                <button class="btn btn-sm btn-warning" onclick="editSupplier(${supplier.id})"><i class="fas fa-edit"></i></button>
                <button class="btn btn-sm btn-danger" onclick="deleteSupplier(${supplier.id})"><i class="fas fa-trash"></i></button>
            </td>
        </tr>
    `).join('');
}

function showCreateSupplierModal() {
    const modal = new bootstrap.Modal(document.getElementById('supplierModal'));
    const modalTitle = document.getElementById('supplierModalTitle');
    const form = document.getElementById('supplier-form');

    form.reset();
    document.getElementById('supplier-id').value = '';
    modalTitle.textContent = 'Criar Novo Fornecedor';
    document.getElementById('supplier-active').checked = true;

    modal.show();
}

async function editSupplier(supplierId) {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/suppliers/${supplierId}`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao buscar fornecedor');

        const supplier = await response.json();

        document.getElementById('supplier-id').value = supplier.id;
        document.getElementById('supplier-name').value = supplier.name;
        document.getElementById('supplier-cnpj').value = supplier.cnpj || '';
        document.getElementById('supplier-email').value = supplier.email || '';
        document.getElementById('supplier-phone').value = supplier.phone || '';
        document.getElementById('supplier-address').value = supplier.address || '';
        document.getElementById('supplier-active').checked = supplier.is_active;

        const modalTitle = document.getElementById('supplierModalTitle');
        if (modalTitle) modalTitle.textContent = 'Editar Fornecedor';

        const modal = new bootstrap.Modal(document.getElementById('supplierModal'));
        modal.show();

    } catch (error) {
        console.error('Erro ao editar fornecedor:', error);
        showError('Erro ao carregar dados do fornecedor');
    }
}

async function submitSupplier() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const supplierId = document.getElementById('supplier-id').value;
    const name = document.getElementById('supplier-name').value;
    const cnpj = document.getElementById('supplier-cnpj').value;
    const email = document.getElementById('supplier-email').value;
    const phone = document.getElementById('supplier-phone').value;
    const address = document.getElementById('supplier-address').value;
    const isActive = document.getElementById('supplier-active').checked;

    if (!name) {
        showWarning('Nome do fornecedor é obrigatório');
        return;
    }

    const data = {
        name,
        cnpj: cnpj || null,
        email: email || null,
        phone: phone || null,
        address: address || null,
        is_active: isActive
    };

    try {
        let response;
        if (supplierId) {
            response = await fetch(`${API_BASE_URL}/api/suppliers/${supplierId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });
        } else {
            response = await fetch(`${API_BASE_URL}/api/suppliers`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });
        }

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao salvar fornecedor');
        }

        showSuccess(supplierId ? 'Fornecedor atualizado!' : 'Fornecedor criado!');

        const modal = bootstrap.Modal.getInstance(document.getElementById('supplierModal'));
        modal.hide();

        loadSuppliersForSettings();

    } catch (error) {
        console.error('Erro ao salvar fornecedor:', error);
        showError('Erro ao salvar fornecedor: ' + error.message);
    }
}

async function deleteSupplier(supplierId) {
    if (!confirm('Tem certeza que deseja excluir este fornecedor?')) {
        return;
    }

    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/suppliers/${supplierId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao excluir fornecedor');
        }

        showSuccess('Fornecedor excluído com sucesso!');
        loadSuppliersForSettings();

    } catch (error) {
        console.error('Erro ao excluir fornecedor:', error);
        showError('Erro ao excluir fornecedor: ' + error.message);
    }
}

// ===========================
// CONFIGURAÇÕES - CATEGORIAS
// ===========================
async function loadCategories() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const tbody = document.getElementById('categories-settings-table');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="5" class="text-center"><div class="spinner-border" role="status"></div></td></tr>';

    try {
        const response = await fetch(`${API_BASE_URL}/api/categories/all`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao carregar categorias');

        const categories = await response.json();
        renderCategories(categories);
    } catch (error) {
        console.error('Erro ao carregar categorias:', error);
        tbody.innerHTML = '<tr><td colspan="5" class="text-center text-danger">Erro ao carregar categorias</td></tr>';
    }
}

function renderCategories(categories) {
    const tbody = document.getElementById('categories-settings-table');
    if (!tbody) return;

    if (!categories || categories.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Nenhuma categoria encontrada</td></tr>';
        return;
    }

    tbody.innerHTML = categories.map(cat => {
        const deptBadge = cat.department_name 
            ? `<span class="badge bg-primary">${escapeHtml(cat.department_name)}</span>`
            : `<span class="badge bg-danger"><i class="fas fa-exclamation-triangle me-1"></i>Não configurado</span>`;
        
        return `
            <tr class="${!cat.department_name ? 'table-warning' : ''}">
                <td>${cat.id}</td>
                <td>${escapeHtml(cat.name)}</td>
                <td>${deptBadge}</td>
                <td><span class="badge bg-${cat.is_active ? 'success' : 'danger'}">${cat.is_active ? 'Ativa' : 'Inativa'}</span></td>
                <td>
                    <button class="btn btn-sm btn-warning" onclick="editCategory(${cat.id})" title="Editar"><i class="fas fa-edit"></i></button>
                    <button class="btn btn-sm btn-info text-white" onclick="showCategoryRoutingModal(null, ${cat.id})" title="Configurar Departamento"><i class="fas fa-route"></i></button>
                    <button class="btn btn-sm btn-danger" onclick="deleteCategory(${cat.id})" title="Excluir"><i class="fas fa-trash"></i></button>
                </td>
            </tr>
        `;
    }).join('');
}

function showCreateCategoryModal() {
    const modal = new bootstrap.Modal(document.getElementById('categoryModal'));
    const modalTitle = document.getElementById('categoryModalTitle');
    const form = document.getElementById('category-form');

    form.reset();
    document.getElementById('category-id').value = '';
    modalTitle.textContent = 'Nova Categoria';
    document.getElementById('category-active').checked = true;

    modal.show();
}

async function editCategory(categoryId) {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/categories/all`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao buscar categoria');

        const categories = await response.json();
        const category = categories.find(c => c.id === categoryId);
        
        if (!category) throw new Error('Categoria não encontrada');

        document.getElementById('category-id').value = category.id;
        document.getElementById('category-name').value = category.name;
        document.getElementById('category-description').value = category.description || '';
        document.getElementById('category-active').checked = category.is_active;

        const modalTitle = document.getElementById('categoryModalTitle');
        if (modalTitle) modalTitle.textContent = 'Editar Categoria';

        const modal = new bootstrap.Modal(document.getElementById('categoryModal'));
        modal.show();

    } catch (error) {
        console.error('Erro ao carregar categoria:', error);
        showError('Erro ao carregar categoria: ' + error.message);
    }
}

async function submitCategory() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const categoryId = document.getElementById('category-id').value;
    const name = document.getElementById('category-name').value;
    const description = document.getElementById('category-description').value;
    const isActive = document.getElementById('category-active').checked;

    if (!name) {
        showWarning('Por favor, informe o nome da categoria');
        return;
    }

    const data = {
        name: name,
        description: description,
        is_active: isActive
    };

    try {
        let response;
        if (categoryId) {
            response = await fetch(`${API_BASE_URL}/api/categories/${categoryId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });
        } else {
            response = await fetch(`${API_BASE_URL}/api/categories`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });
        }

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao salvar categoria');
        }

        showSuccess(categoryId ? 'Categoria atualizada!' : 'Categoria criada!');

        const modal = bootstrap.Modal.getInstance(document.getElementById('categoryModal'));
        modal.hide();

        loadCategories();

    } catch (error) {
        console.error('Erro ao salvar categoria:', error);
        showError('Erro ao salvar categoria: ' + error.message);
    }
}

async function deleteCategory(categoryId) {
    if (!confirm('Tem certeza que deseja desativar esta categoria?')) {
        return;
    }

    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/categories/${categoryId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao desativar categoria');
        }

        showSuccess('Categoria desativada com sucesso!');
        loadCategories();

    } catch (error) {
        console.error('Erro ao desativar categoria:', error);
        showError('Erro ao desativar categoria: ' + error.message);
    }
}

// ===========================
// CONFIGURAÇÕES - DESTINOS
// ===========================
async function loadDestinations() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const tbody = document.getElementById('destinations-settings-table');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="7" class="text-center"><div class="spinner-border" role="status"></div></td></tr>';

    try {
        const response = await fetch(`${API_BASE_URL}/api/destinations/all`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao carregar destinos');

        const destinations = await response.json();
        renderDestinations(destinations);
    } catch (error) {
        console.error('Erro ao carregar destinos:', error);
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-danger">Erro ao carregar destinos</td></tr>';
    }
}

function renderDestinations(destinations) {
    const tbody = document.getElementById('destinations-settings-table');
    if (!tbody) return;

    if (!destinations || destinations.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Nenhum destino encontrado</td></tr>';
        return;
    }

    tbody.innerHTML = destinations.map(dest => {
        const cityInfo = dest.city_name ? `${dest.city_name} / ${dest.city_uf}` : '-';
        const companyInfo = dest.company_name || '-';
        return `
        <tr>
            <td>${dest.id}</td>
            <td>${escapeHtml(dest.name)}</td>
            <td>${escapeHtml(cityInfo)}</td>
            <td>${escapeHtml(companyInfo)}</td>
            <td>${escapeHtml(dest.description || '-')}</td>
            <td><span class="badge bg-${dest.is_active ? 'success' : 'danger'}">${dest.is_active ? 'Ativo' : 'Inativo'}</span></td>
            <td>
                <button class="btn btn-sm btn-warning" onclick="editDestination(${dest.id})" title="Editar"><i class="fas fa-edit"></i></button>
                <button class="btn btn-sm btn-danger" onclick="deleteDestination(${dest.id})" title="Excluir"><i class="fas fa-trash"></i></button>
            </td>
        </tr>`;
    }).join('');
}

async function showCreateDestinationModal() {
    let modal = document.getElementById('destinationModal');
    if (!modal) {
        const modalHtml = `
        <div class="modal fade" id="destinationModal" tabindex="-1">
            <div class="modal-dialog">
                <div class="modal-content">
                    <div class="modal-header bg-success text-white">
                        <h5 class="modal-title" id="destinationModalTitle"><i class="fas fa-map-marker-alt me-2"></i>Novo Destino</h5>
                        <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body">
                        <form id="destination-form">
                            <input type="hidden" id="destination-id">
                            <div class="mb-3">
                                <label for="destination-name" class="form-label">Nome *</label>
                                <input type="text" class="form-control" id="destination-name" required>
                            </div>
                            <div class="mb-3">
                                <label for="destination-city" class="form-label">Cidade</label>
                                <select class="form-select" id="destination-city">
                                    <option value="">Selecione uma cidade...</option>
                                </select>
                            </div>
                            <div class="mb-3">
                                <label for="destination-company" class="form-label">Empresa</label>
                                <select class="form-select" id="destination-company">
                                    <option value="">Selecione uma empresa...</option>
                                </select>
                            </div>
                            <div class="mb-3">
                                <label for="destination-description" class="form-label">Descrição</label>
                                <textarea class="form-control" id="destination-description" rows="2"></textarea>
                            </div>
                            <div class="form-check mb-3">
                                <input class="form-check-input" type="checkbox" id="destination-active" checked>
                                <label class="form-check-label" for="destination-active">Ativo</label>
                            </div>
                        </form>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                        <button type="button" class="btn btn-success" onclick="submitDestination()"><i class="fas fa-save me-1"></i>Salvar</button>
                    </div>
                </div>
            </div>
        </div>`;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        modal = document.getElementById('destinationModal');
    }

    document.getElementById('destination-id').value = '';
    document.getElementById('destination-name').value = '';
    document.getElementById('destination-description').value = '';
    document.getElementById('destination-active').checked = true;
    document.getElementById('destinationModalTitle').textContent = 'Novo Destino';

    await Promise.all([
        loadCitiesForSelect('destination-city'),
        loadCompaniesForSelect('destination-company')
    ]);

    const bsModal = new bootstrap.Modal(modal);
    bsModal.show();
}

async function editDestination(destinationId) {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/destinations/all`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao buscar destino');

        const destinations = await response.json();
        const destination = destinations.find(d => d.id === destinationId);
        
        if (!destination) throw new Error('Destino não encontrado');

        await showCreateDestinationModal();
        document.getElementById('destination-id').value = destination.id;
        document.getElementById('destination-name').value = destination.name;
        document.getElementById('destination-description').value = destination.description || '';
        document.getElementById('destination-active').checked = destination.is_active;
        document.getElementById('destination-city').value = destination.city_id || '';
        document.getElementById('destination-company').value = destination.company_id || '';
        document.getElementById('destinationModalTitle').textContent = 'Editar Destino';

    } catch (error) {
        console.error('Erro ao carregar destino:', error);
        showError('Erro ao carregar destino: ' + error.message);
    }
}

async function submitDestination() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const destinationId = document.getElementById('destination-id').value;
    const name = document.getElementById('destination-name').value;
    const description = document.getElementById('destination-description').value;
    const isActive = document.getElementById('destination-active').checked;
    const cityId = document.getElementById('destination-city').value;
    const companyId = document.getElementById('destination-company').value;

    if (!name) {
        showWarning('Por favor, informe o nome do destino');
        return;
    }

    const data = {
        name: name,
        description: description,
        city_id: cityId ? parseInt(cityId) : null,
        company_id: companyId ? parseInt(companyId) : null,
        is_active: isActive
    };

    try {
        let response;
        if (destinationId) {
            response = await fetch(`${API_BASE_URL}/api/destinations/${destinationId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });
        } else {
            response = await fetch(`${API_BASE_URL}/api/destinations`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });
        }

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao salvar destino');
        }

        showSuccess(destinationId ? 'Destino atualizado!' : 'Destino criado!');

        const modal = bootstrap.Modal.getInstance(document.getElementById('destinationModal'));
        modal.hide();

        loadDestinations();

    } catch (error) {
        console.error('Erro ao salvar destino:', error);
        showError('Erro ao salvar destino: ' + error.message);
    }
}

async function deleteDestination(destinationId) {
    if (!confirm('Tem certeza que deseja desativar este destino?')) {
        return;
    }

    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/destinations/${destinationId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao desativar destino');
        }

        showSuccess('Destino desativado com sucesso!');
        loadDestinations();

    } catch (error) {
        console.error('Erro ao desativar destino:', error);
        showError('Erro ao desativar destino: ' + error.message);
    }
}

window.loadDestinations = loadDestinations;
window.showCreateDestinationModal = showCreateDestinationModal;
window.editDestination = editDestination;
window.submitDestination = submitDestination;
window.deleteDestination = deleteDestination;

// ===========================
// CONFIGURAÇÕES - CIDADES
// ===========================

async function loadCitiesForSelect(selectId, selectedValue) {
    const token = localStorage.getItem('token');
    if (!token) return;

    const select = document.getElementById(selectId);
    if (!select) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/cities`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('Erro ao carregar cidades');
        const cities = await response.json();

        select.innerHTML = '<option value="">Selecione uma cidade...</option>';
        cities.forEach(city => {
            const option = document.createElement('option');
            option.value = city.id;
            option.textContent = `${city.name} / ${city.uf}`;
            if (selectedValue && city.id == selectedValue) option.selected = true;
            select.appendChild(option);
        });
    } catch (error) {
        console.error('Erro ao carregar cidades para select:', error);
    }
}

async function loadCompaniesForSelect(selectId, selectedValue) {
    const token = localStorage.getItem('token');
    if (!token) return;

    const select = document.getElementById(selectId);
    if (!select) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/companies`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('Erro ao carregar empresas');
        const companies = await response.json();

        select.innerHTML = '<option value="">Selecione uma empresa...</option>';
        companies.forEach(comp => {
            const option = document.createElement('option');
            option.value = comp.id;
            option.textContent = comp.name;
            if (selectedValue && comp.id == selectedValue) option.selected = true;
            select.appendChild(option);
        });
    } catch (error) {
        console.error('Erro ao carregar empresas para select:', error);
    }
}

async function loadCities() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const tbody = document.getElementById('cities-settings-table');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="5" class="text-center"><div class="spinner-border" role="status"></div></td></tr>';

    try {
        const response = await fetch(`${API_BASE_URL}/api/cities/all`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('Erro ao carregar cidades');
        const cities = await response.json();

        if (!cities || cities.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Nenhuma cidade encontrada</td></tr>';
            return;
        }

        tbody.innerHTML = cities.map(city => `
            <tr>
                <td>${city.id}</td>
                <td>${escapeHtml(city.name)}</td>
                <td>${escapeHtml(city.uf)}</td>
                <td><span class="badge bg-${city.is_active ? 'success' : 'danger'}">${city.is_active ? 'Ativo' : 'Inativo'}</span></td>
                <td>
                    <button class="btn btn-sm btn-warning" onclick="editCity(${city.id})" title="Editar"><i class="fas fa-edit"></i></button>
                    <button class="btn btn-sm btn-danger" onclick="deleteCity(${city.id})" title="Excluir"><i class="fas fa-trash"></i></button>
                </td>
            </tr>
        `).join('');
    } catch (error) {
        console.error('Erro ao carregar cidades:', error);
        tbody.innerHTML = '<tr><td colspan="5" class="text-center text-danger">Erro ao carregar cidades</td></tr>';
    }
}

function showCreateCityModal() {
    let modal = document.getElementById('cityModal');
    if (!modal) {
        const modalHtml = `
        <div class="modal fade" id="cityModal" tabindex="-1">
            <div class="modal-dialog">
                <div class="modal-content">
                    <div class="modal-header bg-dark text-white">
                        <h5 class="modal-title" id="cityModalTitle"><i class="fas fa-city me-2"></i>Nova Cidade</h5>
                        <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body">
                        <form id="city-form">
                            <input type="hidden" id="city-id">
                            <div class="mb-3">
                                <label for="city-name" class="form-label">Nome da Cidade *</label>
                                <input type="text" class="form-control" id="city-name" required>
                            </div>
                            <div class="mb-3">
                                <label for="city-uf" class="form-label">UF (Estado) *</label>
                                <select class="form-select" id="city-uf" required>
                                    <option value="">Selecione...</option>
                                    <option value="AC">AC</option><option value="AL">AL</option><option value="AM">AM</option>
                                    <option value="AP">AP</option><option value="BA">BA</option><option value="CE">CE</option>
                                    <option value="DF">DF</option><option value="ES">ES</option><option value="GO">GO</option>
                                    <option value="MA">MA</option><option value="MG">MG</option><option value="MS">MS</option>
                                    <option value="MT">MT</option><option value="PA">PA</option><option value="PB">PB</option>
                                    <option value="PE">PE</option><option value="PI">PI</option><option value="PR">PR</option>
                                    <option value="RJ">RJ</option><option value="RN">RN</option><option value="RO">RO</option>
                                    <option value="RR">RR</option><option value="RS">RS</option><option value="SC">SC</option>
                                    <option value="SE">SE</option><option value="SP">SP</option><option value="TO">TO</option>
                                </select>
                            </div>
                            <div class="form-check mb-3">
                                <input class="form-check-input" type="checkbox" id="city-active" checked>
                                <label class="form-check-label" for="city-active">Ativo</label>
                            </div>
                        </form>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                        <button type="button" class="btn btn-dark" onclick="submitCity()"><i class="fas fa-save me-1"></i>Salvar</button>
                    </div>
                </div>
            </div>
        </div>`;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        modal = document.getElementById('cityModal');
    }

    document.getElementById('city-id').value = '';
    document.getElementById('city-name').value = '';
    document.getElementById('city-uf').value = '';
    document.getElementById('city-active').checked = true;
    document.getElementById('cityModalTitle').textContent = 'Nova Cidade';

    const bsModal = new bootstrap.Modal(modal);
    bsModal.show();
}

async function editCity(cityId) {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/cities/all`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('Erro ao buscar cidade');
        const cities = await response.json();
        const city = cities.find(c => c.id === cityId);
        if (!city) throw new Error('Cidade não encontrada');

        showCreateCityModal();
        document.getElementById('city-id').value = city.id;
        document.getElementById('city-name').value = city.name;
        document.getElementById('city-uf').value = city.uf;
        document.getElementById('city-active').checked = city.is_active;
        document.getElementById('cityModalTitle').textContent = 'Editar Cidade';
    } catch (error) {
        console.error('Erro ao carregar cidade:', error);
        showError('Erro ao carregar cidade: ' + error.message);
    }
}

async function submitCity() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const cityId = document.getElementById('city-id').value;
    const name = document.getElementById('city-name').value;
    const uf = document.getElementById('city-uf').value;
    const isActive = document.getElementById('city-active').checked;

    if (!name || !uf) {
        showWarning('Por favor, informe o nome da cidade e o UF');
        return;
    }

    const data = { name, uf, is_active: isActive };

    try {
        let response;
        if (cityId) {
            response = await fetch(`${API_BASE_URL}/api/cities/${cityId}`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
        } else {
            response = await fetch(`${API_BASE_URL}/api/cities`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
        }

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao salvar cidade');
        }

        showSuccess(cityId ? 'Cidade atualizada!' : 'Cidade criada!');
        const modal = bootstrap.Modal.getInstance(document.getElementById('cityModal'));
        modal.hide();
        loadCities();
    } catch (error) {
        console.error('Erro ao salvar cidade:', error);
        showError('Erro ao salvar cidade: ' + error.message);
    }
}

async function deleteCity(cityId) {
    if (!confirm('Tem certeza que deseja desativar esta cidade?')) return;

    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/cities/${cityId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao desativar cidade');
        }

        showSuccess('Cidade desativada com sucesso!');
        loadCities();
    } catch (error) {
        console.error('Erro ao desativar cidade:', error);
        showError('Erro ao desativar cidade: ' + error.message);
    }
}

window.loadCities = loadCities;
window.showCreateCityModal = showCreateCityModal;
window.editCity = editCity;
window.submitCity = submitCity;
window.deleteCity = deleteCity;

// ===========================
// CONFIGURAÇÕES - EMPRESAS
// ===========================

async function loadCompanies() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const tbody = document.getElementById('companies-settings-table');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="6" class="text-center"><div class="spinner-border" role="status"></div></td></tr>';

    try {
        const response = await fetch(`${API_BASE_URL}/api/companies/all`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('Erro ao carregar empresas');
        const companies = await response.json();

        if (!companies || companies.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Nenhuma empresa encontrada</td></tr>';
            return;
        }

        tbody.innerHTML = companies.map(comp => {
            const cityInfo = comp.city_name ? `${comp.city_name} / ${comp.city_uf}` : '-';
            return `
            <tr>
                <td>${comp.id}</td>
                <td>${escapeHtml(comp.name)}</td>
                <td>${escapeHtml(comp.cnpj || '-')}</td>
                <td>${escapeHtml(cityInfo)}</td>
                <td><span class="badge bg-${comp.is_active ? 'success' : 'danger'}">${comp.is_active ? 'Ativo' : 'Inativo'}</span></td>
                <td>
                    <button class="btn btn-sm btn-warning" onclick="editCompany(${comp.id})" title="Editar"><i class="fas fa-edit"></i></button>
                    <button class="btn btn-sm btn-danger" onclick="deleteCompany(${comp.id})" title="Excluir"><i class="fas fa-trash"></i></button>
                </td>
            </tr>`;
        }).join('');
    } catch (error) {
        console.error('Erro ao carregar empresas:', error);
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-danger">Erro ao carregar empresas</td></tr>';
    }
}

async function showCreateCompanyModal() {
    let modal = document.getElementById('companyModal');
    if (!modal) {
        const modalHtml = `
        <div class="modal fade" id="companyModal" tabindex="-1">
            <div class="modal-dialog">
                <div class="modal-content">
                    <div class="modal-header text-white" style="background-color: #6f42c1;">
                        <h5 class="modal-title" id="companyModalTitle"><i class="fas fa-industry me-2"></i>Nova Empresa</h5>
                        <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body">
                        <form id="company-form">
                            <input type="hidden" id="company-id">
                            <div class="mb-3">
                                <label for="company-name" class="form-label">Nome da Empresa *</label>
                                <input type="text" class="form-control" id="company-name" required>
                            </div>
                            <div class="mb-3">
                                <label for="company-cnpj" class="form-label">CNPJ</label>
                                <input type="text" class="form-control" id="company-cnpj" placeholder="00.000.000/0000-00">
                            </div>
                            <div class="mb-3">
                                <label for="company-city" class="form-label">Cidade</label>
                                <select class="form-select" id="company-city">
                                    <option value="">Selecione uma cidade...</option>
                                </select>
                            </div>
                            <div class="form-check mb-3">
                                <input class="form-check-input" type="checkbox" id="company-active" checked>
                                <label class="form-check-label" for="company-active">Ativo</label>
                            </div>
                        </form>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                        <button type="button" class="btn text-white" style="background-color: #6f42c1;" onclick="submitCompany()"><i class="fas fa-save me-1"></i>Salvar</button>
                    </div>
                </div>
            </div>
        </div>`;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        modal = document.getElementById('companyModal');
    }

    document.getElementById('company-id').value = '';
    document.getElementById('company-name').value = '';
    document.getElementById('company-cnpj').value = '';
    document.getElementById('company-active').checked = true;
    document.getElementById('companyModalTitle').textContent = 'Nova Empresa';

    await loadCitiesForSelect('company-city');

    const bsModal = new bootstrap.Modal(modal);
    bsModal.show();
}

async function editCompany(companyId) {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/companies/all`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('Erro ao buscar empresa');
        const companies = await response.json();
        const company = companies.find(c => c.id === companyId);
        if (!company) throw new Error('Empresa não encontrada');

        await showCreateCompanyModal();
        document.getElementById('company-id').value = company.id;
        document.getElementById('company-name').value = company.name;
        document.getElementById('company-cnpj').value = company.cnpj || '';
        document.getElementById('company-city').value = company.city_id || '';
        document.getElementById('company-active').checked = company.is_active;
        document.getElementById('companyModalTitle').textContent = 'Editar Empresa';
    } catch (error) {
        console.error('Erro ao carregar empresa:', error);
        showError('Erro ao carregar empresa: ' + error.message);
    }
}

async function submitCompany() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const companyId = document.getElementById('company-id').value;
    const name = document.getElementById('company-name').value;
    const cnpj = document.getElementById('company-cnpj').value;
    const cityId = document.getElementById('company-city').value;
    const isActive = document.getElementById('company-active').checked;

    if (!name) {
        showWarning('Por favor, informe o nome da empresa');
        return;
    }

    const data = {
        name,
        cnpj: cnpj || null,
        city_id: cityId ? parseInt(cityId) : null,
        is_active: isActive
    };

    try {
        let response;
        if (companyId) {
            response = await fetch(`${API_BASE_URL}/api/companies/${companyId}`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
        } else {
            response = await fetch(`${API_BASE_URL}/api/companies`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
        }

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao salvar empresa');
        }

        showSuccess(companyId ? 'Empresa atualizada!' : 'Empresa criada!');
        const modal = bootstrap.Modal.getInstance(document.getElementById('companyModal'));
        modal.hide();
        loadCompanies();
    } catch (error) {
        console.error('Erro ao salvar empresa:', error);
        showError('Erro ao salvar empresa: ' + error.message);
    }
}

async function deleteCompany(companyId) {
    if (!confirm('Tem certeza que deseja desativar esta empresa?')) return;

    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/companies/${companyId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao desativar empresa');
        }

        showSuccess('Empresa desativada com sucesso!');
        loadCompanies();
    } catch (error) {
        console.error('Erro ao desativar empresa:', error);
        showError('Erro ao desativar empresa: ' + error.message);
    }
}

window.loadCompanies = loadCompanies;
window.showCreateCompanyModal = showCreateCompanyModal;
window.editCompany = editCompany;
window.submitCompany = submitCompany;
window.deleteCompany = deleteCompany;

// ===========================
// CONFIGURAÇÕES - LIMITES DE APROVAÇÃO
// ===========================
async function loadApprovalLimits() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/system-settings`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao carregar limites');

        const settings = await response.json();

        // Preencher os campos com os valores atuais
        const level1Input = document.getElementById('level1-limit');
        const level2Input = document.getElementById('level2-limit');
        const level3Input = document.getElementById('level3-limit');
        const minQuotationsInput = document.getElementById('min-quotations');

        if (level1Input) level1Input.value = settings.level1_limit || 5000;
        if (level2Input) level2Input.value = settings.level2_limit || 20000;
        if (level3Input) level3Input.value = settings.level3_limit || 50000;
        if (minQuotationsInput) minQuotationsInput.value = settings.min_quotations || 3;

        // Preencher campos de configurações gerais
        const systemNameInput = document.getElementById('system-name');
        const companyNameInput = document.getElementById('company-name');
        const approvalTimeoutInput = document.getElementById('approval-timeout');
        const autoEscalationInput = document.getElementById('auto-escalation');
        const emailNotificationsInput = document.getElementById('email-notifications');

        if (systemNameInput) systemNameInput.value = settings.system_name || 'Sistema de Solicitações';
        if (companyNameInput) companyNameInput.value = settings.company_name || '';
        if (approvalTimeoutInput) approvalTimeoutInput.value = settings.approval_timeout_days || 7;
        if (autoEscalationInput) autoEscalationInput.checked = settings.auto_escalation !== false;
        if (emailNotificationsInput) emailNotificationsInput.checked = settings.email_notifications !== false;

        // Preencher campos de interface
        const primaryColorInput = document.getElementById('primary-color');
        const secondaryColorInput = document.getElementById('secondary-color');
        const hideWatermarkInput = document.getElementById('hide-watermark');

        const primaryColor = settings.primary_color || '#6366f1';
        const secondaryColor = settings.secondary_color || '#8b5cf6';
        const hideWatermark = false; // Marca d'água sempre visível

        if (primaryColorInput) primaryColorInput.value = primaryColor;
        if (secondaryColorInput) secondaryColorInput.value = secondaryColor;

        // Salvar no localStorage para persistir
        localStorage.setItem('primaryColor', primaryColor);
        localStorage.setItem('secondaryColor', secondaryColor);

        // Aplicar as configurações
        applyInterfaceSettings(primaryColor, secondaryColor, hideWatermark);
    } catch (error) {
        console.error('Erro ao carregar limites:', error);
    }
}

async function saveGeneralSettings(event) {
    if (event) {
        event.preventDefault();
    }

    const token = localStorage.getItem('token');
    if (!token) {
        showError('Você precisa estar logado para salvar configurações');
        return;
    }

    // Verificar se os elementos existem - usar IDs corretos do HTML
    const systemNameEl = document.getElementById('general-system-name');
    const companyNameEl = document.getElementById('general-company-name');
    const approvalTimeoutEl = document.getElementById('approval-timeout');
    const autoEscalationEl = document.getElementById('auto-escalation');
    const emailNotificationsEl = document.getElementById('email-notifications');
    const allowLevel3FinancialEl = document.getElementById('allow-level3-financial-access');

    if (!systemNameEl || !companyNameEl || !approvalTimeoutEl || !autoEscalationEl || !emailNotificationsEl || !allowLevel3FinancialEl) {
        console.error('Elementos do formulário de configurações gerais não encontrados');
        showError('Formulário incompleto. Por favor, recarregue a página.');
        return;
    }

    const systemName = systemNameEl.value.trim();
    const companyName = companyNameEl.value.trim();
    const approvalTimeoutDays = parseInt(approvalTimeoutEl.value) || 7;
    const autoEscalation = autoEscalationEl.checked;
    const emailNotifications = emailNotificationsEl.checked;
    const allowLevel3Financial = allowLevel3FinancialEl.checked;

    console.log('Salvando configurações gerais:', {
        system_name: systemName,
        company_name: companyName,
        approval_timeout_days: approvalTimeoutDays,
        auto_escalation: autoEscalation,
        email_notifications: emailNotifications,
        allow_level3_financial_access: allowLevel3Financial
    });

    try {
        const response = await fetch(`${API_BASE_URL}/api/system-settings`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                system_name: systemName,
                company_name: companyName,
                approval_timeout_days: approvalTimeoutDays,
                auto_escalation: autoEscalation,
                email_notifications: emailNotifications,
                allow_level3_financial_access: allowLevel3Financial
            })
        });

        if (response.ok) {
            const result = await response.json();
            console.log('Configurações gerais salvas:', result);
            showSuccess('Configurações gerais salvas!');

            // Recarregar as configurações para confirmar
            await loadGeneralSettings();
        } else {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao salvar configurações');
        }
    } catch (error) {
        console.error('Erro ao salvar configurações gerais:', error);
        showError('Erro ao salvar configurações: ' + error.message);
    }
}

async function saveInterfaceSettings(event, showAlert = true) {
    if (event) {
        event.preventDefault();
    }

    const token = localStorage.getItem('token');
    if (!token) return;

    // Verificar se os elementos existem antes de acessá-los
    const primaryColorEl = document.getElementById('interface-primary-color');
    const secondaryColorEl = document.getElementById('interface-secondary-color');

    if (!primaryColorEl || !secondaryColorEl) {
        console.error('Elementos do formulário de interface não encontrados');
        if (showAlert) {
            showError('Campos de personalização não encontrados.');
        }
        return;
    }

    const primaryColor = primaryColorEl.value;
    const secondaryColor = secondaryColorEl.value;
    const hideWatermark = false; // Marca d'água sempre visível
    const themeModeEl = document.getElementById('interface-theme-mode');
    const themeMode = themeModeEl ? themeModeEl.value : currentThemeMode;

    // Preparar dados para envio
    const settingsData = {
        primary_color: primaryColor,
        secondary_color: secondaryColor,
        hide_watermark: hideWatermark
    };

    // Incluir logo se foi selecionada
    if (companyLogoData) {
        settingsData.company_logo_data = companyLogoData;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/system-settings`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(settingsData)
        });

        if (response.ok) {
            const result = await response.json();
            console.log('Configurações de interface salvas:', result);
            if (showAlert) {
                showSuccess('Configurações de interface salvas!');
            }

            // Aplicar as cores imediatamente
            applyInterfaceSettings(primaryColor, secondaryColor, hideWatermark);
            applyThemeMode(themeMode);
            await saveThemeSettings(themeMode);

            // Aplicar logo se foi enviada
            if (companyLogoData) {
                applyCompanyLogo(companyLogoData);
                // Limpar variável local após salvar
                companyLogoData = null;
            }

            // Salvar no localStorage também
            localStorage.setItem('interfaceSettings', JSON.stringify({
                primaryColor,
                secondaryColor,
                hideWatermark,
                themeMode
            }));
        } else {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao salvar configurações');
        }
    } catch (error) {
        console.error('Erro ao salvar configurações de interface:', error);
        if (showAlert) {
            showError('Erro ao salvar interface: ' + error.message);
        }
    }
}

// Função para salvar cores em tempo real (sem alerta)
function saveColorsRealTime() {
    saveInterfaceSettings(null, false);
}

// Inicializar eventos de mudança de cor em tempo real
function initColorPickers() {
    const primaryColorEl = document.getElementById('interface-primary-color');
    const secondaryColorEl = document.getElementById('interface-secondary-color');

    if (primaryColorEl) {
        // Remover listeners anteriores para evitar duplicação
        primaryColorEl.removeEventListener('input', handlePrimaryColorInput);
        primaryColorEl.removeEventListener('change', saveColorsRealTime);

        primaryColorEl.addEventListener('input', handlePrimaryColorInput);
        primaryColorEl.addEventListener('change', saveColorsRealTime);
    }

    if (secondaryColorEl) {
        // Remover listeners anteriores para evitar duplicação
        secondaryColorEl.removeEventListener('input', handleSecondaryColorInput);
        secondaryColorEl.removeEventListener('change', saveColorsRealTime);

        secondaryColorEl.addEventListener('input', handleSecondaryColorInput);
        secondaryColorEl.addEventListener('change', saveColorsRealTime);
    }
}

function handlePrimaryColorInput(e) {
    document.documentElement.style.setProperty('--primary-color', e.target.value);
}

function handleSecondaryColorInput(e) {
    document.documentElement.style.setProperty('--secondary-color', e.target.value);
}

function applyThemeMode(mode) {
    const parsedMode = mode === 'dark' ? 'dark' : 'light';
    currentThemeMode = parsedMode;
    document.body.setAttribute('data-theme', parsedMode);

    const toggleBtn = document.getElementById('theme-toggle-btn');
    if (toggleBtn) {
        toggleBtn.innerHTML = parsedMode === 'dark'
            ? '<i class="fas fa-sun"></i>'
            : '<i class="fas fa-moon"></i>';
    }

    const selector = document.getElementById('interface-theme-mode');
    if (selector) {
        selector.value = parsedMode;
    }
}

async function loadThemeSettings() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/layout-settings`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) {
            return;
        }
        const settings = await response.json();
        applyThemeMode(settings.theme_mode || 'light');
    } catch (error) {
        console.error('Erro ao carregar tema:', error);
    }
}

async function saveThemeSettings(mode) {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
        await fetch(`${API_BASE_URL}/api/layout-settings`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ theme_mode: mode })
        });
    } catch (error) {
        console.error('Erro ao salvar tema:', error);
    }
}

async function toggleThemeMode() {
    const newMode = currentThemeMode === 'dark' ? 'light' : 'dark';
    applyThemeMode(newMode);
    await saveThemeSettings(newMode);
}

// Carregar configurações de interface e inicializar eventos de cor
async function loadInterfaceSettings() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/system-settings`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (response.ok) {
            const settings = await response.json();

            // Preencher campos de cores
            const primaryColorEl = document.getElementById('interface-primary-color');
            const secondaryColorEl = document.getElementById('interface-secondary-color');
            const hideWatermarkEl = document.getElementById('hide-watermark');

            if (primaryColorEl && settings.primary_color) {
                primaryColorEl.value = settings.primary_color;
            }
            if (secondaryColorEl && settings.secondary_color) {
                secondaryColorEl.value = settings.secondary_color;
            }
            const themeModeEl = document.getElementById('interface-theme-mode');
            if (themeModeEl) {
                themeModeEl.value = currentThemeMode;
            }
            // Marca d'água sempre visível (campo removido da interface)

            // Exibir logo atual se existir
            if (settings.company_logo_data) {
                showLogoPreview(settings.company_logo_data, true);
                applyCompanyLogo(settings.company_logo_data);
            }

            // Inicializar eventos de cor em tempo real
            initColorPickers();
        }
    } catch (error) {
        console.error('Erro ao carregar configurações de interface:', error);
    }
}

// Variável para armazenar logo selecionada
let companyLogoData = null;

function handleLogoSelect(event) {
    const file = event.target.files[0];
    if (!file) return;

    // Validar tipo de arquivo
    if (!file.type.startsWith('image/')) {
        showWarning('Por favor, selecione um arquivo de imagem válido');
        event.target.value = '';
        return;
    }

    // Validar tamanho (máximo 1.5MB para gerar base64 ~2MB)
    const maxSize = 1.5 * 1024 * 1024;
    if (file.size > maxSize) {
        showWarning('A imagem é muito grande. O tamanho máximo é 1.5MB');
        event.target.value = '';
        return;
    }

    // Converter para base64
    const reader = new FileReader();
    reader.onload = function(e) {
        companyLogoData = e.target.result;
        showLogoPreview(companyLogoData, false);
    };
    reader.readAsDataURL(file);
}

function showLogoPreview(logoData, isExisting) {
    const container = document.getElementById('logo-preview-container');
    if (!container) return;

    container.innerHTML = `
        <div class="d-flex align-items-center gap-2 p-2 border rounded bg-light">
            <img src="${logoData}" alt="Logo Preview" style="max-height: 50px; max-width: 200px; object-fit: contain;">
            <div class="flex-grow-1">
                <small class="${isExisting ? 'text-muted' : 'text-success'}">
                    ${isExisting ? '<i class="fas fa-check-circle me-1"></i>Logo atual' : '<i class="fas fa-upload me-1"></i>Nova logo selecionada'}
                </small>
            </div>
            <button type="button" class="btn btn-sm btn-outline-danger" onclick="clearLogoPreview()">
                <i class="fas fa-times"></i>
            </button>
        </div>
    `;
}

function clearLogoPreview() {
    companyLogoData = null;
    const container = document.getElementById('logo-preview-container');
    if (container) container.innerHTML = '';
    const fileInput = document.getElementById('interface-logo-upload');
    if (fileInput) fileInput.value = '';
}

function applyCompanyLogo(logoData) {
    // Atualizar logo no sidebar
    const sidebarLogoContainer = document.getElementById('sidebar-logo-container');
    const sidebarLogo = document.getElementById('sidebar-logo');
    
    if (sidebarLogoContainer && sidebarLogo && logoData) {
        sidebarLogo.src = logoData;
        sidebarLogoContainer.style.display = 'block';
    } else if (sidebarLogoContainer && !logoData) {
        sidebarLogoContainer.style.display = 'none';
    }
    
    // Atualizar logo no header (se existir)
    const brandLogo = document.getElementById('brand-logo');
    if (brandLogo && logoData) {
        brandLogo.src = logoData;
        brandLogo.style.display = 'block';
    }
    // Não salvar no localStorage - logos são carregados do servidor via API
}

// Expor funções para uso em eventos HTML
window.handleLogoSelect = handleLogoSelect;
window.clearLogoPreview = clearLogoPreview;

function applyInterfaceSettings(primaryColor, secondaryColor, hideWatermark) {
    console.log('Aplicando configurações:', { primaryColor, secondaryColor, hideWatermark });

    // Aplicar cores primária e secundária
    if (primaryColor) {
        document.documentElement.style.setProperty('--primary-color', primaryColor);
    }

    if (secondaryColor) {
        document.documentElement.style.setProperty('--secondary-color', secondaryColor);
    }

    // Mostrar/ocultar marca d'água
    const watermark = document.querySelector('.watermark');
    if (watermark) {
        if (hideWatermark) {
            watermark.classList.add('hidden');
        } else {
            watermark.classList.remove('hidden');
        }
    }
}


async function saveApprovalLimits() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const level1Input = document.getElementById('level1-limit');
    const level2Input = document.getElementById('level2-limit');
    const level3Input = document.getElementById('level3-limit');
    const minQuotationsInput = document.getElementById('min-quotations');

    if (!level1Input || !level2Input || !level3Input) {
        showError('Campos obrigatórios não encontrados');
        return;
    }

    const data = {
        level1_limit: parseFloat(level1Input.value),
        level2_limit: parseFloat(level2Input.value),
        level3_limit: parseFloat(level3Input.value),
        min_quotations: minQuotationsInput ? parseInt(minQuotationsInput.value) : 3
    };

    try {
        const response = await fetch(`${API_BASE_URL}/api/system-settings`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(data)
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao salvar limites');
        }

        showSuccess('Limites salvos com sucesso!');
    } catch (error) {
        console.error('Erro ao salvar limites:', error);
        showError('Erro ao salvar limites: ' + error.message);
    }
}

// ===========================
// CONFIGURAÇÕES - ITENS/PRODUTOS
// ===========================
async function loadItems() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const tbody = document.getElementById('items-settings-table');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="6" class="text-center"><div class="spinner-border" role="status"></div></td></tr>';

    try {
        const response = await fetch(`${API_BASE_URL}/api/items`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao carregar produtos');

        const items = await response.json();
        renderItems(items);
    } catch (error) {
        console.error('Erro ao carregar produtos:', error);
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-danger">Erro ao carregar produtos</td></tr>';
    }
}

function renderItems(items) {
    const tbody = document.getElementById('items-settings-table');
    if (!tbody) return;

    if (!items || items.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Nenhum produto encontrado</td></tr>';
        return;
    }

    tbody.innerHTML = items.map(item => `
        <tr>
            <td>${item.id}</td>
            <td>${item.name}</td>
            <td>${item.category || '-'}</td>
            <td>R$ ${parseFloat(item.default_price || 0).toFixed(2)}</td>
            <td><span class="badge bg-${item.is_active ? 'success' : 'danger'}">${item.is_active ? 'Ativo' : 'Inativo'}</span></td>
            <td>
                <button class="btn btn-sm btn-warning" onclick="editItem(${item.id})"><i class="fas fa-edit"></i></button>
                <button class="btn btn-sm btn-danger" onclick="deleteItem(${item.id})"><i class="fas fa-trash"></i></button>
            </td>
        </tr>
    `).join('');
}

function showCreateItemModal() {
    const modal = new bootstrap.Modal(document.getElementById('itemModal'));
    const modalTitle = document.getElementById('itemModalTitle');
    const form = document.getElementById('item-form');

    form.reset();
    document.getElementById('item-id').value = '';
    modalTitle.textContent = 'Criar Novo Produto/Serviço';
    document.getElementById('item-active').checked = true;

    // Resetar tabela de fornecedores
    const tbody = document.getElementById('item-suppliers-tbody');
    if (tbody) {
        tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">Nenhum fornecedor adicionado</td></tr>';
    }

    // Carregar fornecedores e departamentos nos dropdowns
    loadSuppliersForItemForm();
    loadDefaultSupplierOptions();
    loadDepartmentsForItemForm();

    modal.show();
}

async function loadDepartmentsForItemForm() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const select = document.getElementById('item-department');
    if (!select) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/departments`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) return;

        const departments = await response.json();
        select.innerHTML = '<option value="">Selecione o Departamento...</option>';
        departments.forEach(dept => {
            select.innerHTML += `<option value="${dept.id}">${dept.name}</option>`;
        });
    } catch (error) {
        console.error('Erro ao carregar departamentos:', error);
    }
}

async function loadDefaultSupplierOptions() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const select = document.getElementById('item-default-supplier');
    if (!select) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/suppliers`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao carregar fornecedores');

        const suppliers = await response.json();
        select.innerHTML = '<option value="">Selecione...</option>' +
            suppliers.filter(s => s.is_active).map(supplier =>
                `<option value="${supplier.id}">${supplier.name}</option>`
            ).join('');
    } catch (error) {
        console.error('Erro ao carregar fornecedores:', error);
        select.innerHTML = '<option value="">Erro ao carregar</option>';
    }
}

async function loadSuppliersForItemForm() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const select = document.getElementById('item-supplier-select');
    if (!select) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/suppliers`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao carregar fornecedores');

        const suppliers = await response.json();
        select.innerHTML = '<option value="">Selecione...</option>' +
            suppliers.filter(s => s.is_active).map(supplier =>
                `<option value="${supplier.id}">${supplier.name}</option>`
            ).join('');
    } catch(error) {
        console.error('Erro ao carregar fornecedores:', error);
    }
}

let itemSuppliers = [];

function addItemSupplier() {
    const supplierSelect = document.getElementById('item-supplier-select');
    const priceInput = document.getElementById('item-supplier-price');
    const preferredCheckbox = document.getElementById('item-supplier-preferred');

    if (!supplierSelect.value || !priceInput.value) {
        showWarning('Selecione um fornecedor e informe o preço');
        return;
    }

    const supplierId = parseInt(supplierSelect.value);
    const supplierName = supplierSelect.options[supplierSelect.selectedIndex].text;
    const price = parseFloat(priceInput.value);
    const isPreferred = preferredCheckbox.checked;

    // Verificar se já existe
    if (itemSuppliers.find(s => s.supplier_id === supplierId)) {
        showWarning('Este fornecedor já foi adicionado');
        return;
    }

    itemSuppliers.push({
        supplier_id: supplierId,
        supplier_name: supplierName,
        price: price,
        is_preferred: isPreferred
    });

    renderItemSuppliers();

    // Limpar campos
    priceInput.value = '';
    preferredCheckbox.checked = false;
}

function renderItemSuppliers() {
    const tbody = document.getElementById('item-suppliers-tbody');
    if (!tbody) return;

    if (itemSuppliers.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">Nenhum fornecedor adicionado</td></tr>';
        return;
    }

    tbody.innerHTML = itemSuppliers.map((s, index) => `
        <tr>
            <td>${s.supplier_name}</td>
            <td>R$ ${s.price.toFixed(2)}</td>
            <td><span class="badge bg-${s.is_preferred ? 'success' : 'secondary'}">${s.is_preferred ? 'Preferencial' : 'Normal'}</span></td>
            <td>
                <button class="btn btn-sm btn-danger" onclick="removeItemSupplier(${index})">
                    <i class="fas fa-trash"></i>
                </button>
            </td>
        </tr>
    `).join('');
}

function removeItemSupplier(index) {
    itemSuppliers.splice(index, 1);
    renderItemSuppliers();
}

async function editItem(itemId) {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/items/${itemId}`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error('Erro ao buscar produto');

        const item = await response.json();

        document.getElementById('item-id').value = item.id;
        document.getElementById('item-name').value = item.name;
        document.getElementById('item-description').value = item.description || '';
        document.getElementById('item-category').value = item.category || '';
        document.getElementById('item-price').value = item.default_price || 0;
        document.getElementById('item-active').checked = item.is_active;

        // Carregar fornecedores do item
        itemSuppliers = item.suppliers || [];

        await loadSuppliersForItemForm();
        await loadDefaultSupplierOptions();
        await loadDepartmentsForItemForm();

        // Selecionar fornecedor padrão após carregar opções
        if (item.default_supplier) {
            const defaultSupplierSelect = document.getElementById('item-default-supplier');
            if (defaultSupplierSelect) {
                defaultSupplierSelect.value = item.default_supplier;
            }
        }

        // Selecionar departamento após carregar opções
        if (item.department_id) {
            const departmentSelect = document.getElementById('item-department');
            if (departmentSelect) {
                departmentSelect.value = item.department_id;
            }
        }

        renderItemSuppliers();

        const modalTitle = document.getElementById('itemModalTitle');
        if (modalTitle) modalTitle.textContent = 'Editar Produto/Serviço';

        const modal = new bootstrap.Modal(document.getElementById('itemModal'));
        modal.show();

    } catch (error) {
        console.error('Erro ao editar produto:', error);
        showError('Erro ao carregar dados do produto');
    }
}

async function submitItem() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const itemId = document.getElementById('item-id').value;
    const name = document.getElementById('item-name').value;
    const description = document.getElementById('item-description').value;
    const category = document.getElementById('item-category').value;
    const defaultSupplierId = document.getElementById('item-default-supplier').value;
    const departmentId = document.getElementById('item-department').value;
    const defaultPrice = document.getElementById('item-price').value;
    const isActive = document.getElementById('item-active').checked;

    if (!name || !category || !departmentId) {
        showWarning('Preencha todos os campos obrigatórios (Nome, Categoria e Departamento Responsável)');
        return;
    }

    // Formato correto esperado pela API ItemTemplateCreate
    const data = {
        item_name: name,
        description: description || null,
        category,
        estimated_price: defaultPrice ? parseFloat(defaultPrice) : null,
        default_supplier: defaultSupplierId ? parseInt(defaultSupplierId) : null,
        department_id: parseInt(departmentId),
        is_active: isActive,
        suppliers: itemSuppliers.map(s => ({
            supplier_id: s.supplier_id,
            price: parseFloat(s.price),
            is_preferred: s.is_preferred || false
        }))
    };

    try {
        let response;
        if (itemId) {
            response = await fetch(`${API_BASE_URL}/api/items/${itemId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });
        } else {
            response = await fetch(`${API_BASE_URL}/api/items`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });
        }

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao salvar produto');
        }

        showSuccess(itemId ? 'Produto atualizado!' : 'Produto criado!');

        const modal = bootstrap.Modal.getInstance(document.getElementById('itemModal'));
        modal.hide();

        itemSuppliers = [];
        loadItems();

    } catch (error) {
        console.error('Erro ao salvar produto:', error);
        showError('Erro ao salvar produto: ' + error.message);
    }
}

async function deleteItem(itemId) {
    if (!confirm('Tem certeza que deseja excluir este produto?')) {
        return;
    }

    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/items/${itemId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao excluir produto');
        }

        showSuccess('Produto excluído com sucesso!');
        loadItems();

    } catch (error) {
        console.error('Erro ao excluir produto:', error);
        showError('Erro ao excluir produto: ' + error.message);
    }
}

// ===========================
// CONFIGURAÇÕES - GERAIS E INTERFACE
// ===========================

async function saveSystemSettings() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const data = {
        system_name: document.getElementById('system-name').value,
        company_name: document.getElementById('company-name').value,
        approval_timeout_days: parseInt(document.getElementById('approval-timeout').value),
        auto_escalation: document.getElementById('auto-escalation').checked,
        email_notifications: document.getElementById('email-notifications').checked,
        allow_level3_financial_access: (document.getElementById('allow-level3-financial-access') || { checked: false }).checked,
        level1_limit: parseFloat(document.getElementById('level1-limit').value),
        level2_limit: parseFloat(document.getElementById('level2-limit').value),
        level3_limit: parseFloat(document.getElementById('level3-limit').value),
        min_quotations: parseInt(document.getElementById('min-quotations').value)
    };

    try {
        const response = await fetch(`${API_BASE_URL}/api/system-settings`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(data)
        });

        if (response.ok) {
            showSuccess('Configurações gerais salvas!');
            await loadSystemSettings(); // Recarregar configurações
        } else {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao salvar configurações');
        }
    } catch (error) {
        console.error('Erro ao salvar configurações:', error);
        showError('Erro ao salvar configurações: ' + error.message);
    }
}

async function loadSystemSettings() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/system-settings`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (response.ok) {
            const settings = await response.json();

            // Configurações Gerais
            if (document.getElementById('system-name')) {
                document.getElementById('system-name').value = settings.system_name || '';
            }
            if (document.getElementById('company-name')) {
                document.getElementById('company-name').value = settings.company_name || '';
            }
            if (document.getElementById('approval-timeout')) {
                document.getElementById('approval-timeout').value = settings.approval_timeout_days || 7;
            }
            if (document.getElementById('auto-escalation')) {
                document.getElementById('auto-escalation').checked = settings.auto_escalation || false;
            }
            if (document.getElementById('email-notifications')) {
                document.getElementById('email-notifications').checked = settings.email_notifications || false;
            }
            if (document.getElementById('allow-level3-financial-access')) {
                document.getElementById('allow-level3-financial-access').checked = settings.allow_level3_financial_access || false;
            }
            allowLevel3FinancialAccess = !!settings.allow_level3_financial_access;
            if (userPermissions) {
                updateUIBasedOnPermissions();
            }

            // Limites de Aprovação
            if (document.getElementById('level1-limit')) {
                document.getElementById('level1-limit').value = settings.level1_limit || 5000;
            }
            if (document.getElementById('level2-limit')) {
                document.getElementById('level2-limit').value = settings.level2_limit || 20000;
            }
            if (document.getElementById('level3-limit')) {
                document.getElementById('level3-limit').value = settings.level3_limit || 50000;
            }
            if (document.getElementById('min-quotations')) {
                document.getElementById('min-quotations').value = settings.min_quotations || 3;
            }

            // Configurações de Interface
            if (document.getElementById('interface-primary-color')) {
                document.getElementById('interface-primary-color').value = settings.primary_color || '#6366f1';
                document.documentElement.style.setProperty('--primary-color', settings.primary_color || '#6366f1');
            }
            if (document.getElementById('interface-secondary-color')) {
                document.getElementById('interface-secondary-color').value = settings.secondary_color || '#8b5cf6';
                document.documentElement.style.setProperty('--secondary-color', settings.secondary_color || '#8b5cf6');
            }
            // Marca d'água sempre visível
            const watermark = document.querySelector('.watermark');
            if (watermark) {
                watermark.classList.remove('hidden');
            }
            
            // Aplicar logo da empresa se existir
            if (settings.company_logo_data) {
                applyCompanyLogo(settings.company_logo_data);
                // Mostrar preview no formulário de interface se existir
                const logoPreviewContainer = document.getElementById('logo-preview-container');
                if (logoPreviewContainer) {
                    showLogoPreview(settings.company_logo_data, true);
                }
            }
        }
    } catch (error) {
        console.error('Erro ao carregar configurações:', error);
    }
}


// ===========================
// MODAL DE COTAÇÃO
// ===========================
async function openQuotationModal(solicitationId) {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) throw new Error('Erro ao carregar solicitação');

        const data = await response.json();
        const sol = data.solicitation;

        document.getElementById('quotation-solicitation-id').value = sol.id;
        document.getElementById('quotation-solicitation-title').textContent = sol.title;
        document.getElementById('quotation-requester').textContent = sol.requester_name;
        document.getElementById('quotation-description').textContent = sol.description || '-';

        await Promise.all([
            loadExistingQuotations(solicitationId),
            loadSuppliersForQuotation(),
            loadProductsForQuotation()
        ]);

        const modal = new bootstrap.Modal(document.getElementById('quotationModal'));
        modal.show();

    } catch (error) {
        console.error('Erro ao abrir modal de cotação:', error);
        showError('Erro ao carregar dados da solicitação');
    }
}

async function loadExistingQuotations(solicitationId) {
    const token = localStorage.getItem('token');
    const container = document.getElementById('existing-quotations-list');
    if (!container) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}/quotations`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) throw new Error('Erro ao carregar cotações');

        const quotations = await response.json();

        if (quotations.length === 0) {
            container.innerHTML = '<p class="text-muted">Nenhuma cotação adicionada ainda.</p>';
            document.getElementById('add-quotation-section').style.display = 'block';
            return;
        }

        container.innerHTML = quotations.map((q, index) => `
            <div class="card mb-2 ${index === 0 ? 'border-success' : ''}">
                <div class="card-body py-2">
                    <div class="d-flex justify-content-between align-items-center">
                        <div>
                            <strong>${q.supplier_name}</strong>
                            <small class="text-muted ms-2">${q.supplier_cnpj || ''}</small>
                        </div>
                        <div>
                            <span class="fw-bold text-primary">R$ ${parseFloat(q.total_amount).toLocaleString('pt-BR', {minimumFractionDigits: 2})}</span>
                            <button class="btn btn-sm btn-outline-danger ms-2" onclick="deleteQuotation(${q.id}, ${solicitationId})">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </div>
                    ${q.notes ? `<small class="text-muted">${q.notes}</small>` : ''}
                    ${q.validity_date ? `<small class="text-info d-block">Válido até: ${formatDate(q.validity_date)}</small>` : ''}
                </div>
            </div>
        `).join('');

        if (quotations.length >= 3) {
            document.getElementById('add-quotation-section').style.display = 'none';
            container.innerHTML += '<div class="alert alert-success mt-2"><i class="fas fa-check-circle me-2"></i>Limite de 3 cotações atingido. Solicitação será enviada para aprovação.</div>';
        } else {
            document.getElementById('add-quotation-section').style.display = 'block';
        }

    } catch (error) {
        console.error('Erro ao carregar cotações:', error);
        container.innerHTML = '<p class="text-danger">Erro ao carregar cotações.</p>';
    }
}

async function loadSuppliersForQuotation() {
    const token = localStorage.getItem('token');
    const select = document.getElementById('quotation-supplier');
    if (!select) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/suppliers`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) throw new Error('Erro ao carregar fornecedores');

        const suppliers = await response.json();
        select.innerHTML = '<option value="">Selecione...</option>' +
            suppliers.filter(s => s.is_active !== false).map(s =>
                `<option value="${s.id}">${s.name} ${s.cnpj ? '- ' + s.cnpj : ''}</option>`
            ).join('');

    } catch (error) {
        console.error('Erro ao carregar fornecedores:', error);
        select.innerHTML = '<option value="">Erro ao carregar</option>';
    }
}

async function loadProductsForQuotation() {
    const token = localStorage.getItem('token');
    const select = document.getElementById('quotation-product');
    if (!select) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/items`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) throw new Error('Erro ao carregar produtos');

        const items = await response.json();
        select.innerHTML = '<option value="">Selecione um produto (opcional)...</option>' +
            items.filter(i => i.is_active !== false).map(i =>
                `<option value="${i.id}" data-price="${i.unit_price || 0}">${i.name} - ${i.category || 'Sem categoria'}</option>`
            ).join('');

    } catch (error) {
        console.error('Erro ao carregar produtos:', error);
        select.innerHTML = '<option value="">Erro ao carregar</option>';
    }
}

function onProductSelect() {
    const select = document.getElementById('quotation-product');
    const priceInput = document.getElementById('quotation-amount');
    const supplierSection = document.getElementById('product-suppliers-section');

    if (select && select.selectedOptions[0]) {
        const price = select.selectedOptions[0].dataset.price;
        if (price && parseFloat(price) > 0) {
            priceInput.value = price;
        }
    }

    if (supplierSection) {
        supplierSection.style.display = 'none';
    }
}

async function submitQuotation() {
    const token = localStorage.getItem('token');
    if (!token) {
        showError('Sessão expirada. Faça login novamente.');
        return;
    }

    const solicitationId = document.getElementById('quotation-solicitation-id').value;
    const supplierId = document.getElementById('quotation-supplier').value;
    const totalAmount = document.getElementById('quotation-amount').value;
    const validityDate = document.getElementById('quotation-validity').value;
    const notes = document.getElementById('quotation-notes').value;

    if (!supplierId) {
        showWarning('Selecione um fornecedor');
        return;
    }

    if (!totalAmount || parseFloat(totalAmount) <= 0) {
        showWarning('Informe o valor total da cotação');
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}/quotations`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                supplier_id: parseInt(supplierId),
                total_amount: parseFloat(totalAmount),
                validity_date: validityDate || null,
                notes: notes || null
            })
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao adicionar cotação');
        }

        showSuccess('Cotação adicionada com sucesso!');

        document.getElementById('quotation-form').reset();

        await loadExistingQuotations(solicitationId);

    } catch (error) {
        console.error('Erro ao adicionar cotação:', error);
        showError(error.message);
    }
}

async function deleteQuotation(quotationId, solicitationId) {
    if (!confirm('Tem certeza que deseja excluir esta cotação?')) return;

    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/quotations/${quotationId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao excluir cotação');
        }

        showSuccess('Cotação excluída com sucesso!');
        await loadExistingQuotations(solicitationId);

    } catch (error) {
        console.error('Erro ao excluir cotação:', error);
        showError(error.message);
    }
}

function showCreateSupplierFromQuotation() {
    const quotationModal = bootstrap.Modal.getInstance(document.getElementById('quotationModal'));
    if (quotationModal) quotationModal.hide();

    showCreateSupplierModal();
}

async function submitQuotationForApproval(solicitationId) {
    const token = localStorage.getItem('token');
    if (!token) {
        showError('Sessão expirada. Faça login novamente.');
        return;
    }

    if (!confirm('Deseja enviar esta cotação para aprovação da Gerência (Nível 4)?')) {
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}/submit-quotation`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || 'Erro ao enviar cotação para aprovação');
        }

        showSuccess(data.message || 'Cotação enviada para aprovação da Gerência!');
        
        const quotationModal = bootstrap.Modal.getInstance(document.getElementById('quotationModal'));
        if (quotationModal) quotationModal.hide();
        
        await loadPendingApprovals();
        
    } catch (error) {
        console.error('Erro ao enviar cotação para aprovação:', error);
        showError(error.message);
    }
}

// ===========================
// NÍVEL 4 - GERENTE DE COMPRAS
// ===========================
let level4ChartInstance = null;
let level4CurrentPeriod = 'month';

async function loadPurchasingManagerView() {
    const token = localStorage.getItem('token');
    if (!token) return;

    await Promise.all([
        loadPurchasingManagerStats(),
        loadPendingQuotationsLevel4()
    ]);
}

async function loadPurchasingManagerStats(period = level4CurrentPeriod) {
    const token = localStorage.getItem('token');
    if (!token) return;

    level4CurrentPeriod = period;

    try {
        const response = await fetch(`${API_BASE_URL}/api/purchasing-manager/stats?period=${period}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) throw new Error('Erro ao carregar estatísticas');

        const stats = await response.json();
        renderPurchasingManagerStats(stats);
        renderLevel4Chart(stats.chart_data);

    } catch (error) {
        console.error('Erro ao carregar estatísticas do Nível 4:', error);
    }
}

function renderPurchasingManagerStats(stats) {
    const container = document.getElementById('level4-stats-cards');
    if (!container) return;

    container.innerHTML = `
        <div class="col-md-3 col-6 mb-3">
            <div class="card dashboard-card h-100 border-0 shadow-sm" onclick="filterLevel4Table('pending')" style="cursor:pointer">
                <div class="card-body text-center">
                    <div class="rounded-circle bg-warning bg-opacity-10 d-inline-flex p-3 mb-3">
                        <i class="fas fa-clock fa-2x text-warning"></i>
                    </div>
                    <h3 class="mb-1">${stats.pending}</h3>
                    <p class="text-muted mb-0">Aguardando</p>
                </div>
            </div>
        </div>
        <div class="col-md-3 col-6 mb-3">
            <div class="card dashboard-card h-100 border-0 shadow-sm" onclick="filterLevel4Table('approved')" style="cursor:pointer">
                <div class="card-body text-center">
                    <div class="rounded-circle bg-success bg-opacity-10 d-inline-flex p-3 mb-3">
                        <i class="fas fa-check-circle fa-2x text-success"></i>
                    </div>
                    <h3 class="mb-1">${stats.approved}</h3>
                    <p class="text-muted mb-0">Aprovadas</p>
                    <small class="text-muted">(${stats.approved_in_period} no período)</small>
                </div>
            </div>
        </div>
        <div class="col-md-3 col-6 mb-3">
            <div class="card dashboard-card h-100 border-0 shadow-sm" onclick="filterLevel4Table('rejected')" style="cursor:pointer">
                <div class="card-body text-center">
                    <div class="rounded-circle bg-danger bg-opacity-10 d-inline-flex p-3 mb-3">
                        <i class="fas fa-times-circle fa-2x text-danger"></i>
                    </div>
                    <h3 class="mb-1">${stats.rejected}</h3>
                    <p class="text-muted mb-0">Negadas</p>
                    <small class="text-muted">(${stats.rejected_in_period} no período)</small>
                </div>
            </div>
        </div>
        <div class="col-md-3 col-6 mb-3">
            <div class="card dashboard-card h-100 border-0 shadow-sm" onclick="filterLevel4Table('more_info')" style="cursor:pointer">
                <div class="card-body text-center">
                    <div class="rounded-circle bg-info bg-opacity-10 d-inline-flex p-3 mb-3">
                        <i class="fas fa-question-circle fa-2x text-info"></i>
                    </div>
                    <h3 class="mb-1">${stats.more_info}</h3>
                    <p class="text-muted mb-0">Mais Informações</p>
                    <small class="text-muted">(${stats.more_info_in_period} no período)</small>
                </div>
            </div>
        </div>
    `;

    // Atualizar botões de período
    document.querySelectorAll('.period-btn').forEach(btn => {
        btn.classList.remove('active');
        if (btn.dataset.period === stats.period) {
            btn.classList.add('active');
        }
    });
}

function renderLevel4Chart(chartData) {
    const canvas = document.getElementById('level4-chart');
    if (!canvas) return;

    if (level4ChartInstance) {
        level4ChartInstance.destroy();
    }

    const ctx = canvas.getContext('2d');
    level4ChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: chartData.map(d => d.label),
            datasets: [
                {
                    label: 'Aprovadas',
                    data: chartData.map(d => d.approved),
                    backgroundColor: 'rgba(40, 167, 69, 0.7)',
                    borderColor: 'rgba(40, 167, 69, 1)',
                    borderWidth: 1
                },
                {
                    label: 'Negadas',
                    data: chartData.map(d => d.rejected),
                    backgroundColor: 'rgba(220, 53, 69, 0.7)',
                    borderColor: 'rgba(220, 53, 69, 1)',
                    borderWidth: 1
                },
                {
                    label: 'Mais Informações',
                    data: chartData.map(d => d.more_info),
                    backgroundColor: 'rgba(23, 162, 184, 0.7)',
                    borderColor: 'rgba(23, 162, 184, 1)',
                    borderWidth: 1
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'top'
                },
                title: {
                    display: true,
                    text: 'Ações por Período'
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        stepSize: 1
                    }
                }
            }
        }
    });
}

async function loadPendingQuotationsLevel4() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const tbody = document.getElementById('level4-pending-table');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="8" class="text-center"><div class="spinner-border text-primary" role="status"></div></td></tr>';

    try {
        const response = await fetch(`${API_BASE_URL}/api/purchasing-manager/pending-quotations`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) throw new Error('Erro ao carregar cotações');

        const solicitations = await response.json();
        renderPendingQuotationsLevel4(solicitations);

    } catch (error) {
        console.error('Erro ao carregar cotações pendentes:', error);
        tbody.innerHTML = '<tr><td colspan="8" class="text-center text-danger">Erro ao carregar dados</td></tr>';
    }
}

function renderPendingQuotationsLevel4(solicitations) {
    const tbody = document.getElementById('level4-pending-table');
    if (!tbody) return;

    if (!solicitations || solicitations.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="9" class="text-center text-muted py-5">
                    <i class="fas fa-check-circle fa-3x mb-3 text-success"></i>
                    <p class="mb-0">Nenhuma cotação pendente de avaliação</p>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = solicitations.map(sol => `
        <tr class="align-middle">
            <td><span class="badge bg-secondary">#${sol.id}</span></td>
            <td>
                <div class="fw-bold">${escapeHtml(sol.title)}</div>
                <small class="text-muted">${escapeHtml(sol.category || '')}</small>
            </td>
            <td>${escapeHtml(sol.requester_name)}</td>
            <td>${escapeHtml(sol.department_name)}</td>
            <td>
                <div class="d-flex flex-column">
                    <span class="badge bg-info mb-1">${sol.quotations_count} cotações</span>
                    <small class="text-success fw-bold">Menor: R$ ${formatCurrency(sol.lowest_quotation)}</small>
                </div>
            </td>
            <td>
                <div class="text-center">
                    <span class="badge bg-primary fs-6">R$ ${formatCurrency(sol.budget_value || sol.lowest_quotation)}</span>
                    <br><small class="text-muted">Orçamento N3</small>
                </div>
            </td>
            <td><span class="badge badge-priority bg-${getPriorityColor(sol.priority)}">${sol.priority.toUpperCase()}</span></td>
            <td>${formatDate(sol.created_at)}</td>
            <td>
                <div class="btn-group-vertical btn-group-sm">
                    <button class="btn btn-info" onclick="viewSolicitationDetails(${sol.id})" title="Ver Detalhes">
                        <i class="fas fa-eye me-1"></i>Detalhes
                    </button>
                    <button class="btn btn-success" onclick="showLevel4EvaluationModal(${sol.id})" title="Avaliar Cotações">
                        <i class="fas fa-clipboard-check me-1"></i>Avaliar
                    </button>
                </div>
            </td>
        </tr>
    `).join('');
}

async function showLevel4EvaluationModal(solicitationId) {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        // Buscar todos os dados necessários em paralelo
        const [solResponse, quotationsResponse, budgetsResponse] = await Promise.all([
            fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            }),
            fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}/quotations`, {
                headers: { 'Authorization': `Bearer ${token}` }
            }),
            fetch(`${API_BASE_URL}/api/budgets/solicitation/${solicitationId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            })
        ]);

        if (!solResponse.ok) throw new Error('Erro ao carregar dados da solicitação');

        const solData = await solResponse.json();
        const quotations = quotationsResponse.ok ? await quotationsResponse.json() : [];
        const budgets = budgetsResponse.ok ? await budgetsResponse.json() : [];
        const sol = solData.solicitation;
        const items = solData.items || [];
        const approvals = solData.approvals || [];

        // Ordenar cotações por valor (menor primeiro)
        quotations.sort((a, b) => a.total_amount - b.total_amount);

        // Calcular resumo financeiro - priorizar cotações formais, senão usar dados do orçamento
        let lowestQuotation = 0;
        let highestQuotation = 0;
        let lowestSupplierName = '';
        let highestSupplierName = '';
        
        if (quotations.length > 0) {
            // Usar cotações formais
            lowestQuotation = parseFloat(quotations[0].total_amount) || 0;
            highestQuotation = parseFloat(quotations[quotations.length - 1].total_amount) || 0;
            lowestSupplierName = quotations[0].supplier_name || '';
            highestSupplierName = quotations[quotations.length - 1].supplier_name || '';
        } else if (budgets.length > 0 && budgets[0].items && budgets[0].items.length > 0) {
            // Calcular baseado nos orçamentos por item (suppliers)
            // Agrupar totais por fornecedor e contar quantos itens cada fornecedor cotou
            const supplierMap = new Map();
            const totalItems = budgets[0].items.length;
            
            budgets[0].items.forEach(item => {
                if (item.suppliers && item.suppliers.length > 0) {
                    item.suppliers.forEach(sup => {
                        const supplierName = sup.supplier_name || 'N/A';
                        const price = parseFloat(sup.total_price) || 0;
                        
                        if (supplierMap.has(supplierName)) {
                            const data = supplierMap.get(supplierName);
                            data.total += price;
                            data.itemCount += 1;
                        } else {
                            supplierMap.set(supplierName, {
                                name: supplierName,
                                total: price,
                                itemCount: 1
                            });
                        }
                    });
                }
            });
            
            // Converter para array e filtrar apenas fornecedores que cotaram todos os itens
            // ou pegar todos se nenhum tiver cobertura completa
            let allSupplierTotals = Array.from(supplierMap.values());
            const completeSuppliers = allSupplierTotals.filter(s => s.itemCount === totalItems);
            
            // Se houver fornecedores com cobertura completa, usar apenas eles
            // Caso contrário, usar todos (mas com valores parciais)
            const suppliersToCompare = completeSuppliers.length > 0 ? completeSuppliers : allSupplierTotals;
            
            if (suppliersToCompare.length > 0) {
                // Ordenar por valor total
                suppliersToCompare.sort((a, b) => a.total - b.total);
                lowestQuotation = suppliersToCompare[0].total;
                lowestSupplierName = suppliersToCompare[0].name;
                highestQuotation = suppliersToCompare[suppliersToCompare.length - 1].total;
                highestSupplierName = suppliersToCompare[suppliersToCompare.length - 1].name;
            }
        }
        
        const potentialSavings = highestQuotation - lowestQuotation;

        // Gerar HTML dos itens solicitados
        const itemsHtml = items.length > 0 ? `
            <table class="table table-sm table-bordered mb-0">
                <thead class="table-light">
                    <tr>
                        <th>Item</th>
                        <th>Descrição</th>
                        <th class="text-center">Qtd</th>
                        <th>Fornecedor Sugerido</th>
                    </tr>
                </thead>
                <tbody>
                    ${items.map(item => `
                        <tr>
                            <td><strong>${escapeHtml(item.item_name)}</strong></td>
                            <td>${escapeHtml(item.description || '-')}</td>
                            <td class="text-center">${item.quantity}</td>
                            <td>${escapeHtml(item.supplier || '-')}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        ` : '<p class="text-muted mb-0">Nenhum item registrado na solicitação original</p>';

        // Gerar HTML dos orçamentos detalhados (com preços por fornecedor)
        let budgetItemsHtml = '';
        if (budgets.length > 0) {
            const budget = budgets[0]; // Pegar o orçamento mais recente
            if (budget.items && budget.items.length > 0) {
                budgetItemsHtml = `
                    <table class="table table-sm table-bordered mb-0">
                        <thead class="table-light">
                            <tr>
                                <th>Produto/Serviço</th>
                                <th class="text-center">Qtd</th>
                                <th>Fornecedor</th>
                                <th class="text-end">Preço Unit.</th>
                                <th class="text-end">Total</th>
                                <th class="text-center">Selecionado</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${budget.items.map((item, itemIdx) => {
                                // Encontrar o fornecedor com menor preço para este item
                                const sortedSuppliers = [...item.suppliers].sort((a, b) => 
                                    (parseFloat(a.total_price) || 0) - (parseFloat(b.total_price) || 0)
                                );
                                const lowestPriceSupplier = sortedSuppliers.length > 0 ? sortedSuppliers[0].supplier_name : null;
                                
                                return item.suppliers.map((sup, idx) => {
                                    const isLowestPrice = sup.supplier_name === lowestPriceSupplier;
                                    const isChecked = isLowestPrice; // Menor preço selecionado por padrão
                                    return `
                                    <tr class="${isChecked ? 'table-success' : ''}" id="row-item-${itemIdx}-sup-${idx}">
                                        ${idx === 0 ? `<td rowspan="${item.suppliers.length}"><strong>${escapeHtml(item.item_name)}</strong><br><small class="text-muted">${escapeHtml(item.description || '')}</small></td>` : ''}
                                        ${idx === 0 ? `<td rowspan="${item.suppliers.length}" class="text-center align-middle">${item.quantity}</td>` : ''}
                                        <td>${escapeHtml(sup.supplier_name || 'N/A')}</td>
                                        <td class="text-end">R$ ${formatCurrency(sup.unit_price)}</td>
                                        <td class="text-end fw-bold">R$ ${formatCurrency(sup.total_price)}${isLowestPrice ? ' <span class="badge bg-success">Menor</span>' : ''}</td>
                                        <td class="text-center">
                                            <input type="radio" class="form-check-input" name="item-supplier-${itemIdx}" 
                                                   value="${escapeHtml(sup.supplier_name || '')}" 
                                                   data-price="${sup.total_price}"
                                                   data-item-idx="${itemIdx}"
                                                   data-sup-idx="${idx}"
                                                   ${isChecked ? 'checked' : ''}
                                                   onchange="highlightSelectedSupplier(${itemIdx}, ${idx}, ${item.suppliers.length})">
                                        </td>
                                    </tr>
                                `}).join('');
                            }).join('')}
                        </tbody>
                    </table>
                `;
            }
        }

        // Gerar HTML das cotações recebidas
        const quotationsHtml = quotations.length > 0 ? quotations.map((q, index) => `
            <div class="card mb-2 ${index === 0 ? 'border-success border-2' : ''}">
                <div class="card-body py-3">
                    <div class="form-check">
                        <input class="form-check-input" type="radio" name="selectedQuotation" 
                               id="quotation-${q.id}" value="${q.id}" ${index === 0 ? 'checked' : ''}>
                        <label class="form-check-label w-100" for="quotation-${q.id}">
                            <div class="d-flex justify-content-between align-items-center">
                                <div>
                                    <strong>${escapeHtml(q.supplier_name)}</strong>
                                    <small class="text-muted ms-2">${escapeHtml(q.supplier_cnpj || '')}</small>
                                </div>
                                <div>
                                    <span class="fw-bold text-primary fs-5">R$ ${formatCurrency(q.total_amount)}</span>
                                    ${index === 0 ? '<span class="badge bg-success ms-2">Menor Preço</span>' : ''}
                                </div>
                            </div>
                            ${q.notes ? `<small class="text-muted d-block mt-1"><i class="fas fa-comment me-1"></i>${escapeHtml(q.notes)}</small>` : ''}
                            ${q.validity_date ? `<small class="text-info d-block"><i class="fas fa-calendar me-1"></i>Válido até: ${formatDate(q.validity_date)}</small>` : ''}
                        </label>
                    </div>
                </div>
            </div>
        `).join('') : '<p class="text-muted">Nenhuma cotação formal registrada</p>';

        // Gerar HTML do histórico de aprovações
        const approvalsHtml = approvals.length > 0 ? `
            <div class="timeline-approval">
                ${approvals.map(a => `
                    <div class="d-flex align-items-start mb-2">
                        <div class="me-3">
                            <span class="badge ${a.action === 'aprovada' ? 'bg-success' : a.action === 'rejeitada' ? 'bg-danger' : 'bg-warning'} rounded-pill">
                                Nível ${a.approval_level}
                            </span>
                        </div>
                        <div class="flex-grow-1">
                            <div class="fw-bold">${escapeHtml(a.approver_name)} <small class="text-muted">(${escapeHtml(a.approver_role)})</small></div>
                            <div class="text-muted small">
                                <i class="fas fa-calendar me-1"></i>${formatDate(a.created_at)}
                                ${a.approved_value ? ` | <i class="fas fa-dollar-sign me-1"></i>R$ ${formatCurrency(a.approved_value)}` : ''}
                            </div>
                            ${a.comments ? `<div class="mt-1 fst-italic text-secondary"><i class="fas fa-quote-left me-1 small"></i>${escapeHtml(a.comments)}</div>` : ''}
                        </div>
                    </div>
                `).join('')}
            </div>
        ` : '<p class="text-muted mb-0">Aguardando primeira aprovação</p>';

        const existingModal = document.getElementById('level4EvaluationModal');
        if (existingModal) existingModal.remove();

        const modalHtml = `
            <div class="modal fade" id="level4EvaluationModal" tabindex="-1">
                <div class="modal-dialog modal-xl">
                    <div class="modal-content">
                        <div class="modal-header bg-primary text-white">
                            <h5 class="modal-title"><i class="fas fa-clipboard-check me-2"></i>Análise de Compra - Solicitação #${sol.id}</h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body" style="max-height: 75vh; overflow-y: auto;">
                            <input type="hidden" id="level4-solicitation-id" value="${sol.id}">
                            
                            <!-- Cabeçalho da Solicitação -->
                            <div class="card mb-3 border-primary">
                                <div class="card-header bg-primary bg-opacity-10">
                                    <h6 class="mb-0"><i class="fas fa-info-circle me-2"></i>Informações da Solicitação</h6>
                                </div>
                                <div class="card-body">
                                    <div class="row">
                                        <div class="col-md-6">
                                            <p class="mb-1"><strong>Título:</strong> ${escapeHtml(sol.title)}</p>
                                            <p class="mb-1"><strong>Categoria:</strong> ${escapeHtml(sol.category || '-')}</p>
                                            <p class="mb-1"><strong>Prioridade:</strong> 
                                                <span class="badge bg-${getPriorityColor(sol.priority)}">${(sol.priority || 'normal').toUpperCase()}</span>
                                            </p>
                                            <p class="mb-1"><strong>Data Criação:</strong> ${formatDate(sol.created_at)}</p>
                                        </div>
                                        <div class="col-md-6">
                                            <p class="mb-1"><strong>Solicitante:</strong> ${escapeHtml(sol.requester.name)}</p>
                                            <p class="mb-1"><strong>E-mail:</strong> ${escapeHtml(sol.requester.email)}</p>
                                            <p class="mb-1"><strong>Departamento:</strong> ${escapeHtml(sol.department.name)}</p>
                                            <p class="mb-1"><strong>Entrega Desejada:</strong> ${sol.expected_delivery ? formatDate(sol.expected_delivery) : sol.desired_delivery_date ? formatDate(sol.desired_delivery_date) : 'Não especificada'}</p>
                                        </div>
                                    </div>
                                    ${sol.justification ? `
                                        <hr>
                                        <p class="mb-0"><strong><i class="fas fa-align-left me-1"></i>Justificativa:</strong></p>
                                        <p class="mb-0 bg-light p-2 rounded">${escapeHtml(sol.justification)}</p>
                                    ` : ''}
                                    ${sol.description ? `
                                        <hr>
                                        <p class="mb-0"><strong><i class="fas fa-file-alt me-1"></i>Descrição:</strong></p>
                                        <p class="mb-0 bg-light p-2 rounded">${escapeHtml(sol.description)}</p>
                                    ` : ''}
                                    ${sol.product_link ? `
                                        <p class="mb-0 mt-2"><strong><i class="fas fa-link me-1"></i>Link do Produto:</strong> <a href="${escapeHtml(sol.product_link)}" target="_blank">${escapeHtml(sol.product_link)}</a></p>
                                    ` : ''}
                                </div>
                            </div>

                            <!-- Itens Solicitados -->
                            <div class="card mb-3">
                                <div class="card-header bg-secondary bg-opacity-10">
                                    <h6 class="mb-0"><i class="fas fa-shopping-cart me-2"></i>Itens Solicitados</h6>
                                </div>
                                <div class="card-body p-2">
                                    ${itemsHtml}
                                </div>
                            </div>

                            <!-- Orçamento Detalhado (se houver) -->
                            ${budgetItemsHtml ? `
                            <div class="card mb-3 border-info">
                                <div class="card-header bg-info bg-opacity-10">
                                    <h6 class="mb-0"><i class="fas fa-file-invoice-dollar me-2"></i>Cotações por Item (Setor de Compras)</h6>
                                </div>
                                <div class="card-body p-2">
                                    ${budgetItemsHtml}
                                    ${budgets[0]?.notes ? `<p class="mt-2 mb-0 text-muted"><i class="fas fa-sticky-note me-1"></i><strong>Observações:</strong> ${escapeHtml(budgets[0].notes)}</p>` : ''}
                                </div>
                            </div>
                            ` : ''}

                            <!-- Cotações Recebidas -->
                            <div class="card mb-3 border-success">
                                <div class="card-header bg-success bg-opacity-10 d-flex justify-content-between align-items-center">
                                    <h6 class="mb-0"><i class="fas fa-balance-scale me-2"></i>Cotações Consolidadas</h6>
                                    <span class="badge bg-info">${quotations.length} cotação(ões)</span>
                                </div>
                                <div class="card-body">
                                    ${quotationsHtml}
                                </div>
                            </div>

                            <!-- Resumo Financeiro -->
                            <div class="card mb-3 border-warning">
                                <div class="card-header bg-warning bg-opacity-10">
                                    <h6 class="mb-0"><i class="fas fa-calculator me-2"></i>Resumo Financeiro</h6>
                                </div>
                                <div class="card-body">
                                    <div class="row text-center">
                                        <div class="col-md-4">
                                            <div class="p-3 bg-success bg-opacity-10 rounded h-100">
                                                <div class="text-muted small">Menor Cotação</div>
                                                <div class="fs-4 fw-bold text-success">R$ ${formatCurrency(lowestQuotation)}</div>
                                                ${lowestSupplierName ? `<div class="small text-success mt-1"><i class="fas fa-building me-1"></i>${escapeHtml(lowestSupplierName)}</div>` : '<div class="small text-muted mt-1">-</div>'}
                                            </div>
                                        </div>
                                        <div class="col-md-4">
                                            <div class="p-3 bg-danger bg-opacity-10 rounded h-100">
                                                <div class="text-muted small">Maior Cotação</div>
                                                <div class="fs-4 fw-bold text-danger">R$ ${formatCurrency(highestQuotation)}</div>
                                                ${highestSupplierName ? `<div class="small text-danger mt-1"><i class="fas fa-building me-1"></i>${escapeHtml(highestSupplierName)}</div>` : '<div class="small text-muted mt-1">-</div>'}
                                            </div>
                                        </div>
                                        <div class="col-md-4">
                                            <div class="p-3 bg-info bg-opacity-10 rounded h-100">
                                                <div class="text-muted small">Economia Potencial</div>
                                                <div class="fs-4 fw-bold text-info">R$ ${formatCurrency(potentialSavings)}</div>
                                                ${potentialSavings > 0 ? `<div class="small text-info mt-1"><i class="fas fa-percentage me-1"></i>${((potentialSavings / highestQuotation) * 100).toFixed(1)}% de economia</div>` : '<div class="small text-muted mt-1">-</div>'}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <!-- Histórico de Aprovações -->
                            <div class="card mb-3">
                                <div class="card-header bg-secondary bg-opacity-10">
                                    <h6 class="mb-0"><i class="fas fa-history me-2"></i>Histórico de Aprovações</h6>
                                </div>
                                <div class="card-body">
                                    ${approvalsHtml}
                                </div>
                            </div>

                            <!-- Observações do Aprovador -->
                            <div class="card border-primary">
                                <div class="card-header bg-primary bg-opacity-10">
                                    <h6 class="mb-0"><i class="fas fa-comment-dots me-2"></i>Suas Observações</h6>
                                </div>
                                <div class="card-body">
                                    <textarea class="form-control" id="level4-comments" rows="3" placeholder="Insira suas observações ou justificativa para a decisão..."></textarea>
                                </div>
                            </div>
                        </div>
                        <div class="modal-footer bg-light">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                                <i class="fas fa-times me-1"></i>Cancelar
                            </button>
                            <button type="button" class="btn btn-warning" onclick="submitLevel4Action('mais_informacoes')">
                                <i class="fas fa-question-circle me-1"></i>Solicitar Mais Informações
                            </button>
                            <button type="button" class="btn btn-danger" onclick="submitLevel4Action('rejeitada')">
                                <i class="fas fa-times-circle me-1"></i>Rejeitar
                            </button>
                            <button type="button" class="btn btn-success btn-lg" onclick="submitLevel4Action('aprovada')">
                                <i class="fas fa-check-circle me-1"></i>Aprovar Compra
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', modalHtml);
        const modal = new bootstrap.Modal(document.getElementById('level4EvaluationModal'));
        modal.show();

    } catch (error) {
        console.error('Erro ao abrir modal de avaliação:', error);
        showError('Erro ao carregar dados da solicitação');
    }
}

async function submitLevel4Action(action) {
    const token = localStorage.getItem('token');
    if (!token) return;

    const solicitationId = document.getElementById('level4-solicitation-id').value;
    let comments = document.getElementById('level4-comments').value;
    const selectedQuotationInput = document.querySelector('input[name="selectedQuotation"]:checked');
    const selectedQuotationId = selectedQuotationInput ? parseInt(selectedQuotationInput.value) : null;

    if (action === 'rejeitada') {
        if (!comments.trim()) {
            showWarning('Por favor, informe o motivo da rejeição');
            return;
        }
        if (!confirm('Tem certeza que deseja REJEITAR esta solicitação? Todos os envolvidos serão notificados.')) {
            return;
        }
    }

    if (action === 'mais_informacoes') {
        const moreInfoReason = prompt('Quais informações adicionais são necessárias?\n\nDescreva detalhadamente o que precisa ser esclarecido:');
        if (!moreInfoReason || !moreInfoReason.trim()) {
            showWarning('Você precisa informar quais informações são necessárias');
            return;
        }
        comments = moreInfoReason.trim();
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/purchasing-manager/${solicitationId}/action`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                action: action,
                comments: comments,
                selected_quotation_id: selectedQuotationId
            })
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao processar ação');
        }

        const result = await response.json();
        
        const modal = bootstrap.Modal.getInstance(document.getElementById('level4EvaluationModal'));
        if (modal) modal.hide();

        const actionMessages = {
            'aprovada': 'Solicitação aprovada com sucesso! Enviada para o Financeiro.',
            'rejeitada': 'Solicitação REJEITADA. Todos os envolvidos foram notificados.',
            'mais_informacoes': 'Solicitação devolvida para o Gestor (Nível 2) para complementação de informações.'
        };

        showSuccess(actionMessages[action] || 'Ação realizada com sucesso!');

        await loadPurchasingManagerView();

    } catch (error) {
        console.error('Erro ao processar ação:', error);
        showError(error.message);
    }
}

function filterLevel4Table(filter) {
    console.log('Filtrar por:', filter);
    showInfo(`Filtrando por: ${filter}`);
}

function changePeriod(period) {
    loadPurchasingManagerStats(period);
}

// Expor funções do Level 4 no escopo global para onclick handlers
window.showLevel4EvaluationModal = showLevel4EvaluationModal;
window.submitLevel4Action = submitLevel4Action;

function highlightSelectedSupplier(itemIdx, selectedSupIdx, totalSuppliers) {
    for (let i = 0; i < totalSuppliers; i++) {
        const row = document.getElementById(`row-item-${itemIdx}-sup-${i}`);
        if (row) {
            if (i === selectedSupIdx) {
                row.classList.add('table-success');
            } else {
                row.classList.remove('table-success');
            }
        }
    }
}
window.highlightSelectedSupplier = highlightSelectedSupplier;
window.filterLevel4Table = filterLevel4Table;
window.changePeriod = changePeriod;

// ===========================
// ROTEAMENTO DE CATEGORIAS
// ===========================
async function loadCategoryRoutings() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/category-routing`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) throw new Error('Erro ao carregar roteamentos');

        const routings = await response.json();
        renderCategoryRoutings(routings);
    } catch (error) {
        console.error('Erro ao carregar roteamentos:', error);
        const table = document.getElementById('category-routing-table');
        if (table) {
            table.innerHTML = '<tr><td colspan="5" class="text-center text-danger">Erro ao carregar dados</td></tr>';
        }
    }
}

function renderCategoryRoutings(routings) {
    const table = document.getElementById('category-routing-table');
    if (!table) return;

    if (!routings || routings.length === 0) {
        table.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Nenhum roteamento configurado</td></tr>';
        return;
    }

    table.innerHTML = routings.map(r => `
        <tr>
            <td>${r.id}</td>
            <td>${escapeHtml(r.category_name || 'N/A')}</td>
            <td>${escapeHtml(r.department_name || 'N/A')}</td>
            <td>${formatDate(r.created_at)}</td>
            <td>
                <button class="btn btn-sm btn-warning" onclick="editCategoryRouting(${r.id})" title="Editar">
                    <i class="fas fa-edit"></i>
                </button>
                <button class="btn btn-sm btn-danger" onclick="deleteCategoryRouting(${r.id})" title="Excluir">
                    <i class="fas fa-trash"></i>
                </button>
            </td>
        </tr>
    `).join('');
}

async function showCategoryRoutingModal(routingId = null, preselectedCategoryId = null) {
    const token = localStorage.getItem('token');
    if (!token) return;

    document.getElementById('routing-id').value = routingId || '';
    document.getElementById('categoryRoutingModalTitle').textContent = routingId ? 'Editar Roteamento' : 'Configurar Departamento Responsável';

    try {
        const [categoriesRes, departmentsRes] = await Promise.all([
            fetch(`${API_BASE_URL}/api/categories`, { headers: { 'Authorization': `Bearer ${token}` } }),
            fetch(`${API_BASE_URL}/api/departments`, { headers: { 'Authorization': `Bearer ${token}` } })
        ]);

        if (!categoriesRes.ok || !departmentsRes.ok) throw new Error('Erro ao carregar dados');

        const categories = await categoriesRes.json();
        const departments = await departmentsRes.json();

        const categorySelect = document.getElementById('routing-category');
        const departmentSelect = document.getElementById('routing-department');

        categorySelect.innerHTML = '<option value="">Selecione uma categoria...</option>' +
            categories.filter(c => c.is_active).map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('');

        departmentSelect.innerHTML = '<option value="">Selecione um departamento...</option>' +
            departments.filter(d => d.is_active).map(d => `<option value="${d.id}">${escapeHtml(d.name)}</option>`).join('');

        if (routingId) {
            const routingRes = await fetch(`${API_BASE_URL}/api/category-routing/${routingId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (routingRes.ok) {
                const routing = await routingRes.json();
                categorySelect.value = routing.category_id;
                departmentSelect.value = routing.department_id;
            }
        } else if (preselectedCategoryId) {
            categorySelect.value = preselectedCategoryId;
            
            const categoriesAllRes = await fetch(`${API_BASE_URL}/api/categories/all`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (categoriesAllRes.ok) {
                const allCategories = await categoriesAllRes.json();
                const selectedCategory = allCategories.find(c => c.id === preselectedCategoryId);
                if (selectedCategory && selectedCategory.department_id) {
                    departmentSelect.value = selectedCategory.department_id;
                }
            }
        }

        const modal = new bootstrap.Modal(document.getElementById('categoryRoutingModal'));
        modal.show();
    } catch (error) {
        console.error('Erro ao preparar modal:', error);
        showError('Erro ao carregar dados para o formulário');
    }
}

async function editCategoryRouting(routingId) {
    await showCategoryRoutingModal(routingId);
}

async function saveCategoryRouting() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const routingId = document.getElementById('routing-id').value;
    const categoryId = document.getElementById('routing-category').value;
    const departmentId = document.getElementById('routing-department').value;

    if (!categoryId || !departmentId) {
        showWarning('Selecione uma categoria e um departamento');
        return;
    }

    try {
        const method = routingId ? 'PUT' : 'POST';
        const url = routingId 
            ? `${API_BASE_URL}/api/category-routing/${routingId}`
            : `${API_BASE_URL}/api/category-routing`;

        const response = await fetch(url, {
            method,
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                category_id: parseInt(categoryId),
                department_id: parseInt(departmentId)
            })
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao salvar roteamento');
        }

        const modal = bootstrap.Modal.getInstance(document.getElementById('categoryRoutingModal'));
        if (modal) modal.hide();

        showSuccess(routingId ? 'Departamento atualizado com sucesso!' : 'Departamento configurado com sucesso!');
        await loadCategoryRoutings();
        await loadCategories();
    } catch (error) {
        console.error('Erro ao salvar roteamento:', error);
        showError(error.message);
    }
}

async function deleteCategoryRouting(routingId) {
    if (!confirm('Deseja realmente excluir este roteamento?')) return;

    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/category-routing/${routingId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao excluir roteamento');
        }

        showSuccess('Roteamento excluído com sucesso!');
        await loadCategoryRoutings();
        await loadCategories();
    } catch (error) {
        console.error('Erro ao excluir roteamento:', error);
        showError(error.message);
    }
}

// ===========================
// COMPROVANTES DE PAGAMENTO
// ===========================
let currentSolicitationIdForReceipts = null;

async function loadPaymentReceipts(solicitationId) {
    currentSolicitationIdForReceipts = solicitationId;
    const token = localStorage.getItem('token');
    if (!token) return;

    const container = document.getElementById('payment-receipts-list');
    if (!container) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}/payment-receipts`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            if (response.status === 404) {
                container.innerHTML = '<p class="text-muted">Nenhum comprovante de pagamento cadastrado.</p>';
                return;
            }
            throw new Error('Erro ao carregar comprovantes');
        }

        const receipts = await response.json();
        renderPaymentReceipts(receipts);
    } catch (error) {
        console.error('Erro ao carregar comprovantes:', error);
        container.innerHTML = '<p class="text-danger">Erro ao carregar comprovantes.</p>';
    }
}

function renderPaymentReceipts(receipts) {
    const container = document.getElementById('payment-receipts-list');
    if (!container) return;

    if (!receipts || receipts.length === 0) {
        container.innerHTML = '<p class="text-muted">Nenhum comprovante de pagamento cadastrado.</p>';
        return;
    }

    const paymentMethodLabels = {
        'pix': 'PIX',
        'transferencia': 'Transferência Bancária',
        'boleto': 'Boleto',
        'cartao': 'Cartão de Crédito',
        'cheque': 'Cheque',
        'dinheiro': 'Dinheiro',
        'outro': 'Outro'
    };

    container.innerHTML = receipts.map(r => `
        <div class="card mb-2">
            <div class="card-body py-2">
                <div class="d-flex justify-content-between align-items-center">
                    <div>
                        <strong><i class="fas fa-receipt me-2"></i>${escapeHtml(r.transaction_number || 'Sem número')}</strong>
                        <span class="badge bg-info ms-2">${paymentMethodLabels[r.payment_method] || r.payment_method || 'N/A'}</span>
                    </div>
                    <div>
                        <span class="text-success fw-bold">R$ ${formatCurrency(r.amount)}</span>
                    </div>
                </div>
                <div class="row mt-2">
                    <div class="col-md-4">
                        <small class="text-muted"><i class="fas fa-calendar me-1"></i>Data: ${formatDate(r.payment_date)}</small>
                    </div>
                    <div class="col-md-4">
                        <small class="text-muted"><i class="fas fa-user me-1"></i>${escapeHtml(r.uploaded_by_name || 'N/A')}</small>
                    </div>
                    <div class="col-md-4 text-end">
                        ${r.file_path ? `<a href="${r.file_path}" target="_blank" class="btn btn-sm btn-outline-primary me-1"><i class="fas fa-download"></i></a>` : ''}
                        <button class="btn btn-sm btn-outline-danger" onclick="deletePaymentReceipt(${r.id})">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
                ${r.notes ? `<small class="text-muted d-block mt-1"><i class="fas fa-sticky-note me-1"></i>${escapeHtml(r.notes)}</small>` : ''}
            </div>
        </div>
    `).join('');
}

async function uploadPaymentReceipt() {
    const token = localStorage.getItem('token');
    if (!token || !currentSolicitationIdForReceipts) return;

    const fileInput = document.getElementById('receipt-file');
    const paymentDate = document.getElementById('receipt-payment-date').value;
    const amount = document.getElementById('receipt-amount').value;
    const transactionNumber = document.getElementById('receipt-transaction-number').value;
    const paymentMethod = document.getElementById('receipt-payment-method').value;
    const notes = document.getElementById('receipt-notes').value;

    if (!fileInput.files || !fileInput.files[0]) {
        showWarning('Selecione um arquivo (PDF ou imagem)');
        return;
    }

    const file = fileInput.files[0];
    if (file.size > 10 * 1024 * 1024) {
        showWarning('Arquivo muito grande. Máximo 10MB');
        return;
    }

    try {
        const formData = new FormData();
        formData.append('file', file);
        if (paymentDate) formData.append('payment_date', paymentDate);
        if (amount) formData.append('payment_amount', parseFloat(amount));
        if (transactionNumber) formData.append('transaction_number', transactionNumber);
        if (paymentMethod) formData.append('payment_method', paymentMethod);
        if (notes) formData.append('notes', notes);

        const response = await fetch(`${API_BASE_URL}/api/solicitations/${currentSolicitationIdForReceipts}/payment-receipts`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`
            },
            body: formData
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao enviar comprovante');
        }

        document.getElementById('receipt-file').value = '';
        document.getElementById('receipt-payment-date').value = '';
        document.getElementById('receipt-amount').value = '';
        document.getElementById('receipt-transaction-number').value = '';
        document.getElementById('receipt-payment-method').value = '';
        document.getElementById('receipt-notes').value = '';

        showSuccess('Comprovante enviado com sucesso!');
        await loadPaymentReceipts(currentSolicitationIdForReceipts);
    } catch (error) {
        console.error('Erro ao enviar comprovante:', error);
        showError(error.message);
    }
}

async function deletePaymentReceipt(receiptId) {
    if (!confirm('Deseja realmente excluir este comprovante?')) return;

    const token = localStorage.getItem('token');
    if (!token || !currentSolicitationIdForReceipts) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${currentSolicitationIdForReceipts}/payment-receipts/${receiptId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao excluir comprovante');
        }

        showSuccess('Comprovante excluído com sucesso!');
        await loadPaymentReceipts(currentSolicitationIdForReceipts);
    } catch (error) {
        console.error('Erro ao excluir comprovante:', error);
        showError(error.message);
    }
}

async function loadPaymentDocuments(solicitationId) {
    const token = localStorage.getItem('token');
    if (!token) return;

    const container = document.getElementById('payment-documents-list');
    const section = document.getElementById('detail-payment-documents-section');
    if (!container || !section) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}/attachments`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            section.style.display = 'none';
            return;
        }

        const attachments = await response.json();
        const paymentDocs = attachments.filter(a => a.file_type === 'payment_document');

        if (paymentDocs.length === 0) {
            section.style.display = 'none';
            return;
        }

        section.style.display = 'block';
        container.innerHTML = paymentDocs.map(doc => {
            const isImage = doc.file_name && /\.(jpg|jpeg|png|gif)$/i.test(doc.file_name);
            const isPdf = doc.file_name && /\.pdf$/i.test(doc.file_name);
            const iconClass = isPdf ? 'fa-file-pdf text-danger' : (isImage ? 'fa-file-image text-success' : 'fa-file text-secondary');
            
            return `
            <div class="card mb-2">
                <div class="card-body py-2">
                    <div class="d-flex justify-content-between align-items-center">
                        <div>
                            <i class="fas ${iconClass} me-2 fa-lg"></i>
                            <strong>${escapeHtml(doc.file_name || 'Documento')}</strong>
                            <span class="badge bg-info ms-2">Confirmação de Pagamento</span>
                        </div>
                        <div>
                            <small class="text-muted me-2">${formatDate(doc.created_at)}</small>
                            <button class="btn btn-sm btn-outline-primary" onclick="downloadPaymentDocument(${doc.id}, '${escapeHtml(doc.file_name || 'documento')}')" title="Baixar">
                                <i class="fas fa-download"></i> Baixar
                            </button>
                            ${isImage ? `
                            <button class="btn btn-sm btn-outline-secondary ms-1" onclick="viewPaymentDocument(${doc.id})" title="Visualizar">
                                <i class="fas fa-eye"></i>
                            </button>` : ''}
                        </div>
                    </div>
                    ${doc.description ? `<small class="text-muted d-block mt-1"><i class="fas fa-info-circle me-1"></i>${escapeHtml(doc.description)}</small>` : ''}
                </div>
            </div>
        `}).join('');
    } catch (error) {
        console.error('Erro ao carregar documentos de pagamento:', error);
        section.style.display = 'none';
    }
}

async function downloadPaymentDocument(attachmentId, fileName) {
    const token = localStorage.getItem('token');
    if (!token) {
        showError('Não autenticado');
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/attachments/${attachmentId}/download`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            throw new Error('Erro ao baixar arquivo');
        }

        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName || 'documento';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        
        setTimeout(() => {
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
        }, 100);
        
    } catch (error) {
        console.error('Erro ao baixar:', error);
        showError('Erro ao baixar o documento');
    }
}

async function viewPaymentDocument(attachmentId) {
    const token = localStorage.getItem('token');
    if (!token) {
        showError('Não autenticado');
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/attachments/${attachmentId}/download`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            throw new Error('Erro ao carregar arquivo');
        }

        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        
        const viewerWindow = window.open('', '_blank');
        if (viewerWindow) {
            if (blob.type.startsWith('image/')) {
                viewerWindow.document.write(`
                    <!DOCTYPE html>
                    <html>
                    <head><title>Visualizar Documento</title></head>
                    <body style="margin:0;display:flex;justify-content:center;align-items:center;min-height:100vh;background:#333;">
                        <img src="${url}" style="max-width:100%;max-height:100vh;" />
                    </body>
                    </html>
                `);
            } else if (blob.type === 'application/pdf') {
                viewerWindow.location.href = url;
            } else {
                viewerWindow.location.href = url;
            }
        } else {
            showWarning('Popup bloqueado. Por favor, permita popups para visualizar o documento.');
        }
    } catch (error) {
        console.error('Erro ao visualizar:', error);
        showError('Erro ao visualizar o documento');
    }
}

window.downloadPaymentDocument = downloadPaymentDocument;
window.viewPaymentDocument = viewPaymentDocument;

// Funções genéricas para visualizar e baixar anexos
async function viewAttachment(attachmentId, fileName) {
    const token = localStorage.getItem('token');
    if (!token) {
        showError('Não autenticado');
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/attachments/${attachmentId}/download`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            throw new Error('Erro ao carregar arquivo');
        }

        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        
        const viewerWindow = window.open('', '_blank');
        if (viewerWindow) {
            if (blob.type.startsWith('image/')) {
                viewerWindow.document.write(`
                    <!DOCTYPE html>
                    <html>
                    <head><title>${escapeHtml(fileName || 'Visualizar Anexo')}</title></head>
                    <body style="margin:0;display:flex;justify-content:center;align-items:center;min-height:100vh;background:#333;">
                        <img src="${url}" style="max-width:100%;max-height:100vh;" />
                    </body>
                    </html>
                `);
            } else if (blob.type === 'application/pdf') {
                viewerWindow.location.href = url;
            } else {
                viewerWindow.location.href = url;
            }
        } else {
            showWarning('Popup bloqueado. Por favor, permita popups para visualizar o arquivo.');
        }
    } catch (error) {
        console.error('Erro ao visualizar anexo:', error);
        showError('Erro ao visualizar o arquivo');
    }
}

async function downloadAttachment(attachmentId, fileName) {
    const token = localStorage.getItem('token');
    if (!token) {
        showError('Não autenticado');
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/attachments/${attachmentId}/download`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            throw new Error('Erro ao baixar arquivo');
        }

        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName || 'anexo';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        
        setTimeout(() => {
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
        }, 100);
        
    } catch (error) {
        console.error('Erro ao baixar anexo:', error);
        showError('Erro ao baixar o arquivo');
    }
}

window.viewAttachment = viewAttachment;
window.downloadAttachment = downloadAttachment;

// ===========================
// COMENTÁRIOS DA SOLICITAÇÃO
// ===========================
let currentSolicitationIdForComments = null;

async function loadSolicitationComments(solicitationId) {
    currentSolicitationIdForComments = solicitationId;
    const token = localStorage.getItem('token');
    if (!token) return;

    const container = document.getElementById('comments-list');
    if (!container) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}/comments`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            if (response.status === 404) {
                container.innerHTML = '<p class="text-muted text-center">Nenhum comentário ainda. Seja o primeiro a comentar!</p>';
                return;
            }
            throw new Error('Erro ao carregar comentários');
        }

        const comments = await response.json();
        renderComments(comments);
    } catch (error) {
        console.error('Erro ao carregar comentários:', error);
        container.innerHTML = '<p class="text-danger">Erro ao carregar comentários.</p>';
    }
}

function renderComments(comments) {
    const container = document.getElementById('comments-list');
    if (!container) return;

    if (!comments || comments.length === 0) {
        container.innerHTML = '<p class="text-muted text-center">Nenhum comentário ainda. Seja o primeiro a comentar!</p>';
        return;
    }

    const topLevelComments = comments.filter(c => !c.parent_id);
    const replies = comments.filter(c => c.parent_id);

    container.innerHTML = topLevelComments.map(comment => {
        const commentReplies = replies.filter(r => r.parent_id === comment.id);
        return renderSingleComment(comment, commentReplies);
    }).join('');
}

function renderSingleComment(comment, replies = []) {
    const repliesHtml = replies.length > 0 
        ? `<div class="ms-4 mt-2 border-start ps-3">
            ${replies.map(r => renderSingleComment(r, [])).join('')}
           </div>`
        : '';

    return `
        <div class="card mb-2" id="comment-${comment.id}">
            <div class="card-body py-2">
                <div class="d-flex justify-content-between align-items-start">
                    <div>
                        <strong>${escapeHtml(comment.user_name || 'Usuário')}</strong>
                        <span class="badge bg-secondary ms-2">${escapeHtml(comment.user_role || '')}</span>
                        <small class="text-muted ms-2">${formatDateTime(comment.created_at)}</small>
                    </div>
                    <div class="btn-group btn-group-sm">
                        <button class="btn btn-outline-primary btn-sm" onclick="replyToComment(${comment.id}, '${escapeHtml(comment.user_name)}')" title="Responder">
                            <i class="fas fa-reply"></i>
                        </button>
                        <button class="btn btn-outline-danger btn-sm" onclick="deleteComment(${comment.id})" title="Excluir">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
                <p class="mb-0 mt-2">${escapeHtml(comment.content)}</p>
            </div>
        </div>
        ${repliesHtml}
    `;
}

function replyToComment(commentId, userName) {
    document.getElementById('reply-to-comment-id').value = commentId;
    const indicator = document.getElementById('reply-indicator');
    indicator.innerHTML = `<i class="fas fa-reply me-1"></i>Respondendo a ${escapeHtml(userName)} <button type="button" class="btn btn-link btn-sm p-0 ms-2" onclick="cancelReply()">Cancelar</button>`;
    indicator.style.display = 'block';
    document.getElementById('new-comment-text').focus();
}

function cancelReply() {
    document.getElementById('reply-to-comment-id').value = '';
    document.getElementById('reply-indicator').style.display = 'none';
}

async function addComment() {
    const token = localStorage.getItem('token');
    if (!token || !currentSolicitationIdForComments) return;

    const content = document.getElementById('new-comment-text').value.trim();
    const parentId = document.getElementById('reply-to-comment-id').value || null;

    if (!content) {
        showWarning('Digite um comentário');
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${currentSolicitationIdForComments}/comments`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                content,
                parent_id: parentId ? parseInt(parentId) : null
            })
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao adicionar comentário');
        }

        document.getElementById('new-comment-text').value = '';
        cancelReply();

        showSuccess('Comentário adicionado com sucesso!');
        await loadSolicitationComments(currentSolicitationIdForComments);
    } catch (error) {
        console.error('Erro ao adicionar comentário:', error);
        showError(error.message);
    }
}

async function deleteComment(commentId) {
    if (!confirm('Deseja realmente excluir este comentário?')) return;

    const token = localStorage.getItem('token');
    if (!token || !currentSolicitationIdForComments) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${currentSolicitationIdForComments}/comments/${commentId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao excluir comentário');
        }

        showSuccess('Comentário excluído com sucesso!');
        await loadSolicitationComments(currentSolicitationIdForComments);
    } catch (error) {
        console.error('Erro ao excluir comentário:', error);
        showError(error.message);
    }
}

function formatDateTime(dateString) {
    if (!dateString) return '';
    const date = new Date(dateString);
    return date.toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// ===========================
// SLA CONFIGURATION
// ===========================
let slaConfigurations = [];

async function loadSLAConfigurations() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/sla-config`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            throw new Error('Erro ao carregar configurações SLA');
        }

        slaConfigurations = await response.json();
        renderSLAConfigurations();
    } catch (error) {
        console.error('Erro ao carregar configurações SLA:', error);
        showError('Erro ao carregar configurações SLA');
    }
}

function renderSLAConfigurations() {
    const tbody = document.getElementById('sla-config-table');
    if (!tbody) return;

    if (slaConfigurations.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Nenhuma configuração SLA encontrada</td></tr>';
        return;
    }

    tbody.innerHTML = slaConfigurations.map(config => `
        <tr>
            <td>${config.id}</td>
            <td>${escapeHtml(config.stage_name)}</td>
            <td>${config.max_hours}h</td>
            <td>${config.warning_hours}h</td>
            <td>${config.critical_hours}h</td>
            <td>
                <span class="badge ${config.is_active ? 'bg-success' : 'bg-secondary'}">
                    ${config.is_active ? 'Ativo' : 'Inativo'}
                </span>
            </td>
            <td>
                <button class="btn btn-sm btn-primary" onclick="showSLAConfigModal(${config.id})" title="Editar">
                    <i class="fas fa-edit"></i>
                </button>
            </td>
        </tr>
    `).join('');
}

function showSLAConfigModal(configId) {
    const config = slaConfigurations.find(c => c.id === configId);
    if (!config) {
        showError('Configuração não encontrada');
        return;
    }

    document.getElementById('sla-config-id').value = config.id;
    document.getElementById('sla-config-stage-name').value = config.stage_name;
    document.getElementById('sla-config-max-hours').value = config.max_hours;
    document.getElementById('sla-config-warning-hours').value = config.warning_hours;
    document.getElementById('sla-config-critical-hours').value = config.critical_hours;
    document.getElementById('sla-config-active').checked = config.is_active;

    const modal = new bootstrap.Modal(document.getElementById('slaConfigModal'));
    modal.show();
}

async function saveSLAConfiguration() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const configId = document.getElementById('sla-config-id').value;
    const maxHours = parseFloat(document.getElementById('sla-config-max-hours').value);
    const warningHours = parseFloat(document.getElementById('sla-config-warning-hours').value);
    const criticalHours = parseFloat(document.getElementById('sla-config-critical-hours').value);
    const isActive = document.getElementById('sla-config-active').checked;

    if (warningHours >= criticalHours) {
        showWarning('Horas de aviso deve ser menor que horas crítico');
        return;
    }

    if (criticalHours >= maxHours) {
        showWarning('Horas crítico deve ser menor que horas máximas');
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/sla-config/${configId}`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                max_hours: maxHours,
                warning_hours: warningHours,
                critical_hours: criticalHours,
                is_active: isActive
            })
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao salvar configuração SLA');
        }

        showSuccess('Configuração SLA atualizada com sucesso!');
        bootstrap.Modal.getInstance(document.getElementById('slaConfigModal')).hide();
        await loadSLAConfigurations();
    } catch (error) {
        console.error('Erro ao salvar configuração SLA:', error);
        showError(error.message);
    }
}

// ===========================
// SLA ALERTS
// ===========================
let slaAlerts = [];

async function loadSLAAlerts() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/sla-alerts`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            throw new Error('Erro ao carregar alertas SLA');
        }

        slaAlerts = await response.json();
        renderSLAAlerts();
        updateSLAAlertBadge();
    } catch (error) {
        console.error('Erro ao carregar alertas SLA:', error);
        const alertsList = document.getElementById('sla-alerts-list');
        if (alertsList) {
            alertsList.innerHTML = '<div class="text-center text-muted p-3">Erro ao carregar alertas</div>';
        }
    }
}

function updateSLAAlertBadge() {
    const badge = document.getElementById('sla-alert-badge');
    if (!badge) return;

    if (slaAlerts.length > 0) {
        badge.textContent = slaAlerts.length > 99 ? '99+' : slaAlerts.length;
        badge.style.display = '';
    } else {
        badge.style.display = 'none';
    }
}

function renderSLAAlerts() {
    const alertsList = document.getElementById('sla-alerts-list');
    if (!alertsList) return;

    if (slaAlerts.length === 0) {
        alertsList.innerHTML = '<div class="text-center text-muted p-3"><i class="fas fa-check-circle me-2"></i>Nenhum alerta pendente</div>';
        return;
    }

    alertsList.innerHTML = slaAlerts.map(alert => {
        const alertTypeLabels = {
            'warning': { label: 'Aviso', class: 'bg-warning text-dark' },
            'critical': { label: 'Crítico', class: 'bg-orange text-white' },
            'breached': { label: 'Violado', class: 'bg-danger text-white' }
        };
        const typeInfo = alertTypeLabels[alert.alert_type] || { label: alert.alert_type, class: 'bg-secondary' };
        
        return `
            <div class="dropdown-item d-flex justify-content-between align-items-start py-2 border-bottom" style="white-space: normal;">
                <div class="flex-grow-1 me-2">
                    <div class="d-flex align-items-center mb-1">
                        <span class="badge ${typeInfo.class} me-2" style="${alert.alert_type === 'critical' ? 'background-color: #f97316 !important;' : ''}">${typeInfo.label}</span>
                        <small class="text-muted">#${alert.solicitation_id}</small>
                    </div>
                    <div class="small fw-semibold">${escapeHtml(alert.solicitation_title)}</div>
                    <small class="text-muted">${formatDateTime(alert.triggered_at)}</small>
                </div>
                <button class="btn btn-sm btn-outline-success" onclick="event.stopPropagation(); acknowledgeAlert(${alert.id})" title="Reconhecer">
                    <i class="fas fa-check"></i>
                </button>
            </div>
        `;
    }).join('');
}

async function acknowledgeAlert(alertId) {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/sla-alerts/${alertId}/acknowledge`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao reconhecer alerta');
        }

        showSuccess('Alerta reconhecido com sucesso!');
        await loadSLAAlerts();
    } catch (error) {
        console.error('Erro ao reconhecer alerta:', error);
        showError(error.message);
    }
}

// ===========================
// SLA STATUS HELPERS
// ===========================
function getSLAStatusBadge(slaStatus) {
    if (!slaStatus || slaStatus.status === 'unknown') {
        return '<span class="badge bg-secondary" title="SLA não configurado">-</span>';
    }

    const statusConfig = {
        'on_track': { 
            class: 'bg-success', 
            label: 'No prazo',
            icon: 'fa-check-circle'
        },
        'warning': { 
            class: 'bg-warning text-dark', 
            label: 'Atenção',
            icon: 'fa-exclamation-circle'
        },
        'critical': { 
            class: 'bg-orange text-white', 
            label: 'Crítico',
            icon: 'fa-exclamation-triangle'
        },
        'breached': { 
            class: 'bg-danger', 
            label: 'Violado',
            icon: 'fa-times-circle'
        }
    };

    const config = statusConfig[slaStatus.status] || statusConfig['on_track'];
    const remainingText = slaStatus.remaining_hours !== null 
        ? `Restam ${slaStatus.remaining_hours.toFixed(1)}h` 
        : '';
    
    const style = slaStatus.status === 'critical' ? 'background-color: #f97316 !important;' : '';
    
    return `
        <span class="badge ${config.class}" style="${style}" title="${remainingText}">
            <i class="fas ${config.icon} me-1"></i>${config.label}
        </span>
    `;
}

function renderSLAProgressBar(slaStatus) {
    if (!slaStatus || slaStatus.status === 'unknown') {
        return '<div class="text-muted small">SLA não configurado para esta etapa</div>';
    }

    const statusColors = {
        'on_track': 'bg-success',
        'warning': 'bg-warning',
        'critical': 'bg-orange',
        'breached': 'bg-danger'
    };

    const progressClass = statusColors[slaStatus.status] || 'bg-success';
    const progressStyle = slaStatus.status === 'critical' ? 'background-color: #f97316 !important;' : '';
    const percentage = Math.min(100, slaStatus.percentage || 0);

    return `
        <div class="sla-status-section mb-3">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="fw-semibold">Etapa: ${escapeHtml(slaStatus.stage_name || '-')}</span>
                ${getSLAStatusBadge(slaStatus)}
            </div>
            <div class="progress" style="height: 20px;">
                <div class="progress-bar ${progressClass}" role="progressbar" style="width: ${percentage}%; ${progressStyle}" aria-valuenow="${percentage}" aria-valuemin="0" aria-valuemax="100">
                    ${percentage.toFixed(1)}%
                </div>
            </div>
            <div class="d-flex justify-content-between mt-2 small text-muted">
                <span><i class="fas fa-hourglass-start me-1"></i>Decorrido: ${(slaStatus.elapsed_hours || 0).toFixed(1)}h</span>
                <span><i class="fas fa-hourglass-end me-1"></i>Restante: ${(slaStatus.remaining_hours || 0).toFixed(1)}h</span>
                <span><i class="fas fa-clock me-1"></i>Máximo: ${slaStatus.max_hours || 0}h</span>
            </div>
        </div>
    `;
}

async function loadSolicitationSLAStatus(solicitationId) {
    const token = localStorage.getItem('token');
    if (!token) return null;

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}/sla-status`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            return null;
        }

        return await response.json();
    } catch (error) {
        console.error('Erro ao carregar status SLA:', error);
        return null;
    }
}

// ===========================
// RELATÓRIOS
// ===========================
let reportData = [];

async function loadReports() {
    const token = localStorage.getItem('token');
    if (!token) return;

    // Carregar departamentos no filtro
    try {
        const deptResponse = await fetch(`${API_BASE_URL}/api/departments`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (deptResponse.ok) {
            const departments = await deptResponse.json();
            const deptSelect = document.getElementById('report-department');
            if (deptSelect) {
                deptSelect.innerHTML = '<option value="">Todos</option>' +
                    departments.map(d => `<option value="${d.id}">${escapeHtml(d.name)}</option>`).join('');
            }
        }
    } catch (error) {
        console.error('Erro ao carregar departamentos:', error);
    }
}

async function generateReportPreview() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const reportType = document.getElementById('report-type')?.value || 'solicitations';
    const status = document.getElementById('report-status')?.value || '';
    const dateStart = document.getElementById('report-date-start')?.value || '';
    const dateEnd = document.getElementById('report-date-end')?.value || '';
    const departmentId = document.getElementById('report-department')?.value || '';

    const tbody = document.getElementById('report-body');
    if (tbody) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center"><div class="spinner-border text-primary" role="status"></div></td></tr>';
    }

    try {
        const params = new URLSearchParams();
        params.append('report_type', reportType);
        if (status) params.append('status', status);
        if (dateStart) params.append('date_start', dateStart);
        if (dateEnd) params.append('date_end', dateEnd);
        if (departmentId) params.append('department_id', departmentId);

        const response = await fetch(`${API_BASE_URL}/api/reports/preview?${params.toString()}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            throw new Error('Erro ao gerar relatório');
        }

        reportData = await response.json();
        renderReportPreview(reportData, reportType);
    } catch (error) {
        console.error('Erro ao gerar relatório:', error);
        if (tbody) {
            tbody.innerHTML = '<tr><td colspan="7" class="text-center text-danger">Erro ao gerar relatório</td></tr>';
        }
        showError('Erro ao gerar relatório: ' + error.message);
    }
}
window.generateReportPreview = generateReportPreview;

function renderReportPreview(data, reportType) {
    const tbody = document.getElementById('report-body');
    const countEl = document.getElementById('report-count');
    
    if (countEl) {
        countEl.textContent = `${data.length} registros`;
    }

    if (!tbody) return;

    if (data.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4">Nenhum registro encontrado com os filtros selecionados</td></tr>';
        return;
    }

    if (reportType === 'solicitations') {
        tbody.innerHTML = data.map(item => `
            <tr>
                <td>${item.id}</td>
                <td>${escapeHtml(item.title || '-')}</td>
                <td>${escapeHtml(item.requester_name || '-')}</td>
                <td>${escapeHtml(item.department_name || '-')}</td>
                <td><span class="badge bg-${getStatusColor(item.status)}">${getStatusLabel(item.status)}</span></td>
                <td>R$ ${formatCurrency(item.total_value || 0)}</td>
                <td>${formatDate(item.created_at)}</td>
            </tr>
        `).join('');
    } else if (reportType === 'approvals') {
        tbody.innerHTML = data.map(item => `
            <tr>
                <td>${item.id}</td>
                <td>#${item.solicitation_id} - ${escapeHtml(item.solicitation_title || '-')}</td>
                <td>${escapeHtml(item.approver_name || '-')}</td>
                <td>Nível ${item.approval_level}</td>
                <td><span class="badge bg-${item.action === 'aprovada' ? 'success' : item.action === 'rejeitada' ? 'danger' : 'warning'}">${item.action}</span></td>
                <td>R$ ${formatCurrency(item.approved_value || 0)}</td>
                <td>${formatDate(item.created_at)}</td>
            </tr>
        `).join('');
    } else if (reportType === 'financial') {
        tbody.innerHTML = data.map(item => `
            <tr>
                <td>${item.id}</td>
                <td>${escapeHtml(item.title || '-')}</td>
                <td>${escapeHtml(item.requester_name || '-')}</td>
                <td>${escapeHtml(item.department_name || '-')}</td>
                <td>${item.scheduled_release_date ? formatDate(item.scheduled_release_date) : 'Não agendado'}</td>
                <td>R$ ${formatCurrency(item.final_approved_value || 0)}</td>
                <td>${formatDate(item.created_at)}</td>
            </tr>
        `).join('');
    } else if (reportType === 'suppliers') {
        tbody.innerHTML = data.map(item => `
            <tr>
                <td>${item.id}</td>
                <td>${escapeHtml(item.name || '-')}</td>
                <td>${escapeHtml(item.cnpj || '-')}</td>
                <td>${escapeHtml(item.contact_email || '-')}</td>
                <td>${escapeHtml(item.contact_phone || '-')}</td>
                <td>${item.quotations_count || 0} cotações</td>
                <td><span class="badge bg-${item.is_active ? 'success' : 'secondary'}">${item.is_active ? 'Ativo' : 'Inativo'}</span></td>
            </tr>
        `).join('');
    }
}

async function exportReport(format) {
    const token = localStorage.getItem('token');
    if (!token) return;

    const reportType = document.getElementById('report-type')?.value || 'solicitations';
    const status = document.getElementById('report-status')?.value || '';
    const dateStart = document.getElementById('report-date-start')?.value || '';
    const dateEnd = document.getElementById('report-date-end')?.value || '';
    const departmentId = document.getElementById('report-department')?.value || '';

    try {
        const params = new URLSearchParams();
        params.append('report_type', reportType);
        params.append('format', format);
        if (status) params.append('status', status);
        if (dateStart) params.append('date_start', dateStart);
        if (dateEnd) params.append('date_end', dateEnd);
        if (departmentId) params.append('department_id', departmentId);

        showSuccess(`Gerando ${format.toUpperCase()}...`);

        const response = await fetch(`${API_BASE_URL}/api/reports/export?${params.toString()}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            throw new Error('Erro ao exportar relatório');
        }

        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        
        const reportTypeLabels = {
            'solicitations': 'Solicitacoes',
            'approvals': 'Aprovacoes',
            'financial': 'Financeiro',
            'suppliers': 'Fornecedores'
        };
        
        const dateStr = new Date().toISOString().split('T')[0];
        a.download = `Relatorio_${reportTypeLabels[reportType] || 'Dados'}_${dateStr}.${format === 'excel' ? 'xlsx' : 'pdf'}`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);

        showSuccess(`Relatório ${format.toUpperCase()} gerado com sucesso!`);
    } catch (error) {
        console.error('Erro ao exportar relatório:', error);
        showError('Erro ao exportar relatório: ' + error.message);
    }
}
window.exportReport = exportReport;

function getStatusLabel(status) {
    const labels = {
        'pendente': 'Pendente',
        'em_analise': 'Em Análise',
        'aprovada': 'Aprovada',
        'em_financeiro': 'Aguardando Agendamento',
        'rejeitada': 'Rejeitada',
        'concluida': 'Concluída'
    };
    return labels[status] || status;
}

// ===========================
// POOL DE TAREFAS (Níveis 2 e 3)
// ===========================
let taskPoolData = [];
let taskPoolFilter = 'all';

async function loadTaskPool() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const tbody = document.getElementById('task-pool-table');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="6" class="text-center"><div class="spinner-border text-primary" role="status"></div></td></tr>';

    try {
        const response = await fetch(`${API_BASE_URL}/api/task-pool`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            throw new Error('Erro ao carregar pool de tarefas');
        }

        taskPoolData = await response.json();
        loadTaskPoolStats();
        renderTaskPool(taskPoolData);
    } catch (error) {
        console.error('Erro ao carregar pool de tarefas:', error);
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-danger">Erro ao carregar tarefas</td></tr>';
    }
}

async function loadTaskPoolStats() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/task-pool/stats`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            console.error('Erro ao carregar estatísticas do pool');
            return;
        }

        const stats = await response.json();
        
        const availableEl = document.getElementById('task-pool-available-count');
        const myCountEl = document.getElementById('task-pool-my-count');
        const urgentEl = document.getElementById('task-pool-urgent-count');
        
        if (availableEl) availableEl.textContent = stats.available || 0;
        if (myCountEl) myCountEl.textContent = stats.my_tasks || 0;
        if (urgentEl) urgentEl.textContent = stats.urgent || 0;
    } catch (error) {
        console.error('Erro ao carregar estatísticas do pool:', error);
    }
}

async function loadMyTasks() {
    const token = localStorage.getItem('token');
    if (!token) return [];

    try {
        const response = await fetch(`${API_BASE_URL}/api/task-pool/my-tasks`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            throw new Error('Erro ao carregar minhas tarefas');
        }

        return await response.json();
    } catch (error) {
        console.error('Erro ao carregar minhas tarefas:', error);
        return [];
    }
}

function renderTaskPool(tasks) {
    const tbody = document.getElementById('task-pool-table');
    if (!tbody) return;

    let filteredTasks = tasks;
    
    if (taskPoolFilter === 'available') {
        filteredTasks = tasks.filter(t => t.status === 'available' || t.status === 'disponivel');
    } else if (taskPoolFilter === 'my-tasks') {
        filteredTasks = tasks.filter(t => t.is_mine === true);
    }

    if (!filteredTasks || filteredTasks.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="text-center text-muted">
                    <i class="fas fa-tasks fa-3x mb-2"></i>
                    <p>Nenhuma tarefa encontrada</p>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = filteredTasks.map(task => {
        const priorityBadge = getPriorityBadgeTaskPool(task.priority);
        const statusBadge = getStatusBadgeTaskPool(task.status, task.is_mine);
        const assignedTo = task.assigned_to_name ? escapeHtml(task.assigned_to_name) : '<span class="text-muted">-</span>';
        
        let actionButtons = '';
        if (task.status === 'available' || task.status === 'disponivel') {
            actionButtons = `
                <button class="btn btn-sm btn-success" onclick="claimTask(${task.id})" title="Pegar Tarefa">
                    <i class="fas fa-hand-paper"></i> Pegar
                </button>
            `;
        } else if (task.is_mine) {
            actionButtons = `
                <button class="btn btn-sm btn-warning" onclick="releaseTask(${task.id})" title="Devolver Tarefa">
                    <i class="fas fa-undo"></i> Devolver
                </button>
                <button class="btn btn-sm btn-success" onclick="completeTask(${task.id})" title="Concluir Tarefa">
                    <i class="fas fa-check"></i>
                </button>
            `;
        }
        
        actionButtons += `
            <button class="btn btn-sm btn-info" onclick="viewSolicitationDetails(${task.solicitation_id})" title="Ver Detalhes">
                <i class="fas fa-eye"></i> Ver
            </button>
        `;

        return `
            <tr>
                <td>${task.id}</td>
                <td>
                    <div class="fw-bold">${escapeHtml(task.solicitation_title || 'N/A')}</div>
                    <small class="text-muted">#${task.solicitation_id}</small>
                </td>
                <td class="d-none d-md-table-cell">${priorityBadge}</td>
                <td>${statusBadge}</td>
                <td class="d-none d-md-table-cell">${assignedTo}</td>
                <td>
                    <div class="btn-group btn-group-sm">
                        ${actionButtons}
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

function getPriorityBadgeTaskPool(priority) {
    const priorityLower = (priority || 'normal').toLowerCase();
    if (priorityLower === 'urgente' || priorityLower === 'urgent') {
        return '<span class="badge bg-danger">Urgente</span>';
    } else if (priorityLower === 'alta' || priorityLower === 'high') {
        return '<span class="badge bg-warning text-dark">Alta</span>';
    }
    return '<span class="badge bg-secondary">Normal</span>';
}

function getStatusBadgeTaskPool(status, isMine) {
    if (isMine) {
        return '<span class="badge bg-primary">Minha Tarefa</span>';
    }
    const statusLower = (status || '').toLowerCase();
    if (statusLower === 'available' || statusLower === 'disponivel') {
        return '<span class="badge bg-success">Disponível</span>';
    } else if (statusLower === 'assigned' || statusLower === 'atribuida') {
        return '<span class="badge bg-primary">Atribuída</span>';
    }
    return '<span class="badge bg-secondary">' + escapeHtml(status) + '</span>';
}

function filterTaskPool(filter, event) {
    if (event) {
        event.preventDefault();
        document.querySelectorAll('#task-pool-tabs .nav-link').forEach(link => {
            link.classList.remove('active');
        });
        event.target.classList.add('active');
    }
    
    taskPoolFilter = filter;
    renderTaskPool(taskPoolData);
}

function searchTaskPool() {
    const searchTerm = document.getElementById('search-task-pool')?.value.toLowerCase() || '';
    
    if (!searchTerm) {
        renderTaskPool(taskPoolData);
        return;
    }
    
    const filtered = taskPoolData.filter(task => {
        const title = (task.solicitation_title || '').toLowerCase();
        const id = String(task.id);
        const solId = String(task.solicitation_id);
        const assignedTo = (task.assigned_to_name || '').toLowerCase();
        
        return title.includes(searchTerm) || id.includes(searchTerm) || 
               solId.includes(searchTerm) || assignedTo.includes(searchTerm);
    });
    
    renderTaskPool(filtered);
}

async function claimTask(taskId) {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/task-pool/${taskId}/claim`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });

        if (!response.ok) {
            const error = await response.json().catch(() => ({ detail: 'Erro desconhecido' }));
            throw new Error(error.detail || 'Erro ao pegar tarefa');
        }

        showSuccess('Tarefa atribuída a você com sucesso!');
        await loadTaskPool();
    } catch (error) {
        console.error('Erro ao pegar tarefa:', error);
        showError('Erro ao pegar tarefa: ' + error.message);
    }
}

async function releaseTask(taskId) {
    const token = localStorage.getItem('token');
    if (!token) return;

    if (!confirm('Tem certeza que deseja devolver esta tarefa ao pool?')) {
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/task-pool/${taskId}/release`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });

        if (!response.ok) {
            const error = await response.json().catch(() => ({ detail: 'Erro desconhecido' }));
            throw new Error(error.detail || 'Erro ao devolver tarefa');
        }

        showSuccess('Tarefa devolvida ao pool com sucesso!');
        await loadTaskPool();
    } catch (error) {
        console.error('Erro ao devolver tarefa:', error);
        showError('Erro ao devolver tarefa: ' + error.message);
    }
}

async function completeTask(taskId) {
    const token = localStorage.getItem('token');
    if (!token) return;

    if (!confirm('Tem certeza que deseja marcar esta tarefa como concluída?')) {
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/task-pool/${taskId}/complete`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });

        if (!response.ok) {
            const error = await response.json().catch(() => ({ detail: 'Erro desconhecido' }));
            throw new Error(error.detail || 'Erro ao concluir tarefa');
        }

        showSuccess('Tarefa concluída com sucesso!');
        await loadTaskPool();
    } catch (error) {
        console.error('Erro ao concluir tarefa:', error);
        showError('Erro ao concluir tarefa: ' + error.message);
    }
}

function showTaskPool() {
    showView('task-pool');
}

async function loadMyTasksWidget() {
    const token = localStorage.getItem('token');
    if (!token) return;

    const countEl = document.getElementById('dashboard-my-tasks-count');
    const listEl = document.getElementById('dashboard-my-tasks-list');
    
    if (!listEl) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/task-pool/my-tasks`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            throw new Error('Erro ao carregar minhas tarefas');
        }

        const tasks = await response.json();
        
        if (countEl) countEl.textContent = tasks.length;
        
        if (!tasks || tasks.length === 0) {
            listEl.innerHTML = '<div class="text-muted"><i class="fas fa-check-circle me-1"></i>Nenhuma tarefa atribuída</div>';
            return;
        }

        const maxTasks = 5;
        const displayTasks = tasks.slice(0, maxTasks);
        
        listEl.innerHTML = displayTasks.map(task => `
            <div class="d-flex justify-content-between align-items-center py-1 border-bottom">
                <div>
                    <a href="#" onclick="viewSolicitationDetails(${task.solicitation_id}); return false;" class="text-decoration-none">
                        <i class="fas fa-file-alt me-1 text-muted"></i>${escapeHtml(task.solicitation_title || 'Solicitação #' + task.solicitation_id)}
                    </a>
                    ${getPriorityBadgeTaskPool(task.priority)}
                </div>
                <button class="btn btn-xs btn-outline-warning" onclick="releaseTask(${task.id})" title="Devolver">
                    <i class="fas fa-undo"></i>
                </button>
            </div>
        `).join('');
        
        if (tasks.length > maxTasks) {
            listEl.innerHTML += `
                <div class="text-center mt-2">
                    <a href="#" onclick="showView('task-pool'); return false;" class="text-primary small">
                        Ver todas as ${tasks.length} tarefas...
                    </a>
                </div>
            `;
        }
    } catch (error) {
        console.error('Erro ao carregar widget de tarefas:', error);
        listEl.innerHTML = '<div class="text-danger small">Erro ao carregar</div>';
    }
}

// ===========================
// INICIALIZAÇÃO
// ===========================
console.log('=== App.js carregado ===');
console.log('submitSchedulePayment disponível:', typeof window.submitSchedulePayment);

document.addEventListener('DOMContentLoaded', async () => {
    console.log('=== DOMContentLoaded ===');
    console.log('submitSchedulePayment no window:', typeof window.submitSchedulePayment);
    
    // Registrar listener no evento shown.bs.modal para garantir que o botão existe
    const scheduleModal = document.getElementById('schedulePaymentModal');
    if (scheduleModal) {
        console.log('Modal de agendamento encontrado, registrando evento shown.bs.modal');
        scheduleModal.addEventListener('shown.bs.modal', function() {
            console.log('=== Modal de agendamento aberto ===');
            const confirmBtn = document.getElementById('schedule-confirm-btn');
            if (confirmBtn) {
                console.log('Botão de confirmar encontrado, adicionando listener');
                // Remover listeners anteriores para evitar duplicação
                confirmBtn.replaceWith(confirmBtn.cloneNode(true));
                const newBtn = document.getElementById('schedule-confirm-btn');
                newBtn.addEventListener('click', function(e) {
                    console.log('=== Botão Confirmar Agendamento CLICADO ===');
                    e.preventDefault();
                    submitSchedulePayment();
                });
            } else {
                console.log('Botão schedule-confirm-btn NÃO encontrado');
            }
        });
    } else {
        console.log('Modal schedulePaymentModal NÃO encontrado no DOM');
    }
    
    const isAuthenticated = await checkAuth();

    if (isAuthenticated) {
        // Carregar e aplicar configurações de interface
        const token = localStorage.getItem('token');
        if (token) {
            try {
                const response = await fetch(`${API_BASE_URL}/api/system-settings`, {
                    headers: {
                        'Authorization': `Bearer ${token}`
                    }
                });

                if (response.ok) {
                    const settings = await response.json();
                    const primaryColor = settings.primary_color || '#6366f1';
                    const secondaryColor = settings.secondary_color || '#8b5cf6';
                    const hideWatermark = false; // Marca d'água sempre visível
                    allowLevel3FinancialAccess = !!settings.allow_level3_financial_access;

                    // Salvar no localStorage
                    localStorage.setItem('primaryColor', primaryColor);
                    localStorage.setItem('secondaryColor', secondaryColor);

                    // Aplicar configurações
                    applyInterfaceSettings(primaryColor, secondaryColor, hideWatermark);
                    if (userPermissions) {
                        updateUIBasedOnPermissions();
                    }
                }
            } catch (error) {
                console.log('Usando configurações padrão do localStorage');
                // Se falhar ao carregar da API, usar localStorage
                const primaryColor = localStorage.getItem('primaryColor') || '#6366f1';
                const secondaryColor = localStorage.getItem('secondaryColor') || '#8b5cf6';
                const hideWatermark = false; // Marca d'água sempre visível
                applyInterfaceSettings(primaryColor, secondaryColor, hideWatermark);
            }
        }

        // Carregar cores salvas no localStorage
        loadSavedThemeColors();

        showView('dashboard');
        console.log('Chamando loadNotifications...');
        loadNotifications();
        loadSLAAlerts();
        setInterval(loadNotifications, 30000);
        setInterval(loadSLAAlerts, 60000);

        try {
            socket = io({
                transports: ['polling', 'websocket'],
                upgrade: true,
                reconnection: true,
                reconnectionDelay: 1000,
                reconnectionAttempts: 5
            });

            socket.on('connect_error', (error) => {
                console.log('Erro de conexão WebSocket (esperado, não afeta funcionalidade):', error.message);
            });
        } catch (error) {
            console.log('WebSocket não disponível, usando polling');
        }
    }
});

// Função auxiliar para carregar cores salvas do tema
function loadSavedThemeColors() {
    const primaryColor = localStorage.getItem('primaryColor') || '#6366f1';
    const secondaryColor = localStorage.getItem('secondaryColor') || '#8b5cf6';
    const hideWatermark = false; // Marca d'água sempre visível
    
    // Remover chave antiga do localStorage para limpar configuração legada
    localStorage.removeItem('hideWatermark');

    applyInterfaceSettings(primaryColor, secondaryColor, hideWatermark);
}

// ===========================
// MANUTENÇÃO DO SISTEMA
// ===========================

async function createBackup() {
    const token = localStorage.getItem('token');
    if (!token) {
        showError('Você precisa estar logado');
        return;
    }

    try {
        showSuccess('Gerando relatório do banco de dados...');
        const response = await fetch(`${API_BASE_URL}/api/maintenance/backup`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao criar backup');
        }

        const result = await response.json();
        
        // Criar modal com estatísticas
        let statsHtml = '<div class="table-responsive"><table class="table table-sm"><tbody>';
        if (result.stats) {
            Object.entries(result.stats).forEach(([key, value]) => {
                const label = key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
                statsHtml += `<tr><td>${escapeHtml(label)}</td><td class="text-end fw-bold">${value}</td></tr>`;
            });
            statsHtml += `<tr class="table-primary"><td><strong>Total de Registros</strong></td><td class="text-end fw-bold">${result.total_records}</td></tr>`;
        }
        statsHtml += '</tbody></table></div>';
        
        const modalHtml = `
            <div class="modal fade" id="backupModal" tabindex="-1">
                <div class="modal-dialog">
                    <div class="modal-content">
                        <div class="modal-header bg-primary text-white">
                            <h5 class="modal-title"><i class="fas fa-database me-2"></i>Estatísticas do Banco de Dados</h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <div class="alert alert-info mb-3">
                                <i class="fas fa-info-circle me-2"></i>
                                ${escapeHtml(result.note || '')}
                            </div>
                            <p><strong>ID:</strong> ${escapeHtml(result.backup_id)}</p>
                            <p><strong>Data:</strong> ${new Date(result.timestamp).toLocaleString('pt-BR')}</p>
                            <hr>
                            <h6>Contagem por Tabela:</h6>
                            ${statsHtml}
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Fechar</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        // Remover modal anterior se existir
        const existingModal = document.getElementById('backupModal');
        if (existingModal) existingModal.remove();
        
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        const modal = new bootstrap.Modal(document.getElementById('backupModal'));
        modal.show();
        
        showSuccess('Relatório gerado com sucesso!');
    } catch (error) {
        console.error('Erro ao criar backup:', error);
        showError('Erro ao criar backup: ' + error.message);
    }
}

async function viewSystemLogs() {
    const token = localStorage.getItem('token');
    if (!token) {
        showError('Você precisa estar logado');
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/maintenance/logs?limit=100`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao carregar logs');
        }

        const data = await response.json();
        const logs = data.logs || [];
        
        // Criar modal para exibir logs
        let logsHtml = '<div class="table-responsive" style="max-height: 400px; overflow-y: auto;"><table class="table table-sm table-striped"><thead><tr><th>Data</th><th>Ação</th><th>Usuário</th><th>Detalhes</th></tr></thead><tbody>';
        
        if (logs.length === 0) {
            logsHtml += '<tr><td colspan="4" class="text-center text-muted">Nenhum log encontrado</td></tr>';
        } else {
            logs.forEach(log => {
                const date = new Date(log.created_at).toLocaleString('pt-BR');
                logsHtml += `<tr>
                    <td class="small">${escapeHtml(date)}</td>
                    <td><span class="badge bg-info">${escapeHtml(log.action || '-')}</span></td>
                    <td class="small">${escapeHtml(log.user_name || '-')}</td>
                    <td class="small">${escapeHtml(log.description || '-')}</td>
                </tr>`;
            });
        }
        logsHtml += '</tbody></table></div>';

        // Mostrar em um modal ou alert
        const modalHtml = `
            <div class="modal fade" id="logsModal" tabindex="-1">
                <div class="modal-dialog modal-xl">
                    <div class="modal-content">
                        <div class="modal-header bg-info text-white">
                            <h5 class="modal-title"><i class="fas fa-history me-2"></i>Logs do Sistema</h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            ${logsHtml}
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Fechar</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        // Remover modal anterior se existir
        const existingModal = document.getElementById('logsModal');
        if (existingModal) existingModal.remove();
        
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        const modal = new bootstrap.Modal(document.getElementById('logsModal'));
        modal.show();

    } catch (error) {
        console.error('Erro ao carregar logs:', error);
        showError('Erro ao carregar logs: ' + error.message);
    }
}

async function cleanupOldData() {
    if (!confirm('Tem certeza que deseja limpar notificações e histórico antigos (mais de 90 dias)?')) {
        return;
    }

    const token = localStorage.getItem('token');
    if (!token) {
        showError('Você precisa estar logado');
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/maintenance/cleanup`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao limpar dados');
        }

        const result = await response.json();
        showSuccess(`Limpeza concluída! ${result.notifications_deleted || 0} notificações e ${result.history_deleted || 0} registros de histórico removidos.`);
    } catch (error) {
        console.error('Erro ao limpar dados:', error);
        showError('Erro ao limpar dados: ' + error.message);
    }
}

async function resetSystem() {
    const confirmText = prompt('ATENÇÃO: Esta ação irá remover TODOS os dados do sistema (exceto administradores).\n\nDigite "CONFIRMAR" para prosseguir:');
    
    if (confirmText !== 'CONFIRMAR') {
        showError('Operação cancelada. Você precisa digitar "CONFIRMAR" para resetar o sistema.');
        return;
    }

    const token = localStorage.getItem('token');
    if (!token) {
        showError('Você precisa estar logado');
        return;
    }

    try {
        showSuccess('Resetando sistema...');
        const response = await fetch(`${API_BASE_URL}/api/maintenance/reset`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao resetar sistema');
        }

        const result = await response.json();
        showSuccess('Sistema resetado com sucesso! A página será recarregada.');
        
        // Recarregar a página após 2 segundos
        setTimeout(() => {
            window.location.reload();
        }, 2000);

    } catch (error) {
        console.error('Erro ao resetar sistema:', error);
        showError('Erro ao resetar sistema: ' + error.message);
    }
}

// ===========================
// EXCLUSÃO DE SOLICITAÇÕES (ADMIN)
// ===========================

async function deleteSolicitation(solicitationId) {
    if (!confirm('Tem certeza que deseja EXCLUIR esta solicitação? Esta ação não pode ser desfeita.')) {
        return;
    }

    const token = localStorage.getItem('token');
    if (!token) {
        showError('Você precisa estar logado');
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/solicitations/${solicitationId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Erro ao excluir solicitação');
        }

        showSuccess('Solicitação excluída com sucesso!');
        
        // Recarregar a lista de solicitações
        loadAllSolicitations();

    } catch (error) {
        console.error('Erro ao excluir solicitação:', error);
        showError('Erro ao excluir solicitação: ' + error.message);
    }
}

// ===========================
// IMPRESSÃO / PDF DE SOLICITAÇÃO
// ===========================

function printSolicitation() {
    const modalContent = document.querySelector('#solicitationDetailModal .modal-content');
    if (!modalContent) {
        showError('Conteúdo do modal não encontrado');
        return;
    }

    const solicitationId = document.getElementById('detail-id')?.textContent || '';
    const title = document.getElementById('detail-title')?.textContent || 'Solicitação';

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
        showError('Não foi possível abrir a janela de impressão. Verifique se popups estão permitidos.');
        return;
    }

    const styles = `
        <style>
            * {
                box-sizing: border-box;
                font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            }
            body {
                margin: 20px;
                color: #333;
                line-height: 1.5;
            }
            .print-header {
                text-align: center;
                border-bottom: 3px solid #6366f1;
                padding-bottom: 15px;
                margin-bottom: 20px;
            }
            .print-header h1 {
                color: #6366f1;
                margin: 0;
                font-size: 24px;
            }
            .print-header p {
                margin: 5px 0 0;
                color: #666;
            }
            .section {
                margin-bottom: 20px;
                page-break-inside: avoid;
            }
            .section-title {
                background: #f1f5f9;
                padding: 8px 15px;
                border-left: 4px solid #6366f1;
                font-weight: bold;
                color: #1e293b;
                margin-bottom: 10px;
            }
            .info-row {
                display: flex;
                flex-wrap: wrap;
                margin-bottom: 5px;
            }
            .info-item {
                width: 50%;
                padding: 5px 0;
            }
            .info-item strong {
                color: #64748b;
            }
            .full-width {
                width: 100%;
            }
            table {
                width: 100%;
                border-collapse: collapse;
                margin-top: 10px;
            }
            th, td {
                border: 1px solid #e2e8f0;
                padding: 8px 12px;
                text-align: left;
            }
            th {
                background: #f8fafc;
                font-weight: 600;
                color: #475569;
            }
            .badge {
                display: inline-block;
                padding: 3px 8px;
                border-radius: 4px;
                font-size: 11px;
                font-weight: bold;
                text-transform: uppercase;
            }
            .badge-success { background: #dcfce7; color: #166534; }
            .badge-warning { background: #fef9c3; color: #854d0e; }
            .badge-danger { background: #fee2e2; color: #991b1b; }
            .badge-info { background: #e0e7ff; color: #3730a3; }
            .badge-secondary { background: #e2e8f0; color: #475569; }
            .timeline-item {
                padding-left: 20px;
                border-left: 2px solid #e2e8f0;
                margin-bottom: 15px;
                position: relative;
            }
            .timeline-item::before {
                content: '';
                position: absolute;
                left: -6px;
                top: 0;
                width: 10px;
                height: 10px;
                border-radius: 50%;
                background: #6366f1;
            }
            .footer {
                margin-top: 30px;
                padding-top: 15px;
                border-top: 1px solid #e2e8f0;
                text-align: center;
                font-size: 12px;
                color: #94a3b8;
            }
            @media print {
                body { margin: 10px; }
                .no-print { display: none; }
            }
        </style>
    `;

    const detailId = document.getElementById('detail-id')?.textContent || '';
    const detailTitle = document.getElementById('detail-title')?.textContent || '';
    const detailCategory = document.getElementById('detail-category')?.textContent || '';
    const detailDestination = document.getElementById('detail-destination')?.textContent || '';
    const detailPriority = document.getElementById('detail-priority')?.innerHTML || '';
    const detailStatus = document.getElementById('detail-status')?.innerHTML || '';
    const detailValue = document.getElementById('detail-value')?.textContent || '';
    const detailRequester = document.getElementById('detail-requester')?.textContent || '';
    const detailDepartment = document.getElementById('detail-department')?.textContent || '';
    const detailCreatedAt = document.getElementById('detail-created-at')?.textContent || '';
    const detailExpectedDelivery = document.getElementById('detail-expected-delivery')?.textContent || '';
    const detailDescription = document.getElementById('detail-description')?.textContent || '';
    const detailJustification = document.getElementById('detail-justification')?.textContent || '';
    const detailObservations = document.getElementById('detail-observations')?.textContent || '';
    
    const itemsList = document.getElementById('detail-items-list')?.innerHTML || '';
    const quotationsList = document.getElementById('detail-quotations-list')?.innerHTML || '';
    const approvalsList = document.getElementById('detail-approvals-list')?.innerHTML || '';
    
    const now = new Date();
    const dateStr = now.toLocaleDateString('pt-BR', { 
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
    });

    const printContent = `
        <!DOCTYPE html>
        <html lang="pt-BR">
        <head>
            <meta charset="UTF-8">
            <title>Solicitação #${detailId} - ${detailTitle}</title>
            ${styles}
        </head>
        <body>
            <div class="print-header">
                <h1>Sistema de Solicitações</h1>
                <p>Relatório da Solicitação #${detailId}</p>
            </div>

            <div class="section">
                <div class="section-title">Informações Gerais</div>
                <div class="info-row">
                    <div class="info-item"><strong>Título:</strong> ${detailTitle}</div>
                    <div class="info-item"><strong>Status:</strong> ${detailStatus}</div>
                </div>
                <div class="info-row">
                    <div class="info-item"><strong>Categoria:</strong> ${detailCategory}</div>
                    <div class="info-item"><strong>Destino:</strong> ${detailDestination}</div>
                </div>
                <div class="info-row">
                    <div class="info-item"><strong>Solicitante:</strong> ${detailRequester}</div>
                    <div class="info-item"><strong>Departamento:</strong> ${detailDepartment}</div>
                </div>
                <div class="info-row">
                    <div class="info-item"><strong>Prioridade:</strong> ${detailPriority}</div>
                    <div class="info-item"><strong>Valor Total:</strong> ${detailValue}</div>
                </div>
                <div class="info-row">
                    <div class="info-item"><strong>Data de Criação:</strong> ${detailCreatedAt}</div>
                    <div class="info-item"><strong>Entrega Esperada:</strong> ${detailExpectedDelivery}</div>
                </div>
            </div>

            <div class="section">
                <div class="section-title">Descrição</div>
                <p>${detailDescription}</p>
            </div>

            <div class="section">
                <div class="section-title">Justificativa</div>
                <p>${detailJustification}</p>
            </div>

            ${detailObservations && detailObservations !== '-' ? `
            <div class="section">
                <div class="section-title">Observações</div>
                <p>${detailObservations}</p>
            </div>
            ` : ''}

            ${itemsList ? `
            <div class="section">
                <div class="section-title">Itens da Solicitação</div>
                ${itemsList}
            </div>
            ` : ''}

            ${quotationsList ? `
            <div class="section">
                <div class="section-title">Cotações</div>
                <div class="row">${quotationsList}</div>
            </div>
            ` : ''}

            ${approvalsList ? `
            <div class="section">
                <div class="section-title">Histórico de Aprovações</div>
                ${approvalsList}
            </div>
            ` : ''}

            <div class="footer">
                Documento gerado em ${dateStr}<br>
                Sistema de Controle de Solicitações
            </div>

            <script>
                window.onload = function() {
                    window.print();
                };
            </script>
        </body>
        </html>
    `;

    printWindow.document.write(printContent);
    printWindow.document.close();
}
window.printSolicitation = printSolicitation;