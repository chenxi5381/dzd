// ==================== 全局状态 ====================
const API = '/api';
let currentUser = null;
let currentPage = 'dashboard';
let companyInfo = null;

// ==================== 初始化 ====================
document.addEventListener('DOMContentLoaded', async () => {
    // 从 URL 参数获取 token（登录窗口通过 load_url 传递，解决 localStorage 隔离问题）
    const urlParams = new URLSearchParams(window.location.search);
    const urlToken = urlParams.get('token');
    if (urlToken) {
        localStorage.setItem('token', urlToken);
        window.history.replaceState({}, document.title, '/');
    }

    const token = localStorage.getItem('token');
    if (!token) {
        window.location.href = '/login';
        return;
    }
    
    try {
        const res = await fetch(`${API}/me`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!res.ok) throw new Error('认证失败');
        currentUser = await res.json();
        
        // 加载公司信息
        const compRes = await fetch(`${API}/company`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (compRes.ok) companyInfo = await compRes.json();
        
        initUI();
        loadPage('dashboard');
    } catch (err) {
        localStorage.removeItem('token');
        window.location.href = '/login';
    }
});

// ==================== UI初始化 ====================
function initUI() {
    // 设置标题和Logo
    const titleEl = document.getElementById('titlebarTitle');
    if (companyInfo?.logo_path) {
        titleEl.innerHTML = `<img src="${companyInfo.logo_path}" style="height:24px;vertical-align:middle;margin-right:8px;">${companyInfo.company_name || '账单管理系统'}`;
    } else {
        titleEl.textContent = companyInfo?.company_name || '账单管理系统';
    }
    document.getElementById('titlebarUser').textContent = `${currentUser.realname} (${currentUser.role === 'admin' ? '管理员' : '用户'})`;
    
    // 普通用户隐藏员工管理相关
    if (currentUser.role !== 'admin') {
        // 后续在settings页面处理
    }
    
    // 侧边栏导航
    document.querySelectorAll('.sidebar-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const page = item.dataset.page;
            loadPage(page);
        });
    });
    
    // 退出登录
    document.getElementById('btnLogout').addEventListener('click', () => {
        localStorage.removeItem('token');
        window.location.href = '/login';
    });
    
    // 全局右键菜单关闭
    document.addEventListener('click', () => {
        const menu = document.getElementById('contextMenu');
        if (menu) menu.style.display = 'none';
    });

    // 点击遮罩层关闭弹窗
    document.getElementById('modalOverlay').addEventListener('click', (e) => {
        if (e.target === document.getElementById('modalOverlay')) {
            closeModal();
        }
    });
}

// ==================== 路由 ====================
const pages = {
    'dashboard': renderDashboard,
    'quotation-new': renderQuotationNew,
    'quotations': renderQuotations,
    'delivery-new': renderDeliveryNew,
    'reconciliations': renderReconciliations,
    'payments': renderPayments,
    'settings': renderSettings,
};

async function loadPage(page, params = {}) {
    currentPage = page;
    
    // 更新侧边栏激活状态
    document.querySelectorAll('.sidebar-item').forEach(item => {
        item.classList.toggle('active', item.dataset.page === page);
    });
    
    const content = document.getElementById('mainContent');
    content.innerHTML = '<div style="text-align:center;padding:60px;color:#86868b;">加载中...</div>';
    
    if (pages[page]) {
        await pages[page](params);
    }
}

// ==================== API工具 ====================
function authHeaders() {
    return {
        'Authorization': `Bearer ${localStorage.getItem('token')}`,
        'Content-Type': 'application/json'
    };
}

async function apiGet(url) {
    const res = await fetch(`${API}${url}`, { headers: authHeaders() });
    if (res.status === 401) { localStorage.removeItem('token'); window.location.href = '/login'; }
    return res;
}

async function apiPost(url, data) {
    const res = await fetch(`${API}${url}`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(data)
    });
    if (res.status === 401) { localStorage.removeItem('token'); window.location.href = '/login'; }
    return res;
}

async function apiPut(url, data) {
    const res = await fetch(`${API}${url}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(data)
    });
    if (res.status === 401) { localStorage.removeItem('token'); window.location.href = '/login'; }
    return res;
}

async function apiDelete(url) {
    const res = await fetch(`${API}${url}`, {
        method: 'DELETE',
        headers: authHeaders()
    });
    if (res.status === 401) { localStorage.removeItem('token'); window.location.href = '/login'; }
    return res;
}

// ==================== Toast ====================
function showToast(msg, type = '') {
    const toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.className = 'toast show';
    if (type) toast.classList.add(type);
    setTimeout(() => { toast.className = 'toast'; }, 2500);
}

// ==================== 确认弹窗 ====================
function showConfirm(msg, onConfirm) {
    document.getElementById('modalBody').textContent = msg;
    document.getElementById('modalOverlay').style.display = 'flex';
    document.getElementById('modalConfirm').onclick = () => {
        closeModal();
        onConfirm();
    };
}

function closeModal() {
    document.getElementById('modalOverlay').style.display = 'none';
    const footer = document.querySelector('.modal-footer');
    if (footer) footer.style.display = '';
    document.getElementById('modalConfirm').style.display = '';
}

// ==================== 工具函数 ====================
function formatMoney(amount) {
    return '¥' + Number(amount).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('zh-CN');
}

function numberToChinese(num) {
    const digits = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖'];
    const units = ['', '拾', '佰', '仟', '万', '拾', '佰', '仟', '亿'];
    const radices = ['', '拾', '佰', '仟'];
    let str = Math.round(num * 100).toString();
    let result = '';
    // 简化版大写转换
    return num.toLocaleString('zh-CN');
}

// ==================== 右键菜单 ====================
function showContextMenu(x, y, items) {
    let menu = document.getElementById('contextMenu');
    if (!menu) {
        menu = document.createElement('div');
        menu.id = 'contextMenu';
        menu.className = 'context-menu';
        document.body.appendChild(menu);
    }
    menu.innerHTML = items.map(item => 
        `<div class="context-menu-item" data-action="${item.action}">${item.label}</div>`
    ).join('');
    menu.style.display = 'block';
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
    
    menu.querySelectorAll('.context-menu-item').forEach(el => {
        el.addEventListener('click', () => {
            const action = el.dataset.action;
            const callback = items.find(i => i.action === action)?.callback;
            if (callback) callback();
            menu.style.display = 'none';
        });
    });
}

// ==================== 主页 - 到期未收款统计 ====================
async function renderDashboard() {
    const content = document.getElementById('mainContent');
    
    try {
        const res = await apiGet('/stats/overdue');
        const data = await res.json();
        
        let rows = data.map(d => {
            const statusClass = d.status === 'overdue' ? 'overdue' : d.status === 'soon' ? 'soon' : 'normal';
            const statusText = d.status === 'overdue' ? '● 已逾期' : d.status === 'soon' ? '○ 即将到期' : '○ 未到期';
            const overdueAmt = d.status === 'overdue' ? d.overdue_amount : 0;
            const overdueStyle = d.status === 'overdue' ? 'color:var(--red);' : '';
            return `
                <tr class="${d.status === 'overdue' ? 'overdue-row' : ''}">
                    <td>${d.customer_name}</td>
                    <td>${d.year}年${d.month}月</td>
                    <td><span class="status-dot ${statusClass}">${statusText}</span></td>
                    <td style="text-align:right;">${formatMoney(d.total_amount)}</td>
                    <td style="text-align:right;${overdueStyle}">${formatMoney(overdueAmt)}</td>
                </tr>
            `;
        }).join('');

        const overdueCount = data.filter(d => d.status === 'overdue').length;
        const overdueTotal = data.filter(d => d.status === 'overdue').reduce((s, d) => s + d.overdue_amount, 0);
        const totalAllAmount = data.reduce((s, d) => s + d.total_amount, 0);
        const totalAmount = data.reduce((s, d) => s + (d.status === 'overdue' ? d.overdue_amount : 0), 0);

        content.innerHTML = `
            <div class="page-header">
                <h2 class="page-title">到期未收款统计</h2>
            </div>
            <div class="filter-bar">
                <select class="form-select" id="filterCustomer" onchange="refreshDashboard()">
                    <option value="">全部客户</option>
                </select>
                <select class="form-select" id="filterMonth" onchange="refreshDashboard()">
                    <option value="">全部月份</option>
                </select>
                <select class="form-select" id="filterStatus" onchange="refreshDashboard()">
                    <option value="">全部状态</option>
                    <option value="overdue">已逾期</option>
                    <option value="soon">即将到期</option>
                    <option value="normal">未到期</option>
                </select>
            </div>
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>客户</th>
                            <th>月份</th>
                            <th>状态</th>
                            <th style="text-align:right;">应收金额</th>
                            <th style="text-align:right;">到期未收款金额</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows || '<tr><td colspan="5" style="padding:40px;color:#86868b;">暂无到期未收款</td></tr>'}
                    </tbody>
                </table>
                <div class="summary-bar">
                    <span>应收 <span class="amount">${formatMoney(totalAllAmount)}</span></span>
                    <span>未收 <span class="amount ${totalAmount > 0 ? 'red' : ''}">${formatMoney(totalAmount)}</span></span>
                    ${overdueCount > 0 ? `<span>其中已逾期 <span class="amount red">${overdueCount}笔 ${formatMoney(overdueTotal)}</span></span>` : ''}
                </div>
            </div>
        `;
        
        // 加载客户筛选
        loadCustomerFilter();
    } catch (err) {
        content.innerHTML = '<div class="card" style="text-align:center;padding:60px;color:#86868b;">加载失败，请刷新重试</div>';
    }
}

async function refreshDashboard() {
    const customer = document.getElementById('filterCustomer')?.value || '';
    const month = document.getElementById('filterMonth')?.value || '';
    const status = document.getElementById('filterStatus')?.value || '';
    const params = new URLSearchParams();
    if (customer) params.append('customer_name', customer);
    if (month) params.append('month', month);
    if (status) params.append('status_filter', status);
    
    const res = await apiGet(`/stats/overdue?${params.toString()}`);
    const data = await res.json();
    
    const tbody = document.querySelector('.table-container tbody');
    const summaryBar = document.querySelector('.summary-bar');
    
    let rows = data.map(d => {
        const statusClass = d.status === 'overdue' ? 'overdue' : d.status === 'soon' ? 'soon' : 'normal';
        const statusText = d.status === 'overdue' ? '● 已逾期' : d.status === 'soon' ? '○ 即将到期' : '○ 未到期';
        const overdueAmt = d.status === 'overdue' ? d.overdue_amount : 0;
        return `
            <tr class="${d.status === 'overdue' ? 'overdue-row' : ''}">
                <td>${d.customer_name}</td>
                <td>${d.year}年${d.month}月</td>
                <td><span class="status-dot ${statusClass}">${statusText}</span></td>
                <td style="text-align:right;">${formatMoney(d.total_amount)}</td>
                <td style="text-align:right;">${formatMoney(overdueAmt)}</td>
            </tr>
        `;
    }).join('');

    const overdueCount = data.filter(d => d.status === 'overdue').length;
    const overdueTotal = data.filter(d => d.status === 'overdue').reduce((s, d) => s + d.overdue_amount, 0);
    const totalAllAmount = data.reduce((s, d) => s + d.total_amount, 0);
    const totalAmount = data.reduce((s, d) => s + (d.status === 'overdue' ? d.overdue_amount : 0), 0);

    tbody.innerHTML = rows || '<tr><td colspan="5" style="padding:40px;color:#86868b;">暂无到期未收款</td></tr>';
    summaryBar.innerHTML = `
        <span>应收 <span class="amount">${formatMoney(totalAllAmount)}</span></span>
        <span>未收 <span class="amount ${totalAmount > 0 ? 'red' : ''}">${formatMoney(totalAmount)}</span></span>
        ${overdueCount > 0 ? `<span>其中已逾期 <span class="amount red">${overdueCount}笔 ${formatMoney(overdueTotal)}</span></span>` : ''}
    `;
}

async function loadCustomerFilter() {
    try {
        const res = await apiGet('/customers');
        const customers = await res.json();
        const select = document.getElementById('filterCustomer');
        if (select) {
            customers.forEach(c => {
                const option = document.createElement('option');
                option.value = c.name;
                option.textContent = c.name;
                select.appendChild(option);
            });
        }
    } catch (err) {}
}

// ==================== 新增报价单 ====================
async function renderQuotationNew(params = {}) {
    const content = document.getElementById('mainContent');
    const isNew = !params.id;
    const isReadonly = params.readonly || false;
    
    let quotation = {
        quotation_no: '',
        customer_id: 0,
        customer_name: '',
        contact: '',
        quotation_date: new Date().toISOString().split('T')[0],
        remark: '',
        total_amount: 0,
        items: [{ line_no: 1, product_name: '', spec: '', unit_price: 0 }]
    };
    
    if (!isNew) {
        try {
            const res = await apiGet(`/quotations/${params.id}`);
            quotation = await res.json();
        } catch (err) {
            showToast('报价单不存在');
            loadPage('quotations');
            return;
        }
    } else {
        // 获取新编号
        const today = new Date().toISOString().split('T')[0].replace(/-/g, '');
        quotation.quotation_no = `B${today}001`;
    }
    
    const readonlyAttr = isReadonly ? 'disabled' : '';
    const btnHtml = isReadonly ? `
        <button class="btn btn-primary" onclick="editQuotation(${quotation.id})">编辑</button>
        <button class="btn btn-secondary" onclick="printQuotation('quotation', ${quotation.id})">打印</button>
        <button class="btn btn-secondary" onclick="exportQuotation('quotation', ${quotation.id})">导出</button>
    ` : `
        <button class="btn btn-primary" id="btnSaveQuotation" onclick="saveQuotation(${isNew ? 0 : quotation.id}, 'submitted')">保存</button>
    `;
    
    let itemsHtml = quotation.items.map((item, idx) => `
        <tr>
            <td style="vertical-align:middle;text-align:center;">${item.line_no || idx + 1}</td>
            <td style="vertical-align:middle;"><input class="form-input editable" value="${item.product_name || ''}" data-field="product_name" data-idx="${idx}" ${readonlyAttr} style="width:100%;border:none;text-align:center;"></td>
            <td style="vertical-align:middle;"><input class="form-input editable" value="${item.spec || ''}" data-field="spec" data-idx="${idx}" ${readonlyAttr} style="width:100%;border:none;text-align:center;"></td>
            <td style="vertical-align:middle;"><input class="form-input editable number-input" value="${item.unit_price || 0}" data-field="unit_price" data-idx="${idx}" ${readonlyAttr} style="width:100%;border:none;text-align:center;" onchange="recalcQuotation()"></td>
            <td style="width:100px;vertical-align:middle;text-align:center;">${!isReadonly ? `<button class="btn-icon btn-red" onclick="deleteQuotationRow(${idx})">🗑️</button><button class="btn-icon-add" onclick="addQuotationItemRow()">+</button>` : ''}</td>
        </tr>
    `).join('');
    
    content.innerHTML = `
        <div class="page-header">
            <div class="page-header-left">
                <span class="back-link" onclick="loadPage('quotations')">← 返回列表</span>
            </div>
            <div class="page-header-right">${quotation.quotation_no} <span style="color:var(--text-tertiary);">◀ 自动</span></div>
        </div>
        
        <div class="card" style="max-width:800px;margin:0 auto;" id="quotationForm">
            <div style="text-align:center;margin-bottom:24px;">
                <div style="font-size:18px;font-weight:700;">${companyInfo?.company_name || '公司名称'}</div>
                <div style="font-size:22px;font-weight:700;margin-top:8px;">报 价 单</div>
            </div>
            
            <div class="form-row">
                <label>客户:</label>
                <select class="form-select" id="quotationCustomer" style="width:200px;text-align:center;" ${readonlyAttr} onchange="onCustomerChange('quotation')">
                    <option value="">请选择客户</option>
                </select>
                <label>联系人:</label>
                <input class="form-input" id="quotationContact" value="${quotation.contact}" ${readonlyAttr} style="width:150px;text-align:center;">
                <label>报价日期:</label>
                <input class="form-input" type="date" id="quotationDate" value="${quotation.quotation_date}" ${readonlyAttr} style="width:150px;text-align:center;">
            </div>
            
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th style="vertical-align:middle;text-align:center;">编号</th>
                            <th style="vertical-align:middle;text-align:center;">品名</th>
                            <th style="vertical-align:middle;text-align:center;">规格</th>
                            <th style="vertical-align:middle;text-align:center;">单价/码</th>
                            ${!isReadonly ? '<th style="width:100px;vertical-align:middle;text-align:center;">操作</th>' : ''}
                        </tr>
                    </thead>
                    <tbody id="quotationItems">
                        ${itemsHtml}
                    </tbody>
                </table>
            </div>
            
            <div class="form-row" style="margin-top:12px;">
                <label>备注:</label>
                <input class="form-input" id="quotationRemark" value="${quotation.remark}" ${readonlyAttr} style="flex:1;text-align:left;">
            </div>
            <div style="border-top:1px solid var(--border);margin-top:8px;padding-top:8px;text-align:right;font-size:16px;font-weight:600;">
                金额合计(¥): <span id="quotationTotal" style="font-family:var(--font-mono);">${formatMoney(quotation.total_amount)}</span>
            </div>
            
            <div class="btn-group">
                ${btnHtml}
            </div>
        </div>
    `;
    
    // 加载客户下拉
    const customerSelect = document.getElementById('quotationCustomer');
    if (customerSelect) {
        const res = await apiGet('/customers');
        const customers = await res.json();
        customers.forEach(c => {
            const option = document.createElement('option');
            option.value = c.id;
            option.textContent = c.name;
            option.dataset.contact = c.contact;
            customerSelect.appendChild(option);
        });
        if (quotation.customer_id) {
            customerSelect.value = quotation.customer_id;
            document.getElementById('quotationContact').value = quotation.contact;
        }
    }
    
    // 存储报价单ID
    document.getElementById('quotationForm').dataset.quotationId = quotation.id || 0;
    document.getElementById('quotationForm').dataset.quotationNo = quotation.quotation_no;
    
    // 如果非只读，添加新行功能
    if (!isReadonly) {
        addQuotationRowListener();
    }
}

function addQuotationRowListener() {
    const tbody = document.getElementById('quotationItems');
    if (!tbody) return;
    
    // Tab键跳转
    tbody.addEventListener('keydown', (e) => {
        if (e.key === 'Tab') {
            e.preventDefault();
            const current = e.target;
            const cells = Array.from(tbody.querySelectorAll('input'));
            const idx = cells.indexOf(current);
            if (e.shiftKey) {
                if (idx > 0) cells[idx - 1].focus();
            } else {
                if (idx < cells.length - 1) cells[idx + 1].focus();
                else addQuotationItemRow();
            }
        }
        if (e.key === 'Enter') {
            e.preventDefault();
            const current = e.target;
            const row = current.closest('tr');
            const rows = Array.from(tbody.querySelectorAll('tr'));
            const idx = rows.indexOf(row);
            if (idx === rows.length - 1) addQuotationItemRow();
            else rows[idx + 1].querySelector('input')?.focus();
        }
    });
    
    // 右键菜单
    tbody.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const row = e.target.closest('tr');
        const rows = Array.from(tbody.querySelectorAll('tr'));
        const idx = rows.indexOf(row);
        showContextMenu(e.clientX, e.clientY, [
            { label: '在上方插入行', action: 'insert', callback: () => insertQuotationRow(idx) },
            { label: '删除此行', action: 'delete', callback: () => deleteQuotationRow(idx) },
        ]);
    });
}

function addQuotationItemRow() {
    const tbody = document.getElementById('quotationItems');
    const rows = tbody.querySelectorAll('tr');
    const newIdx = rows.length;
    const tr = document.createElement('tr');
    tr.innerHTML = `
        <td style="vertical-align:middle;text-align:center;">${newIdx + 1}</td>
        <td style="vertical-align:middle;"><input class="form-input editable" value="" data-field="product_name" data-idx="${newIdx}" style="width:100%;border:none;text-align:center;"></td>
        <td style="vertical-align:middle;"><input class="form-input editable" value="" data-field="spec" data-idx="${newIdx}" style="width:100%;border:none;text-align:center;"></td>
        <td style="vertical-align:middle;"><input class="form-input editable number-input" value="0" data-field="unit_price" data-idx="${newIdx}" style="width:100%;border:none;text-align:center;" onchange="recalcQuotation()"></td>
        <td style="width:100px;vertical-align:middle;text-align:center;"><button class="btn-icon btn-red" onclick="deleteQuotationRow(${newIdx})">🗑️</button><button class="btn-icon-add" onclick="addQuotationItemRow()">+</button></td>
    `;
    tbody.appendChild(tr);
    tr.querySelector('input')?.focus();
}

function insertQuotationRow(idx) {
    const tbody = document.getElementById('quotationItems');
    const rows = tbody.querySelectorAll('tr');
    const tr = document.createElement('tr');
    tr.innerHTML = `
        <td style="vertical-align:middle;text-align:center;"></td>
        <td style="vertical-align:middle;"><input class="form-input editable" value="" data-field="product_name" data-idx="${idx}" style="width:100%;border:none;text-align:center;"></td>
        <td style="vertical-align:middle;"><input class="form-input editable" value="" data-field="spec" data-idx="${idx}" style="width:100%;border:none;text-align:center;"></td>
        <td style="vertical-align:middle;"><input class="form-input editable number-input" value="0" data-field="unit_price" data-idx="${idx}" style="width:100%;border:none;text-align:center;" onchange="recalcQuotation()"></td>
        <td style="width:100px;vertical-align:middle;text-align:center;"><button class="btn-icon btn-red" onclick="deleteQuotationRow(${idx})">🗑️</button><button class="btn-icon-add" onclick="addQuotationItemRow()">+</button></td>
    `;
    if (idx < rows.length) {
        tbody.insertBefore(tr, rows[idx]);
    } else {
        tbody.appendChild(tr);
    }
    renumberQuotationRows();
}

function deleteQuotationRow(idx) {
    const tbody = document.getElementById('quotationItems');
    const rows = tbody.querySelectorAll('tr');
    if (rows.length <= 1) return;
    if (idx < rows.length) {
        rows[idx].remove();
        renumberQuotationRows();
    }
}

function renumberQuotationRows() {
    const tbody = document.getElementById('quotationItems');
    const rows = tbody.querySelectorAll('tr');
    rows.forEach((row, i) => {
        row.querySelector('td').textContent = i + 1;
        row.querySelectorAll('input').forEach(input => {
            input.dataset.idx = i;
            if (input.dataset.field === 'product_name' || input.dataset.field === 'spec' || input.dataset.field === 'unit_price') {
                input.dataset.idx = i;
            }
        });
    });
}

function recalcQuotation() {
    const inputs = document.querySelectorAll('#quotationItems .number-input');
    let total = 0;
    inputs.forEach(input => {
        total += parseFloat(input.value) || 0;
    });
    const totalEl = document.getElementById('quotationTotal');
    if (totalEl) totalEl.textContent = formatMoney(total);
}

function onCustomerChange(type) {
    const select = document.getElementById(type === 'quotation' ? 'quotationCustomer' : 'deliveryCustomer');
    const contactInput = document.getElementById(type === 'quotation' ? 'quotationContact' : 'deliveryContact');
    if (select && contactInput) {
        const option = select.selectedOptions[0];
        contactInput.value = option?.dataset?.contact || '';
    }
}

async function saveQuotation(id, status) {
    const customerSelect = document.getElementById('quotationCustomer');
    const contactInput = document.getElementById('quotationContact');
    const dateInput = document.getElementById('quotationDate');
    const remarkInput = document.getElementById('quotationRemark');

    if (!customerSelect?.value) {
        showToast('请选择客户', 'error');
        return;
    }

    const items = [];
    const rows = document.querySelectorAll('#quotationItems tr');
    rows.forEach((row, i) => {
        const inputs = row.querySelectorAll('input');
        items.push({
            line_no: i + 1,
            product_name: inputs[0]?.value || '',
            spec: inputs[1]?.value || '',
            unit_price: parseFloat(inputs[2]?.value) || 0
        });
    });
    
    const data = {
        customer_id: parseInt(customerSelect.value) || 0,
        customer_name: customerSelect.selectedOptions[0]?.textContent || '',
        contact: contactInput.value,
        quotation_date: dateInput.value,
        remark: remarkInput.value,
        items: items
    };
    
    try {
        const res = id ? await apiPut(`/quotations/${id}`, data) : await apiPost('/quotations', data);
        if (res.ok) {
            showToast('保存成功');
            loadPage('quotations');
        } else {
            const err = await res.json();
            showToast(err.detail || '保存失败');
        }
    } catch (err) {
        showToast('网络错误');
    }
}

function editQuotation(id) {
    loadPage('quotation-new', { id: id, readonly: false });
}

// ==================== 报价单管理 ====================
async function renderQuotations() {
    const content = document.getElementById('mainContent');
    
    try {
        const res = await apiGet('/quotations');
        const quotations = await res.json();
        
        let rows = quotations.map((q, i) => {
            // 取第一个品名、规格、单价
            const firstItem = q.items && q.items.length > 0 ? q.items[0] : {};
            return `
                <tr ondblclick="viewQuotation(${q.id})" style="cursor:pointer;">
                    <td>${i + 1}</td>
                    <td>${q.quotation_no}</td>
                    <td>${q.customer_name}</td>
                    <td>${firstItem.product_name || ''}</td>
                    <td>${firstItem.spec || ''}</td>
                    <td style="text-align:right;">${firstItem.unit_price ? formatMoney(firstItem.unit_price) : ''}</td>
                    <td>${q.quotation_date}</td>
                    <td>${q.status === 'submitted' ? '<span class="status-badge submitted">已提交</span>' : q.status}</td>
                    <td>
                        <button class="btn btn-ghost btn-sm" onclick="viewQuotation(${q.id})">查看</button>
                        <button class="btn btn-primary btn-sm" onclick="printQuotation('quotation', ${q.id})">打印</button>
                        <button class="btn btn-ghost btn-sm" onclick="exportQuotation('quotation', ${q.id})">导出</button>
                        <button class="btn btn-red btn-sm" onclick="event.stopPropagation();deleteQuotationConfirm(${q.id})">删除</button>
                    </td>
                </tr>
            `;
        }).join('');
        
        content.innerHTML = `
            <h2 class="page-title">报价单管理</h2>
            <div class="filter-bar">
                <select class="form-select" id="filterCustomer" onchange="filterQuotations()" style="text-align:center;">
                    <option value="">全部客户</option>
                </select>
            </div>
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>序号</th>
                            <th>报价单号</th>
                            <th>客户名称</th>
                            <th>品名</th>
                            <th>规格</th>
                            <th style="text-align:right;">单价/码</th>
                            <th>报价日期</th>
                            <th>状态</th>
                            <th>操作</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows || '<tr><td colspan="9" style="padding:40px;color:#86868b;">暂无报价单</td></tr>'}
                    </tbody>
                </table>
                <div class="summary-bar">
                    <span>共<span style="font-weight:600;">${quotations.length}</span>条记录</span>
                </div>
            </div>
        `;
        
        loadCustomerFilter();
    } catch (err) {
        content.innerHTML = '<div class="card" style="text-align:center;padding:60px;color:#86868b;">加载失败</div>';
    }
}

async function filterQuotations() {
    const customer = document.getElementById('filterCustomer')?.value || '';
    const res = await apiGet(`/quotations?customer_name=${customer}`);
    const quotations = await res.json();
    
    const tbody = document.querySelector('.table-container tbody');
    let rows = quotations.map((q, i) => {
        const firstItem = q.items && q.items.length > 0 ? q.items[0] : {};
        return `
            <tr ondblclick="viewQuotation(${q.id})" style="cursor:pointer;">
                <td>${i + 1}</td>
                <td>${q.quotation_no}</td>
                <td>${q.customer_name}</td>
                <td>${firstItem.product_name || ''}</td>
                <td>${firstItem.spec || ''}</td>
                <td style="text-align:right;">${firstItem.unit_price ? formatMoney(firstItem.unit_price) : ''}</td>
                <td>${q.quotation_date}</td>
                <td>${q.status === 'submitted' ? '<span class="status-badge submitted">已提交</span>' : q.status}</td>
                <td>
                    <button class="btn btn-ghost btn-sm" onclick="viewQuotation(${q.id})">查看</button>
                    <button class="btn btn-red btn-sm" onclick="event.stopPropagation();deleteQuotationConfirm(${q.id})">删除</button>
                </td>
            </tr>
        `;
    }).join('');
    
    tbody.innerHTML = rows || '<tr><td colspan="9" style="padding:40px;color:#86868b;">暂无报价单</td></tr>';
    document.querySelector('.summary-bar span').innerHTML = `共<span style="font-weight:600;">${quotations.length}</span>条记录`;
}

function viewQuotation(id) {
    loadPage('quotation-new', { id: id, readonly: true });
}

function deleteQuotationConfirm(id) {
    showConfirm('确定要删除该报价单吗？删除后不可恢复。', async () => {
        const res = await apiDelete(`/quotations/${id}`);
        if (res.ok) {
            showToast('删除成功');
            renderQuotations();
        } else {
            showToast('删除失败');
        }
    });
}

// ==================== 送货单录入 ====================
async function renderDeliveryNew(params = {}) {
    const content = document.getElementById('mainContent');
    const isNew = !params.id;
    const isReadonly = params.readonly || false;
    
    let delivery = {
        delivery_no: '',
        customer_id: 0,
        customer_name: '',
        contact: '',
        delivery_date: new Date().toISOString().split('T')[0],
        remark: '',
        total_amount: 0,
        items: [{ line_no: 1, order_no: '', instruction_no: '', delivery_date: '', delivery_note_no: '', product_name: '', spec: '', color: '', unit: '', quantity: 0, unit_price: 0, dyeing_fee: 0, amount: 0 }]
    };
    
    if (!isNew) {
        try {
            const res = await apiGet(`/deliveries/${params.id}`);
            delivery = await res.json();
        } catch (err) {
            showToast('送货单不存在');
            loadPage('deliveries');
            return;
        }
    } else {
        const today = new Date().toISOString().split('T')[0].replace(/-/g, '');
        delivery.delivery_no = `S${today}001`;
    }
    
    const readonlyAttr = isReadonly ? 'disabled' : '';
    const btnHtml = isReadonly ? `
        <button class="btn btn-primary" onclick="editDelivery(${delivery.id})">编辑</button>
        <button class="btn btn-secondary" onclick="printQuotation('delivery', ${delivery.id})">打印</button>
        <button class="btn btn-secondary" onclick="exportQuotation('delivery', ${delivery.id})">导出</button>
        <button class="btn btn-primary" onclick="loadPage('delivery-new')">新建</button>
    ` : `
        <button class="btn btn-primary" id="btnSaveDelivery" onclick="saveDelivery(${isNew ? 0 : delivery.id})">保存</button>
        <button class="btn btn-secondary" disabled>打印</button>
        <button class="btn btn-secondary" disabled>导出</button>
    `;
    
    // 合并为单行：序号 订单号 指令号 品名 规格 颜色 单位 数量 单价 染费 金额 操作
    let itemsHtml = delivery.items.map((item, idx) => {
        if (isReadonly) {
            return `
            <tr>
                <td style="vertical-align:middle;text-align:center;">${item.line_no || idx + 1}</td>
                <td style="vertical-align:middle;text-align:center;">${item.order_no || ''}</td>
                <td style="vertical-align:middle;text-align:center;">${item.instruction_no || ''}</td>
                <td style="vertical-align:middle;text-align:center;">${item.product_name || ''}</td>
                <td style="vertical-align:middle;text-align:center;">${item.spec || ''}</td>
                <td style="vertical-align:middle;text-align:center;">${item.color || ''}</td>
                <td style="vertical-align:middle;text-align:center;">${item.unit || ''}</td>
                <td style="vertical-align:middle;text-align:center;">${item.quantity || ''}</td>
                <td style="vertical-align:middle;text-align:right;">${item.unit_price ? item.unit_price.toFixed(2) : ''}</td>
                <td style="vertical-align:middle;text-align:right;">${item.dyeing_fee ? item.dyeing_fee.toFixed(2) : ''}</td>
                <td style="text-align:right;font-family:var(--font-mono);color:var(--text-secondary);vertical-align:middle;" class="amount-cell">${formatMoney(item.amount || 0)}</td>
                <td style="width:200px;vertical-align:middle;text-align:center;"></td>
            </tr>`;
        }
        return `
            <tr>
                <td style="vertical-align:middle;text-align:center;">${item.line_no || idx + 1}</td>
                <td contenteditable="true" data-field="order_no" style="vertical-align:middle;text-align:center;min-width:80px;">${item.order_no || ''}</td>
                <td contenteditable="true" data-field="instruction_no" style="vertical-align:middle;text-align:center;min-width:80px;">${item.instruction_no || ''}</td>
                <td contenteditable="true" data-field="product_name" style="vertical-align:middle;text-align:center;min-width:80px;" oninput="onProductNameInput(this)">${item.product_name || ''}</td>
                <td contenteditable="true" data-field="spec" style="width:120px;vertical-align:middle;text-align:center;">${item.spec || ''}</td>
                <td contenteditable="true" data-field="color" style="width:120px;vertical-align:middle;text-align:center;">${item.color || ''}</td>
                <td contenteditable="true" data-field="unit" style="width:100px;vertical-align:middle;text-align:center;">${item.unit || ''}</td>
                <td contenteditable="true" data-field="quantity" class="number-cell" style="width:120px;vertical-align:middle;text-align:right;" oninput="recalcDelivery()">${item.quantity || ''}</td>
                <td contenteditable="true" data-field="unit_price" class="number-cell" style="width:120px;vertical-align:middle;text-align:right;" oninput="recalcDelivery()">${item.unit_price || ''}</td>
                <td contenteditable="true" data-field="dyeing_fee" class="number-cell" style="width:120px;vertical-align:middle;text-align:right;" oninput="recalcDelivery()">${item.dyeing_fee || ''}</td>
                <td style="text-align:right;font-family:var(--font-mono);color:var(--text-secondary);vertical-align:middle;" class="amount-cell">${formatMoney(item.amount || 0)}</td>
                <td style="width:200px;vertical-align:middle;text-align:center;"><button class="btn-icon btn-red" onclick="deleteDeliveryRow(${idx})">🗑️</button><button class="btn-icon-add" onclick="addDeliveryItemRow()">+</button></td>
            </tr>`;
    }).join('');
    
    content.innerHTML = `
        <div class="page-header">
            <div class="page-header-left">
                <span class="back-link" onclick="loadPage('deliveries')">← 返回列表</span>
            </div>
            <div class="page-header-right">${delivery.delivery_no} <span style="color:var(--text-tertiary);">◀ 自动</span></div>
        </div>
        
        <div class="card" id="deliveryForm" data-delivery-id="${delivery.id || 0}" data-delivery-no="${delivery.delivery_no}">
            <div style="text-align:center;margin-bottom:24px;">
                <div style="font-size:18px;font-weight:700;">${companyInfo?.company_name || '公司名称'}</div>
                <div style="font-size:22px;font-weight:700;margin-top:8px;">送 货 单 / 对账单</div>
            </div>
            
            <div class="form-row">
                <label>客户名称:</label>
                <select class="form-select" id="deliveryCustomer" style="width:200px;text-align:center;" ${readonlyAttr} onchange="onCustomerChange('delivery')">
                    <option value="">请选择客户</option>
                </select>
                <label>送货日期:</label>
                <input class="form-input" type="date" id="deliveryDate" value="${delivery.delivery_date}" ${readonlyAttr} style="width:150px;text-align:center;">
            </div>
            
            <div class="table-container" style="margin-top:16px;overflow-x:auto;">
                <table>
                    <thead>
                        <tr>
                            <th style="text-align:center;vertical-align:middle;">#</th>
                            <th style="text-align:center;vertical-align:middle;">订单号</th>
                            <th style="text-align:center;vertical-align:middle;">指令号</th>
                            <th style="text-align:center;vertical-align:middle;">品名</th>
                            <th style="width:120px;text-align:center;vertical-align:middle;">规格</th>
                            <th style="width:120px;text-align:center;vertical-align:middle;">颜色</th>
                            <th style="width:100px;text-align:center;vertical-align:middle;">单位</th>
                            <th style="width:120px;text-align:center;vertical-align:middle;">数量</th>
                            <th style="width:120px;text-align:center;vertical-align:middle;">单价</th>
                            <th style="width:120px;text-align:center;vertical-align:middle;">染费</th>
                            <th style="text-align:center;vertical-align:middle;">金额</th>
                            ${!isReadonly ? '<th style="width:200px;text-align:center;vertical-align:middle;">操作</th>' : ''}
                        </tr>
                    </thead>
                    <tbody id="deliveryItems">
                        ${itemsHtml}
                    </tbody>
                </table>
            </div>
            
            <div class="form-row" style="margin-top:12px;">
                <label>备注:</label>
                <input class="form-input" id="deliveryRemark" value="${delivery.remark}" ${readonlyAttr} style="flex:1;text-align:left;">
            </div>
            <div style="border-top:1px solid var(--border);margin-top:8px;padding-top:8px;text-align:right;font-size:16px;font-weight:600;">
                金额合计(¥): <span id="deliveryTotal" style="font-family:var(--font-mono);">${formatMoney(delivery.total_amount)}</span>
            </div>

            <div class="btn-group">
                ${btnHtml}
            </div>
        </div>
    `;

    // 加载客户
    const customerSelect = document.getElementById('deliveryCustomer');
    if (customerSelect) {
        const res = await apiGet('/customers');
        const customers = await res.json();
        customers.forEach(c => {
            const option = document.createElement('option');
            option.value = c.id;
            option.textContent = c.name;
            option.dataset.contact = c.contact;
            customerSelect.appendChild(option);
        });
        if (delivery.customer_id) customerSelect.value = delivery.customer_id;
    }
    
    if (!isReadonly) {
        addDeliveryRowListener();
    }
}

function addDeliveryRowListener() {
    const tbody = document.getElementById('deliveryItems');
    if (!tbody) return;

    tbody.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        showContextMenu(e.clientX, e.clientY, [
            { label: '在下方添加行', action: 'add', callback: () => addDeliveryItemRow() },
            { label: '删除最后一行', action: 'delete', callback: () => deleteLastDeliveryRow() },
        ]);
    });
}

function addDeliveryItemRow() {
    const tbody = document.getElementById('deliveryItems');
    const rows = tbody.querySelectorAll('tr');
    const newIdx = rows.length;

    const tr = document.createElement('tr');
    tr.innerHTML = `
        <td style="text-align:center;vertical-align:middle;">${newIdx + 1}</td>
        <td contenteditable="true" data-field="order_no" style="vertical-align:middle;text-align:center;min-width:80px;"></td>
        <td contenteditable="true" data-field="instruction_no" style="vertical-align:middle;text-align:center;min-width:80px;"></td>
        <td contenteditable="true" data-field="product_name" style="vertical-align:middle;text-align:center;min-width:80px;" oninput="onProductNameInput(this)"></td>
        <td contenteditable="true" data-field="spec" style="width:120px;vertical-align:middle;text-align:center;"></td>
        <td contenteditable="true" data-field="color" style="width:120px;vertical-align:middle;text-align:center;"></td>
        <td contenteditable="true" data-field="unit" style="width:100px;vertical-align:middle;text-align:center;"></td>
        <td contenteditable="true" data-field="quantity" class="number-cell" style="width:120px;vertical-align:middle;text-align:right;" oninput="recalcDelivery()"></td>
        <td contenteditable="true" data-field="unit_price" class="number-cell" style="width:120px;vertical-align:middle;text-align:right;" oninput="recalcDelivery()"></td>
        <td contenteditable="true" data-field="dyeing_fee" class="number-cell" style="width:120px;vertical-align:middle;text-align:right;" oninput="recalcDelivery()"></td>
        <td style="text-align:right;font-family:var(--font-mono);color:var(--text-secondary);vertical-align:middle;" class="amount-cell">¥0.00</td>
        <td style="width:200px;text-align:center;vertical-align:middle;"><button class="btn-icon btn-red" onclick="deleteDeliveryRow(${newIdx})">🗑️</button><button class="btn-icon-add" onclick="addDeliveryItemRow()">+</button></td>
    `;
    tbody.appendChild(tr);
    tr.querySelector('[contenteditable]')?.focus();
}

function deleteDeliveryRow(idx) {
    const tbody = document.getElementById('deliveryItems');
    const rows = tbody.querySelectorAll('tr');
    if (rows.length <= 1) return;
    rows[idx].remove();
    renumberDeliveryRows();
    recalcDelivery();
}

function deleteLastDeliveryRow() {
    const tbody = document.getElementById('deliveryItems');
    const rows = tbody.querySelectorAll('tr');
    if (rows.length <= 1) return;
    rows[rows.length - 1].remove();
    recalcDelivery();
}

function renumberDeliveryRows() {
    const tbody = document.getElementById('deliveryItems');
    const rows = tbody.querySelectorAll('tr');
    rows.forEach((row, i) => {
        row.querySelector('td').textContent = i + 1;
    });
}

function recalcDelivery() {
    const tbody = document.getElementById('deliveryItems');
    if (!tbody) return;
    const rows = tbody.querySelectorAll('tr');
    let total = 0;
    rows.forEach((row, i) => {
        const quantity = parseFloat(row.querySelector('[data-field="quantity"]')?.textContent) || 0;
        const unitPrice = parseFloat(row.querySelector('[data-field="unit_price"]')?.textContent) || 0;
        const dyeingFee = parseFloat(row.querySelector('[data-field="dyeing_fee"]')?.textContent) || 0;
        const amount = quantity * unitPrice + dyeingFee;
        const amountCell = row.querySelector('.amount-cell');
        if (amountCell) amountCell.textContent = formatMoney(amount);
        total += amount;
    });
    const totalEl = document.getElementById('deliveryTotal');
    if (totalEl) totalEl.textContent = formatMoney(total);
}

async function saveDelivery(id) {
    const customerSelect = document.getElementById('deliveryCustomer');
    const dateInput = document.getElementById('deliveryDate');
    const remarkInput = document.getElementById('deliveryRemark');
    const rows = document.querySelectorAll('#deliveryItems tr');

    if (!customerSelect?.value) {
        showToast('请选择客户', 'error');
        return;
    }

    const items = [];
    rows.forEach((row, i) => {
        const cells = row.querySelectorAll('[data-field]');
        const getVal = (field) => (row.querySelector(`[data-field="${field}"]`)?.textContent?.trim()) || '';
        const quantity = parseFloat(getVal('quantity')) || 0;
        const unitPrice = parseFloat(getVal('unit_price')) || 0;
        const dyeingFee = parseFloat(getVal('dyeing_fee')) || 0;

        items.push({
            line_no: i + 1,
            order_no: getVal('order_no'),
            instruction_no: getVal('instruction_no'),
            product_name: getVal('product_name'),
            spec: getVal('spec'),
            color: getVal('color'),
            unit: getVal('unit'),
            quantity: quantity,
            unit_price: unitPrice,
            dyeing_fee: dyeingFee,
            amount: quantity * unitPrice + dyeingFee
        });
    });

    const data = {
        customer_id: parseInt(customerSelect?.value) || 0,
        customer_name: customerSelect?.selectedOptions[0]?.textContent || '',
        contact: customerSelect?.selectedOptions[0]?.dataset?.contact || '',
        delivery_date: dateInput?.value || '',
        remark: remarkInput?.value || '',
        items: items
    };
    
    try {
        const res = id ? await apiPut(`/deliveries/${id}`, data) : await apiPost('/deliveries', data);
        if (res.ok) {
            const result = await res.json();
            showToast('保存成功');
            loadPage('delivery-new', { id: result.id, readonly: true });
        } else {
            const err = await res.json();
            showToast(err.detail || '保存失败');
        }
    } catch (err) {
        showToast('网络错误');
    }
}

function editDelivery(id) {
    loadPage('delivery-new', { id: id, readonly: false });
}

// ==================== 打印导出 ====================
function printQuotation(type, id) {
    const token = localStorage.getItem('token') || '';
    const url = `/print/${type}/${id}?token=${encodeURIComponent(token)}`;
    window.open(url, '_blank');
}

async function exportQuotation(type, id) {
    try {
        const token = localStorage.getItem('token') || '';
        const resp = await fetch(`/api/${type}s/${id}`, {
            headers: { 'Authorization': 'Bearer ' + token }
        });
        if (!resp.ok) {
            showToast('获取数据失败');
            return;
        }
        const data = await resp.json();
        let filename = '';
        if (type === 'quotation') {
            const productName = data.items && data.items[0] ? data.items[0].product_name : '报价';
            filename = `${data.customer_name}-${productName}-报价.pdf`;
        } else if (type === 'delivery') {
            const productName = data.items && data.items[0] ? data.items[0].product_name : '送货单';
            filename = `${data.customer_name}-${productName}-送货单.pdf`;
        }
        const exportUrl = `/export/${type}/${id}?token=${encodeURIComponent(token)}`;
        const result = await window.pywebview.api.export_pdf(exportUrl, filename, '导出');
        if (!result.success) {
            showToast(result.detail || '导出失败');
        }
    } catch (err) {
        showToast('导出失败: ' + (err.message || err));
    }
}

// ==================== 送货单品名自动补全与填充 ====================
let _productLookupTimer = null;
let _productDropdown = null;

function closeProductDropdown() {
    if (_productDropdown) {
        _productDropdown.remove();
        _productDropdown = null;
    }
}

// 点击其他地方关闭下拉
document.addEventListener('click', (e) => {
    if (_productDropdown && !_productDropdown.contains(e.target)) {
        closeProductDropdown();
    }
});

async function onProductNameInput(el) {
    clearTimeout(_productLookupTimer);
    closeProductDropdown();
    const name = el.textContent.trim();
    if (!name) return;
    _productLookupTimer = setTimeout(() => searchProductNames(el), 300);
}

async function searchProductNames(el) {
    const name = el.textContent.trim();
    if (!name) return;
    try {
        const res = await fetch(`/api/delivery-product-search?q=${encodeURIComponent(name)}`);
        const products = await res.json();
        if (products.length === 0) return;

        if (products.length === 1) {
            // 唯一匹配 → 自动补全品名并填充
            el.textContent = products[0];
            fillProductFields(el, products[0]);
            return;
        }

        // 多个匹配 → 显示下拉列表
        showProductDropdown(el, products);
    } catch (e) {
        // 静默失败
    }
}

function showProductDropdown(el, products) {
    closeProductDropdown();
    const rect = el.getBoundingClientRect();

    const dropdown = document.createElement('div');
    dropdown.style.cssText = `
        position:fixed; left:${rect.left}px; top:${rect.bottom}px;
        min-width:${Math.max(rect.width, 150)}px;
        background:#fff; border:1px solid #ccc; border-radius:4px;
        box-shadow:0 2px 8px rgba(0,0,0,0.15); z-index:9999;
        max-height:200px; overflow-y:auto;
    `;

    products.forEach(p => {
        const item = document.createElement('div');
        item.textContent = p;
        item.style.cssText = 'padding:6px 12px;cursor:pointer;font-size:13px;';
        item.onmouseenter = () => item.style.background = '#f0f0f0';
        item.onmouseleave = () => item.style.background = '';
        item.onclick = () => {
            el.textContent = p;
            closeProductDropdown();
            fillProductFields(el, p);
        };
        dropdown.appendChild(item);
    });

    document.body.appendChild(dropdown);
    _productDropdown = dropdown;
}

async function fillProductFields(el, productName) {
    try {
        const res = await fetch(`/api/delivery-item-lookup/${encodeURIComponent(productName)}`);
        const data = await res.json();
        if (!data.found) return;

        const row = el.closest('tr');
        if (data.spec) row.querySelector('[data-field="spec"]').textContent = data.spec;
        if (data.color) row.querySelector('[data-field="color"]').textContent = data.color;
        if (data.unit) row.querySelector('[data-field="unit"]').textContent = data.unit;
        if (data.unit_price) row.querySelector('[data-field="unit_price"]').textContent = data.unit_price;
        recalcDelivery();
    } catch (e) {
        // 静默失败
    }
}

// ==================== 送货单列表（对账单管理页面前需要） ====================
async function renderDeliveries() {
    const content = document.getElementById('mainContent');
    
    try {
        const res = await apiGet('/deliveries');
        const deliveries = await res.json();
        
        let rows = deliveries.map((d, i) => {
            const firstItem = d.items && d.items.length > 0 ? d.items[0] : {};
            return `
                <tr ondblclick="viewDelivery(${d.id})" style="cursor:pointer;">
                    <td>${i + 1}</td>
                    <td>${d.delivery_no}</td>
                    <td>${d.customer_name}</td>
                    <td>${firstItem.product_name || ''}</td>
                    <td>${firstItem.spec || ''}</td>
                    <td style="text-align:right;">${firstItem.unit_price ? formatMoney(firstItem.unit_price) : ''}</td>
                    <td style="text-align:right;">${firstItem.quantity || ''}</td>
                    <td>${d.delivery_date}</td>
                    <td><span class="status-badge submitted">已提交</span></td>
                    <td>
                        <button class="btn btn-ghost btn-sm" onclick="viewDelivery(${d.id})">查看</button>
                        <button class="btn btn-red btn-sm" onclick="event.stopPropagation();deleteDeliveryConfirm(${d.id})">删除</button>
                    </td>
                </tr>
            `;
        }).join('');
        
        content.innerHTML = `
            <h2 class="page-title">送货单管理</h2>
            <div class="filter-bar">
                <select class="form-select" id="filterCustomer" onchange="filterDeliveries()">
                    <option value="">全部客户</option>
                </select>
            </div>
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>序号</th>
                            <th>送货单号</th>
                            <th>客户名称</th>
                            <th>品名</th>
                            <th>规格</th>
                            <th>单价</th>
                            <th>数量</th>
                            <th>送货日期</th>
                            <th>状态</th>
                            <th>操作</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows || '<tr><td colspan="10" style="padding:40px;color:#86868b;">暂无送货单</td></tr>'}
                    </tbody>
                </table>
                <div class="summary-bar">
                    <span>共<span style="font-weight:600;">${deliveries.length}</span>条记录</span>
                </div>
            </div>
        `;
        
        loadCustomerFilter();
    } catch (err) {
        content.innerHTML = '<div class="card" style="text-align:center;padding:60px;color:#86868b;">加载失败</div>';
    }
}

async function filterDeliveries() {
    const customer = document.getElementById('filterCustomer')?.value || '';
    const res = await apiGet(`/deliveries?customer_name=${customer}`);
    const deliveries = await res.json();
    const tbody = document.querySelector('.table-container tbody');
    let rows = deliveries.map((d, i) => {
        const firstItem = d.items && d.items.length > 0 ? d.items[0] : {};
        return `
            <tr ondblclick="viewDelivery(${d.id})" style="cursor:pointer;">
                <td>${i + 1}</td>
                <td>${d.delivery_no}</td>
                <td>${d.customer_name}</td>
                <td>${firstItem.product_name || ''}</td>
                <td>${firstItem.spec || ''}</td>
                <td style="text-align:right;">${firstItem.unit_price ? formatMoney(firstItem.unit_price) : ''}</td>
                <td style="text-align:right;">${firstItem.quantity || ''}</td>
                <td>${d.delivery_date}</td>
                <td><span class="status-badge submitted">已提交</span></td>
                <td>
                    <button class="btn btn-ghost btn-sm" onclick="viewDelivery(${d.id})">查看</button>
                    <button class="btn btn-red btn-sm" onclick="event.stopPropagation();deleteDeliveryConfirm(${d.id})">删除</button>
                </td>
            </tr>
        `;
    }).join('');
    tbody.innerHTML = rows || '<tr><td colspan="10" style="padding:40px;color:#86868b;">暂无送货单</td></tr>';
}

function viewDelivery(id) {
    loadPage('delivery-new', { id: id, readonly: true });
}

function deleteDeliveryConfirm(id) {
    showConfirm('确定要删除该送货单吗？删除后不可恢复。', async () => {
        const res = await apiDelete(`/deliveries/${id}`);
        if (res.ok) {
            showToast('删除成功');
            renderDeliveries();
        } else {
            showToast('删除失败');
        }
    });
}

// ==================== 对账单管理 ====================
async function renderReconciliations() {
    const content = document.getElementById('mainContent');
    
    try {
        const res = await apiGet('/reconciliations');
        const data = await res.json();

        let rows = data.map((r, i) => {
            const match = r.bill_month.match(/(\d+)年(\d+)月/);
            const year = match ? match[1] : '';
            const month = match ? match[2] : '';
            return `
                <tr ondblclick="viewReconciliation('${r.customer_name}', '${r.bill_month}')" style="cursor:pointer;">
                    <td style="text-align:center;vertical-align:middle;">${i + 1}</td>
                    <td style="text-align:center;vertical-align:middle;">${r.customer_name}</td>
                    <td style="text-align:center;vertical-align:middle;">${r.bill_month}</td>
                    <td style="text-align:center;vertical-align:middle;font-family:var(--font-mono);">${formatMoney(r.total_amount)}</td>
                    <td style="text-align:center;vertical-align:middle;">
                        <button class="btn btn-primary btn-sm" onclick="printReconciliation('${r.customer_name}', ${year}, ${month})">打印</button>
                        <button class="btn btn-ghost btn-sm" onclick="viewReconciliation('${r.customer_name}', '${r.bill_month}')">查看</button>
                        <button class="btn btn-ghost btn-sm" onclick="exportReconciliation('${r.customer_name}', ${year}, ${month})">导出</button>
                    </td>
                </tr>
            `;
        }).join('');

        content.innerHTML = `
            <h2 class="page-title">对账单管理</h2>
            <div class="filter-bar">
                <select class="form-select" id="filterRecMonth" onchange="refreshReconciliations()" style="text-align:center;">
                    <option value="">全部月份</option>
                </select>
                <select class="form-select" id="filterRecCustomer" onchange="refreshReconciliations()" style="text-align:center;">
                    <option value="">全部客户</option>
                </select>
            </div>
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th style="text-align:center;vertical-align:middle;">序号</th>
                            <th style="text-align:center;vertical-align:middle;">客户名称</th>
                            <th style="text-align:center;vertical-align:middle;">账单年月</th>
                            <th style="text-align:center;vertical-align:middle;">总金额</th>
                            <th style="text-align:center;vertical-align:middle;">操作</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows || '<tr><td colspan="5" style="padding:40px;color:#86868b;">暂无对账单</td></tr>'}
                    </tbody>
                </table>
                <div class="summary-bar">
                    <span>共<span style="font-weight:600;">${data.length}</span>条记录</span>
                </div>
            </div>
        `;
        
        loadCustomerFilterForRec();
    } catch (err) {
        content.innerHTML = '<div class="card" style="text-align:center;padding:60px;color:#86868b;">加载失败</div>';
    }
}

async function loadCustomerFilterForRec() {
    try {
        const res = await apiGet('/customers');
        const customers = await res.json();
        const select = document.getElementById('filterRecCustomer');
        if (select) {
            customers.forEach(c => {
                const option = document.createElement('option');
                option.value = c.name;
                option.textContent = c.name;
                select.appendChild(option);
            });
        }
    } catch (err) {}
}

async function refreshReconciliations() {
    const customer = document.getElementById('filterRecCustomer')?.value || '';
    const params = new URLSearchParams();
    if (customer) params.append('customer_name', customer);
    
    const res = await apiGet(`/reconciliations?${params.toString()}`);
    const data = await res.json();
    const tbody = document.querySelector('.table-container tbody');
    
    let rows = data.map((r, i) => {
        return `
            <tr onclick="viewReconciliation('${r.customer_name}', '${r.bill_month}')" style="cursor:pointer;">
                <td style="text-align:center;vertical-align:middle;">${i + 1}</td>
                <td style="text-align:center;vertical-align:middle;">${r.customer_name}</td>
                <td style="text-align:center;vertical-align:middle;">${r.bill_month}</td>
                <td style="text-align:center;vertical-align:middle;font-family:var(--font-mono);">${formatMoney(r.total_amount)}</td>
            </tr>
        `;
    }).join('');

    tbody.innerHTML = rows || '<tr><td colspan="4" style="padding:40px;color:#86868b;">暂无对账单</td></tr>';
}

async function viewReconciliation(customerName, billMonth) {
    // 解析 2026年04月 → year=2026 month=4
    const match = billMonth.match(/(\d+)年(\d+)月/);
    if (!match) return;
    const year = parseInt(match[1]);
    const month = parseInt(match[2]);

    const content = document.getElementById('mainContent');
    content.innerHTML = '<div style="text-align:center;padding:60px;color:#86868b;">加载中...</div>';

    try {
        const res = await apiGet(`/reconciliations/detail?customer_name=${customerName}&year=${year}&month=${month}`);
        const detail = await res.json();

        let itemsHtml = detail.items.map((item, i) => `
            <tr data-item-id="${item.id}" data-delivery-id="${item.delivery_id}">
                <td style="vertical-align:middle;text-align:center;">${i + 1}</td>
                <td contenteditable="true" data-field="order_no" style="vertical-align:middle;text-align:center;min-width:80px;">${item.order_no || ''}</td>
                <td contenteditable="true" data-field="instruction_no" style="vertical-align:middle;text-align:center;min-width:80px;">${item.instruction_no || ''}</td>
                <td contenteditable="true" data-field="delivery_date" style="vertical-align:middle;text-align:center;min-width:80px;">${item.delivery_date || ''}</td>
                <td contenteditable="true" data-field="delivery_note_no" style="vertical-align:middle;text-align:center;min-width:80px;">${item.delivery_note_no || ''}</td>
                <td contenteditable="true" data-field="product_name" style="vertical-align:middle;text-align:center;min-width:80px;" oninput="onProductNameInput(this)">${item.product_name || ''}</td>
                <td contenteditable="true" data-field="spec" style="vertical-align:middle;text-align:center;min-width:60px;">${item.spec || ''}</td>
                <td contenteditable="true" data-field="color" style="vertical-align:middle;text-align:center;min-width:60px;">${item.color || ''}</td>
                <td contenteditable="true" data-field="unit" style="vertical-align:middle;text-align:center;min-width:50px;">${item.unit || ''}</td>
                <td contenteditable="true" data-field="quantity" style="vertical-align:middle;text-align:right;min-width:60px;">${item.quantity || 0}</td>
                <td contenteditable="true" data-field="unit_price" style="vertical-align:middle;text-align:right;min-width:60px;">${item.unit_price || 0}</td>
                <td contenteditable="true" data-field="dyeing_fee" style="vertical-align:middle;text-align:right;min-width:60px;">${item.dyeing_fee || 0}</td>
                <td style="text-align:right;font-family:var(--font-mono);vertical-align:middle;">${formatMoney(item.amount || 0)}</td>
                <td style="vertical-align:middle;text-align:center;display:flex;justify-content:center;gap:8px;">
                    <button class="btn btn-primary btn-sm" onclick="printReconciliationItem('${customerName}', ${year}, ${month}, ${item.id})">打印</button>
                    <button class="btn btn-ghost btn-sm" onclick="exportReconciliationItem('${customerName}', ${year}, ${month}, ${item.id})">导出</button>
                    <button class="btn btn-red btn-sm" onclick="deleteReconciliationRow(this, ${item.id})">删除</button>
                </td>
            </tr>
        `).join('');

        content.innerHTML = `
            <div class="page-header">
                <span class="back-link" onclick="renderReconciliations()">← 返回列表</span>
            </div>
            <h2 class="page-title">对账单明细</h2>
            <p style="margin-bottom:16px;">客户: <strong>${customerName}</strong> | 对账月份: <strong>${billMonth}</strong></p>

            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th style="text-align:center;vertical-align:middle;">序号</th>
                            <th style="text-align:center;vertical-align:middle;">订单号</th>
                            <th style="text-align:center;vertical-align:middle;">指令号</th>
                            <th style="text-align:center;vertical-align:middle;">送货日期</th>
                            <th style="text-align:center;vertical-align:middle;">送货单号</th>
                            <th style="text-align:center;vertical-align:middle;">品名</th>
                            <th style="text-align:center;vertical-align:middle;">规格</th>
                            <th style="text-align:center;vertical-align:middle;">颜色</th>
                            <th style="text-align:center;vertical-align:middle;">单位</th>
                            <th style="text-align:right;vertical-align:middle;">数量</th>
                            <th style="text-align:right;vertical-align:middle;">单价/码</th>
                            <th style="text-align:right;vertical-align:middle;">染费</th>
                            <th style="text-align:right;vertical-align:middle;">金额</th>
                            <th style="text-align:center;vertical-align:middle;">操作</th>
                        </tr>
                    </thead>
                    <tbody id="reconciliationItems">
                        ${itemsHtml || '<tr><td colspan="14" style="padding:40px;color:#86868b;">暂无明细</td></tr>'}
                    </tbody>
                </table>
                <div class="summary-bar">
                    <span>合计: <span class="amount">${formatMoney(detail.total_amount)}</span></span>
                    <span>合计大写: ${numberToChinese(detail.total_amount)}</span>
                </div>
            </div>

            <div class="btn-group">
                <button class="btn btn-primary" onclick="saveReconciliation('${customerName}', ${year}, ${month})">保存</button>
            </div>
        `;

    } catch (err) {
        content.innerHTML = '<div class="card" style="text-align:center;padding:60px;color:#86868b;">加载失败</div>';
    }
}

function deleteReconciliationRow(btn, itemId) {
    showConfirm('确定要删除该行吗？', async () => {
        try {
            const res = await apiDelete(`/delivery-items/${itemId}`);
            const result = await res.text();
            if (res.ok) {
                const row = btn.closest('tr');
                row.remove();
                // 重新编号
                document.querySelectorAll('#reconciliationItems tr').forEach((tr, i) => {
                    tr.querySelector('td').textContent = i + 1;
                });
                showToast('删除成功', 'success');
            } else {
                showToast('删除失败: ' + result, 'error');
            }
        } catch (err) {
            showToast('删除失败: ' + err.message, 'error');
        }
    });
}

async function saveReconciliation(customerName, year, month) {
    const rows = document.querySelectorAll('#reconciliationItems tr');
    const updates = [];

    rows.forEach((row, i) => {
        const itemId = row.dataset.itemId;
        if (!itemId) return;

        const data = { id: parseInt(itemId) };
        row.querySelectorAll('[data-field]').forEach(cell => {
            const field = cell.dataset.field;
            if (field) {
                data[field] = cell.textContent.trim();
            }
        });
        updates.push(data);
    });

    try {
        const res = await apiPut('/delivery-items/batch', { items: updates });
        const result = await res.text();
        if (res.ok) {
            showToast('保存成功', 'success');
        } else {
            showToast('保存失败: ' + result, 'error');
        }
    } catch (err) {
        showToast('保存失败: ' + err.message, 'error');
    }
}

function deleteReconciliationConfirm(customerName, billMonth) {
    showConfirm(`确定要删除 ${customerName} ${billMonth} 的对账单吗？`, () => {
        showToast('暂不支持直接删除对账单，请删除对应的送货单');
    });
}

function editReconciliation(customerName, year, month) {
    // 跳转到送货单编辑（对账单由送货单组成）
    renderDeliveries();
}

// ==================== 收款查询 ====================
async function renderPayments() {
    const content = document.getElementById('mainContent');
    const now = new Date();
    const year = now.getFullYear();
    
    try {
        const res = await apiGet(`/payments/computed?year=${year}`);
        const payments = await res.json();

        // 按客户分组
        const customerMap = {};
        payments.forEach(p => {
            if (!customerMap[p.customer_name]) {
                customerMap[p.customer_name] = {};
            }
            customerMap[p.customer_name][p.month] = p;
        });

        const months = Array.from({ length: 12 }, (_, i) => i + 1);

        let rows = Object.keys(customerMap).map((name, i) => {
            let monthCells = months.map(m => {
                const p = customerMap[name][m];
                if (!p) return '<td style="text-align:center;"></td>';

                const unpaid = p.total_amount - p.paid_amount;
                let bgColor = '';
                // 使用 computed_status 基于账期计算的实际状态
                if (p.computed_status === 'paid') {
                    bgColor = 'background:#d4f5dc;color:var(--green);';
                } else if (p.computed_status === 'overdue') {
                    bgColor = 'background:#ffe0e0;color:var(--red);';
                } else if (p.computed_status === 'soon') {
                    bgColor = 'background:#fff3e0;color:var(--orange);';
                } else {
                    // pending - 未到期的未付款，显示绿色背景但文字非绿色
                    bgColor = 'background:#f5f5f5;color:var(--text-secondary);';
                }

                return `<td style="text-align:center;font-family:var(--font-mono);${bgColor};cursor:pointer;"
                    oncontextmenu="event.preventDefault();showPaymentMenu(event, ${p.id}, ${p.total_amount}, ${p.paid_amount})">
                    ${formatMoney(p.total_amount)}
                </td>`;
            }).join('');

            return `
                <tr>
                    <td style="text-align:center;vertical-align:middle;">${i + 1}</td>
                    <td style="text-align:center;vertical-align:middle;">${year}</td>
                    <td style="text-align:center;vertical-align:middle;">${name}</td>
                    ${monthCells}
                </tr>
            `;
        }).join('');
        
        const totalAmount = payments.reduce((s, p) => s + p.total_amount, 0);
        const totalPaid = payments.reduce((s, p) => s + p.paid_amount, 0);
        // 只统计真正逾期(computed_status=overdue)的未收金额
        const totalOverdue = payments.reduce((s, p) => {
            if (p.computed_status === 'overdue') {
                return s + (p.total_amount - p.paid_amount);
            }
            return s;
        }, 0);
        
        content.innerHTML = `
            <h2 class="page-title">收款记录管理</h2>
            <div class="filter-bar">
                <label>年份:</label>
                <select class="form-select" id="paymentYear" onchange="changePaymentYear()">
                    <option value="2024">2024</option>
                    <option value="2025">2025</option>
                    <option value="2026" selected>2026</option>
                    <option value="2027">2027</option>
                </select>
            </div>
            <div class="table-container" style="overflow-x:auto;">
                <table>
                    <thead>
                        <tr>
                            <th style="text-align:center;vertical-align:middle;">序号</th>
                            <th style="text-align:center;vertical-align:middle;">年份</th>
                            <th style="text-align:center;vertical-align:middle;">客户</th>
                            ${months.map(m => `<th style="text-align:center;vertical-align:middle;">${m}月</th>`).join('')}
                        </tr>
                    </thead>
                    <tbody>
                        ${rows || '<tr><td colspan="15" style="padding:40px;color:#86868b;">暂无收款记录</td></tr>'}
                    </tbody>
                </table>
                <div class="summary-bar">
                    <span>年度收款总额(¥): <span class="amount">${formatMoney(totalAmount)}</span></span>
                    <span>已收金额(¥): <span class="amount">${formatMoney(totalPaid)}</span></span>
                    <span>到期未收款总额(¥): <span class="amount red">${formatMoney(totalOverdue)}</span></span>
                </div>
            </div>
            <p style="margin-top:12px;font-size:12px;color:var(--text-secondary);">
                提示: 右键点击金额格子标记收款状态
                &nbsp;|&nbsp;
                <span style="display:inline-block;width:16px;height:16px;background:#d4f5dc;border-radius:4px;vertical-align:middle;"></span> 已结清
                &nbsp;
                <span style="display:inline-block;width:16px;height:16px;background:#ffe0e0;border-radius:4px;vertical-align:middle;"></span> 逾期未收
                &nbsp;
                <span style="display:inline-block;width:16px;height:16px;background:#fff3e0;border-radius:4px;vertical-align:middle;"></span> 即将到期
                &nbsp;
                <span style="display:inline-block;width:16px;height:16px;background:#f5f5f5;border-radius:4px;vertical-align:middle;"></span> 未到期
            </p>
        `;
    } catch (err) {
        content.innerHTML = '<div class="card" style="text-align:center;padding:60px;color:#86868b;">加载失败</div>';
    }
}

async function changePaymentYear() {
    const year = document.getElementById('paymentYear').value;
    const res = await apiGet(`/payments/computed?year=${year}`);
    const payments = await res.json();

    // 重建行数据
    const customerMap = {};
    payments.forEach(p => {
        if (!customerMap[p.customer_name]) customerMap[p.customer_name] = {};
        customerMap[p.customer_name][p.month] = p;
    });

    const months = Array.from({ length: 12 }, (_, i) => i + 1);
    const tbody = document.querySelector('.table-container tbody');

    let rows = Object.keys(customerMap).map((name, i) => {
        let monthCells = months.map(m => {
            const p = customerMap[name][m];
            if (!p) return '<td style="text-align:center;"></td>';

            let bgColor = '';
            if (p.computed_status === 'paid') bgColor = 'background:#d4f5dc;color:var(--green);';
            else if (p.computed_status === 'overdue') bgColor = 'background:#ffe0e0;color:var(--red);';
            else if (p.computed_status === 'soon') bgColor = 'background:#fff3e0;color:var(--orange);';
            else bgColor = 'background:#f5f5f5;color:var(--text-secondary);';

            return `<td style="text-align:right;font-family:var(--font-mono);${bgColor};cursor:pointer;"
                oncontextmenu="event.preventDefault();showPaymentMenu(event, ${p.id}, ${p.total_amount}, ${p.paid_amount})">
                ${formatMoney(p.total_amount)}
            </td>`;
        }).join('');

        return `<tr><td>${i + 1}</td><td>${year}</td><td>${name}</td>${monthCells}</tr>`;
    }).join('');

    tbody.innerHTML = rows || '<tr><td colspan="15" style="padding:40px;color:#86868b;">暂无收款记录</td></tr>';

    const totalAmount = payments.reduce((s, p) => s + p.total_amount, 0);
    const totalPaid = payments.reduce((s, p) => s + p.paid_amount, 0);
    const totalOverdue = payments.reduce((s, p) => {
        if (p.computed_status === 'overdue') return s + (p.total_amount - p.paid_amount);
        return s;
    }, 0);

    const summary = document.querySelector('.summary-bar');
    summary.innerHTML = `
        <span>年度收款总额(¥): <span class="amount">${formatMoney(totalAmount)}</span></span>
        <span>已收金额(¥): <span class="amount">${formatMoney(totalPaid)}</span></span>
        <span>到期未收款总额(¥): <span class="amount red">${formatMoney(totalOverdue)}</span></span>
    `;
}

function showPaymentMenu(e, paymentId, totalAmount, paidAmount) {
    const items = [
        { 
            label: '已结清', 
            action: 'paid', 
            callback: () => updatePayment(paymentId, 'paid', totalAmount) 
        },
        { 
            label: `已收 [当前: ${formatMoney(paidAmount)}]`, 
            action: 'partial', 
            callback: () => {
                const amount = prompt('请输入已收金额:', paidAmount);
                if (amount !== null) {
                    const val = parseFloat(amount);
                    if (!isNaN(val) && val >= 0 && val <= totalAmount) {
                        updatePayment(paymentId, val >= totalAmount ? 'paid' : 'partial', val);
                    } else {
                        showToast('请输入有效金额');
                    }
                }
            }
        },
    ];
    showContextMenu(e.clientX, e.clientY, items);
}

async function updatePayment(paymentId, status, paidAmount) {
    const data = { status: status, paid_amount: paidAmount };
    const res = await apiPut(`/payments/${paymentId}`, data);
    if (res.ok) {
        showToast('收款状态已更新');
        changePaymentYear();
    } else {
        showToast('更新失败');
    }
}
// ==================== 资料设置 ====================
async function renderSettings() {
    const content = document.getElementById('mainContent');
    const isAdmin = currentUser.role === 'admin';
    
    if (!isAdmin) {
        // 普通用户：只显示客户资料
        content.innerHTML = '<div style="text-align:center;padding:60px;color:#86868b;">加载中...</div>';
        await renderCustomerSettings();
        return;
    }
    
    // 管理员：标签页布局
    content.innerHTML = `
        <h2 class="page-title">系统设置</h2>
        <div style="display:flex;flex-direction:column;">
            <div class="tab-bar" id="settingsTabBar" style="display:flex;gap:4px;margin-bottom:20px;border-bottom:1px solid var(--border);padding-bottom:0;">
                <button class="tab-btn active" data-tab="customer" onclick="switchSettingsTab('customer')" style="color:var(--red);">客户资料</button>
                <button class="tab-btn" data-tab="company" onclick="switchSettingsTab('company')" style="color:var(--red);">公司资料</button>
            </div>
            <div id="settingsTabContent">
                <div id="customerTabContent">
                    <h3 style="margin-bottom:16px;">客户管理</h3>
                    <div class="table-container" style="margin-bottom:12px;">
                        <table>
                            <thead>
                                <tr>
                                    <th>序号</th>
                                    <th>客户名称</th>
                                    <th>联系人</th>
                                    <th>联系电话</th>
                                    <th>地址</th>
                                    <th>账期(天)</th>
                                </tr>
                            </thead>
                            <tbody id="customerManagementTable"></tbody>
                        </table>
                    </div>
                    <div style="display:flex;justify-content:flex-end;gap:8px;">
                        <button class="btn btn-primary btn-sm" onclick="addCustomerRow()">+ 添加客户</button>
                        <button class="btn btn-primary btn-sm" onclick="saveCustomerManagement()">保存</button>
                    </div>
                </div>
                <div id="companyTabContent" style="display:none;">
                    <div style="display:flex;gap:24px;">
                        <div style="flex:1;max-width:33%;" id="companyInfoCard"></div>
                        <div style="flex:2;" id="userManagementCard"></div>
                    </div>
                </div>
            </div>
        </div>
    `;

    // 加载数据
    await loadCustomerTable();
    const companyHTML = await getSystemSettingsHTML();
    const userHTML = await getUserManagementHTML();
    document.getElementById('companyInfoCard').innerHTML = companyHTML;
    document.getElementById('userManagementCard').innerHTML = userHTML;

    // 绑定保存按钮
    document.getElementById('btnSaveSystem')?.addEventListener('click', saveSystemSettings);
}

function switchSettingsTab(tab) {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    document.getElementById('customerTabContent').style.display = tab === 'customer' ? '' : 'none';
    document.getElementById('companyTabContent').style.display = tab === 'company' ? '' : 'none';
}

async function getSystemSettingsHTML() {
    let company = companyInfo;
    if (!company) {
        try {
            const res = await apiGet('/company');
            company = await res.json();
            companyInfo = company;
        } catch (err) {}
    }
    
    return `
        <h3 style="margin-bottom:16px;">系统基本设置</h3>
        <div class="form-group" style="margin-bottom:12px;">
            <label>系统名称:</label>
            <input class="form-input" id="systemName" value="${company?.system_name || ''}" style="width:100%;margin-top:4px;">
        </div>
        <div class="form-group" style="margin-bottom:12px;">
            <label>公司名称:</label>
            <input class="form-input" id="companyName" value="${company?.company_name || ''}" style="width:100%;margin-top:4px;">
        </div>
        <div class="form-group" style="margin-bottom:12px;">
            <label>公司拼音:</label>
            <input class="form-input" id="companyPinyin" value="${company?.company_pinyin || ''}" style="width:100%;margin-top:4px;">
        </div>
        <div class="form-group" style="margin-bottom:12px;">
            <label style="display:inline-block;vertical-align:top;">图片:</label>
            <div style="display:flex;gap:24px;align-items:flex-start;margin-top:4px;">
                <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
                    <div style="width:120px;height:120px;border:2px dashed var(--border);border-radius:12px;display:flex;align-items:center;justify-content:center;background:var(--bg);overflow:hidden;">
                        ${company?.logo_path ? `<img src="${company.logo_path}" style="width:100%;height:100%;object-fit:contain;">` : '<span style="color:var(--text-tertiary);">LOGO</span>'}
                    </div>
                    <input type="file" id="logoFile" accept="image/*" onchange="uploadFile('logo')" style="display:none;">
                    <button class="btn btn-secondary btn-sm" onclick="document.getElementById('logoFile').click()">上传</button>
                </div>
                <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
                    <div style="width:120px;height:120px;border:2px dashed var(--border);border-radius:12px;display:flex;align-items:center;justify-content:center;background:var(--bg);overflow:hidden;">
                        ${company?.stamp_path ? `<img src="${company.stamp_path}" style="width:100%;height:100%;object-fit:contain;">` : '<span style="color:var(--text-tertiary);">公章</span>'}
                    </div>
                    <input type="file" id="stampFile" accept="image/*" onchange="uploadFile('stamp')" style="display:none;">
                    <button class="btn btn-secondary btn-sm" onclick="document.getElementById('stampFile').click()">上传</button>
                </div>
                <input class="form-input" id="logoPath" value="${company?.logo_path || ''}" style="display:none;">
                <input class="form-input" id="stampPath" value="${company?.stamp_path || ''}" style="display:none;">
            </div>
        </div>
        <div style="display:flex;justify-content:flex-end;margin-top:20px;">
            <button class="btn btn-primary" id="btnSaveSystem">保存</button>
        </div>
    `;
}

async function uploadFile(type) {
    const input = document.getElementById(type === 'logo' ? 'logoFile' : 'stampFile');
    const file = input.files[0];
    if (!file) return;
    
    const formData = new FormData();
    formData.append('file', file);
    
    try {
        const res = await fetch(`${API}/upload`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` },
            body: formData
        });
        if (res.ok) {
            const data = await res.json();
            if (type === 'logo') {
                document.getElementById('logoPath').value = data.path;
            } else {
                document.getElementById('stampPath').value = data.path;
            }
            // 更新预览图
            const previewBox = input.parentElement.querySelector('div');
            if (previewBox) {
                previewBox.innerHTML = `<img src="${data.path}" style="width:100%;height:100%;object-fit:contain;">`;
            }
            showToast('上传成功');
        }
    } catch (err) {
        showToast('上传失败');
    }
}

async function saveSystemSettings() {
    const data = {
        system_name: document.getElementById('systemName').value,
        company_name: document.getElementById('companyName').value,
        company_pinyin: document.getElementById('companyPinyin').value,
        logo_path: document.getElementById('logoPath').value,
        stamp_path: document.getElementById('stampPath').value,
    };
    
    try {
        const res = await apiPut('/company', data);
        if (res.ok) {
            const company = await res.json();
            companyInfo = company;
            document.getElementById('titlebarTitle').textContent = company.system_name || '账单管理系统';
            showToast('保存成功');
        } else {
            showToast('保存失败');
        }
    } catch (err) {
        showToast('网络错误');
    }
}

async function getUserManagementHTML() {
    try {
        const res = await apiGet('/users');
        const users = await res.json();
        
        let rows = users.map(u => `
            <tr>
                <td>${u.realname}</td>
                <td>${u.username}</td>
                <td>******</td>
                <td>${u.role === 'admin' ? '管理员' : '普通用户'}</td>
                <td>
                    <button class="btn btn-ghost btn-sm" onclick="showEditUserForm(${u.id}, '${u.realname}', '${u.username}')">修改</button>
                    <button class="btn btn-red btn-sm" onclick="deleteUserConfirm(${u.id}, '${u.realname}')">删除</button>
                    ${u.role !== 'admin' ? `<button class="btn btn-green btn-sm" onclick="setAdmin(${u.id})">设为管理员</button>` :
                    (u.id !== currentUser.id ? `<button class="btn btn-ghost btn-sm" onclick="removeAdmin(${u.id})">取消管理员</button>` : '')}
                </td>
            </tr>
        `).join('');
        
        return `
            <h3 style="margin-bottom:16px;">员工管理</h3>
            <button class="btn btn-primary btn-sm" style="margin-bottom:12px;" onclick="showAddUserForm()">+ 添加用户</button>
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>真实姓名</th>
                            <th>登录名</th>
                            <th>密码</th>
                            <th>角色</th>
                            <th>操作</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows}
                    </tbody>
                </table>
            </div>
        `;
    } catch (err) {
        return '<p style="color:var(--text-secondary);">加载失败</p>';
    }
}

async function loadCustomerTable() {
    try {
        const res = await apiGet('/customers');
        const customers = await res.json();
        const tbody = document.getElementById('customerManagementTable');
        if (!tbody) return;

        let rows = customers.map((c, i) => `
            <tr>
                <td>${i + 1}</td>
                <td><input class="form-input editable" value="${c.name || ''}" data-field="name" data-id="${c.id}" style="width:100%;border:none;text-align:center;"></td>
                <td><input class="form-input editable" value="${c.contact || ''}" data-field="contact" data-id="${c.id}" style="width:100%;border:none;text-align:center;"></td>
                <td><input class="form-input editable" value="${c.phone || ''}" data-field="phone" data-id="${c.id}" style="width:100%;border:none;text-align:center;"></td>
                <td><input class="form-input editable" value="${c.address || ''}" data-field="address" data-id="${c.id}" style="width:100%;border:none;text-align:center;"></td>
                <td><input class="form-input editable" value="${c.payment_days || 30}" data-field="payment_days" data-id="${c.id}" style="width:60px;border:none;text-align:center;"></td>
            </tr>
        `).join('');

        // 空行用于新增
        rows += `
            <tr>
                <td>${customers.length + 1}</td>
                <td><input class="form-input editable" value="" data-field="name" data-id="new" placeholder="新客户" style="width:100%;border:none;text-align:center;"></td>
                <td><input class="form-input editable" value="" data-field="contact" data-id="new" style="width:100%;border:none;text-align:center;"></td>
                <td><input class="form-input editable" value="" data-field="phone" data-id="new" style="width:100%;border:none;text-align:center;"></td>
                <td><input class="form-input editable" value="" data-field="address" data-id="new" style="width:100%;border:none;text-align:center;"></td>
                <td><input class="form-input editable" value="30" data-field="payment_days" data-id="new" style="width:60px;border:none;text-align:center;"></td>
            </tr>
        `;

        tbody.innerHTML = rows;
    } catch (err) {
        const tbody = document.getElementById('customerManagementTable');
        if (tbody) tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-secondary);padding:20px;">加载失败</td></tr>';
    }
}

async function refreshCustomerManagement() {
    await loadCustomerTable();
}

async function getCustomerManagementHTML() {
    // 保留兼容，用于 refreshCustomerManagement 之前的逻辑
    await loadCustomerTable();
    return '';
}

async function saveCustomerManagement() {
    const rows = document.querySelectorAll('#customerManagementTable tr');
    const customers = [];

    rows.forEach(row => {
        const name = row.querySelector('[data-field="name"]')?.value?.trim();
        if (!name) return;
        customers.push({
            name: name,
            contact: row.querySelector('[data-field="contact"]')?.value || '',
            phone: row.querySelector('[data-field="phone"]')?.value || '',
            address: row.querySelector('[data-field="address"]')?.value || '',
            payment_days: parseInt(row.querySelector('[data-field="payment_days"]')?.value) || 30,
        });
    });

    try {
        const res = await apiPost('/customers/batch-save', customers);
        if (res.ok) {
            showToast('保存成功');
            refreshCustomerManagement();
        } else {
            showToast('保存失败');
        }
    } catch (err) {
        showToast('网络错误');
    }
}

async function refreshCustomerManagement() {
    const html = await getCustomerManagementHTML();
    const tab = document.getElementById('customerTabContent');
    if (tab) {
        // 只替换客户管理部分（第一个 div 内的内容）
        const wrapper = document.createElement('div');
        wrapper.innerHTML = html;
        tab.innerHTML = wrapper.innerHTML;
    }
}

async function refreshUserManagement() {
    const html = await getUserManagementHTML();
    const card = document.getElementById('userManagementCard');
    if (card) card.innerHTML = html;
}

function addCustomerRow() {
    const tbody = document.getElementById('customerManagementTable');
    if (!tbody) return;
    const rowCount = tbody.querySelectorAll('tr').length;
    const tr = document.createElement('tr');
    tr.innerHTML = `
        <td>${rowCount + 1}</td>
        <td><input class="form-input editable" value="" data-field="name" data-id="new" placeholder="新客户" style="width:100%;border:none;text-align:center;"></td>
        <td><input class="form-input editable" value="" data-field="contact" data-id="new" style="width:100%;border:none;text-align:center;"></td>
        <td><input class="form-input editable" value="" data-field="phone" data-id="new" style="width:100%;border:none;text-align:center;"></td>
        <td><input class="form-input editable" value="" data-field="address" data-id="new" style="width:100%;border:none;text-align:center;"></td>
        <td><input class="form-input editable" value="30" data-field="payment_days" data-id="new" style="width:60px;border:none;text-align:center;"></td>
    `;
    tbody.appendChild(tr);
}

async function setAdmin(userId) {
    const res = await apiPut(`/users/${userId}`, { role: 'admin' });
    if (res.ok) {
        showToast('已设为管理员');
        refreshUserManagement();
    }
}

async function removeAdmin(userId) {
    const res = await apiPut(`/users/${userId}`, { role: 'user' });
    if (res.ok) {
        showToast('已取消管理员');
        refreshUserManagement();
    }
}

function deleteUserConfirm(userId, realname) {
    showConfirm(`确定要删除用户「${realname}」吗？删除后不可恢复。`, async () => {
        try {
            const res = await apiDelete(`/users/${userId}`);
            const result = await res.text();
            if (res.ok) {
                showToast('删除成功');
                refreshUserManagement();
            } else {
                showToast('删除失败: ' + result, 'error');
            }
        } catch (err) {
            showToast('删除失败: ' + err.message, 'error');
        }
    });
}

function showAddUserForm() {
    const html = `
        <div style="padding:12px;">
            <div class="form-group" style="margin-bottom:10px;">
                <label>真实姓名:</label>
                <input class="form-input" id="newRealname" style="width:100%;margin-top:4px;">
            </div>
            <div class="form-group" style="margin-bottom:10px;">
                <label>登录名:</label>
                <input class="form-input" id="newUsername" style="width:100%;margin-top:4px;">
            </div>
            <div class="form-group" style="margin-bottom:10px;">
                <label>密码:</label>
                <input class="form-input" type="password" id="newPassword" style="width:100%;margin-top:4px;">
            </div>
            <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">
                <button class="btn btn-primary btn-sm" onclick="addUser()">确认添加</button>
            </div>
        </div>
    `;
    document.getElementById('modalBody').innerHTML = html;
    document.getElementById('modalOverlay').style.display = 'flex';
    document.getElementById('modalConfirm').style.display = 'none';
    const footer = document.querySelector('.modal-footer');
    if (footer) footer.style.display = 'none';
}

async function addUser() {
    const realname = document.getElementById('newRealname').value;
    const username = document.getElementById('newUsername').value;
    const password = document.getElementById('newPassword').value;
    
    if (!realname || !username || !password) {
        showToast('请填写所有字段');
        return;
    }
    
    const data = { realname, username, password, role: 'user' };
    const res = await apiPost('/users', data);
    if (res.ok) {
        closeModal();
        showToast('用户添加成功');
        refreshUserManagement();
    } else {
        const err = await res.json();
        showToast(err.detail || '添加失败');
    }
}

function showEditUserForm(userId, realname, username) {
    const html = `
        <div style="padding:12px;">
            <div class="form-group" style="margin-bottom:10px;">
                <label>真实姓名:</label>
                <input class="form-input" id="editRealname" value="${realname}" style="width:100%;margin-top:4px;">
            </div>
            <div class="form-group" style="margin-bottom:10px;">
                <label>登录名:</label>
                <input class="form-input" id="editUsername" value="${username}" style="width:100%;margin-top:4px;">
            </div>
            <div class="form-group" style="margin-bottom:10px;">
                <label>新密码:</label>
                <input class="form-input" type="password" id="editPassword" placeholder="留空则不修改" style="width:100%;margin-top:4px;">
            </div>
            <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">
                <button class="btn btn-primary btn-sm" onclick="editUser(${userId})">保存</button>
            </div>
        </div>
    `;
    document.getElementById('modalBody').innerHTML = html;
    document.getElementById('modalOverlay').style.display = 'flex';
    document.getElementById('modalConfirm').style.display = 'none';
    const footer = document.querySelector('.modal-footer');
    if (footer) footer.style.display = 'none';
}

async function editUser(userId) {
    const realname = document.getElementById('editRealname').value;
    const username = document.getElementById('editUsername').value;
    const password = document.getElementById('editPassword').value;

    if (!realname) {
        showToast('请填写真实姓名');
        return;
    }
    if (!username) {
        showToast('请填写登录名');
        return;
    }

    const data = { realname: realname, username: username };
    if (password) {
        data.password = password;
    }

    const res = await apiPut(`/users/${userId}`, data);
    if (res.ok) {
        closeModal();
        showToast('修改成功');
        refreshUserManagement();
    } else {
        const err = await res.json();
        showToast(err.detail || '修改失败');
    }
}

// ==================== 客户资料（普通用户） ====================
async function renderCustomerSettings() {
    const content = document.getElementById('mainContent');
    
    try {
        const res = await apiGet('/customers');
        const customers = await res.json();
        
        let rows = customers.map((c, i) => `
            <tr>
                <td>${i + 1}</td>
                <td><input class="form-input editable" value="${c.payment_days || 30}" data-field="payment_days" data-id="${c.id}" style="width:60px;border:none;text-align:center;"></td>
                <td><input class="form-input editable" value="${c.name || ''}" data-field="name" data-id="${c.id}" style="width:100%;border:none;text-align:center;"></td>
                <td><input class="form-input editable" value="${c.contact || ''}" data-field="contact" data-id="${c.id}" style="width:100%;border:none;text-align:center;"></td>
                <td><input class="form-input editable" value="${c.phone || ''}" data-field="phone" data-id="${c.id}" style="width:100%;border:none;text-align:center;"></td>
                <td><input class="form-input editable" value="${c.address || ''}" data-field="address" data-id="${c.id}" style="width:100%;border:none;text-align:center;"></td>
            </tr>
        `).join('');
        
        // 空行用于新增
        rows += `
            <tr>
                <td>${customers.length + 1}</td>
                <td><input class="form-input editable" value="30" data-field="payment_days" data-id="new" style="width:60px;border:none;text-align:center;"></td>
                <td><input class="form-input editable" value="" data-field="name" data-id="new" placeholder="新客户" style="width:100%;border:none;text-align:center;"></td>
                <td><input class="form-input editable" value="" data-field="contact" data-id="new" style="width:100%;border:none;text-align:center;"></td>
                <td><input class="form-input editable" value="" data-field="phone" data-id="new" style="width:100%;border:none;text-align:center;"></td>
                <td><input class="form-input editable" value="" data-field="address" data-id="new" style="width:100%;border:none;text-align:center;"></td>
            </tr>
        `;
        
        content.innerHTML = `
            <h2 class="page-title">客户资料</h2>
            <div class="filter-bar">
                <input class="form-input search-input" id="customerSearch" placeholder="搜索客户..." oninput="filterCustomers()">
                <button class="btn btn-secondary btn-sm" onclick="renderCustomerSettings()">刷新列表</button>
            </div>
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>序号</th>
                            <th>账期(天)</th>
                            <th>客户名称</th>
                            <th>联系人</th>
                            <th>联系电话</th>
                            <th>地址</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows}
                    </tbody>
                </table>
            </div>
            <div class="btn-group">
                <button class="btn btn-primary" onclick="saveCustomers()">保存</button>
            </div>
        `;
    } catch (err) {
        content.innerHTML = '<div class="card" style="text-align:center;padding:60px;color:#86868b;">加载失败</div>';
    }
}

function filterCustomers() {
    const keyword = document.getElementById('customerSearch')?.value?.toLowerCase() || '';
    const rows = document.querySelectorAll('.table-container tbody tr');
    rows.forEach(row => {
        const nameInput = row.querySelector('[data-field="name"]');
        const name = nameInput?.value?.toLowerCase() || '';
        row.style.display = name.includes(keyword) ? '' : 'none';
    });
}

async function saveCustomers() {
    const rows = document.querySelectorAll('.table-container tbody tr');
    const customers = [];
    
    rows.forEach(row => {
        const name = row.querySelector('[data-field="name"]')?.value?.trim();
        if (!name) return;
        const id = row.querySelector('[data-field="name"]')?.dataset?.id;
        customers.push({
            name: name,
            contact: row.querySelector('[data-field="contact"]')?.value || '',
            phone: row.querySelector('[data-field="phone"]')?.value || '',
            address: row.querySelector('[data-field="address"]')?.value || '',
            payment_days: parseInt(row.querySelector('[data-field="payment_days"]')?.value) || 30,
        });
    });
    
    try {
        const res = await apiPost('/customers/batch-save', customers);
        if (res.ok) {
            showToast('保存成功');
            renderCustomerSettings();
        } else {
            showToast('保存失败');
        }
    } catch (err) {
        showToast('网络错误');
    }
}

// ==================== 打印导出占位 ====================
function printReconciliation(customerName, year, month) {
    const token = localStorage.getItem('token') || '';
    const url = `/print/reconciliation?customer=${customerName}&year=${year}&month=${month}&token=${encodeURIComponent(token)}`;
    window.open(url, '_blank');
}

async function exportReconciliation(customerName, year, month) {
    const token = localStorage.getItem('token') || '';
    const monthStr = month.toString().padStart(2, '0');
    const filename = `${customerName}-${year}年${month}月-对账单.pdf`;
    const url = `/export/reconciliation?customer=${customerName}&year=${year}&month=${month}&token=${encodeURIComponent(token)}`;
    try {
        const result = await window.pywebview.api.export_pdf(url, filename, '导出');
        if (!result.success) {
            showToast(result.detail || '导出失败');
        }
    } catch (err) {
        showToast('导出失败: ' + (err.message || err));
    }
}

function printReconciliationItem(customerName, year, month, itemId) {
    const token = localStorage.getItem('token') || '';
    const row = document.querySelector(`tr[data-item-id="${itemId}"]`);
    const deliveryId = row ? row.dataset.deliveryId : null;
    if (deliveryId) {
        const url = `/print/delivery/${deliveryId}?token=${encodeURIComponent(token)}`;
        window.open(url, '_blank');
    }
}

async function exportReconciliationItem(customerName, year, month, itemId) {
    const token = localStorage.getItem('token') || '';
    const row = document.querySelector(`tr[data-item-id="${itemId}"]`);
    const deliveryId = row ? row.dataset.deliveryId : null;
    if (deliveryId) {
        const resp = await fetch(`/api/deliveries/${deliveryId}`, {
            headers: { 'Authorization': 'Bearer ' + token }
        });
        const data = await resp.json();
        const productName = data.items && data.items[0] ? data.items[0].product_name : '送货单';
        const filename = `${data.customer_name}-${productName}-送货单.pdf`;
        const exportUrl = `/export/delivery/${deliveryId}?token=${encodeURIComponent(token)}`;
        try {
            const result = await window.pywebview.api.export_pdf(exportUrl, filename, '导出');
            if (!result.success) {
                showToast(result.detail || '导出失败');
            }
        } catch (err) {
            showToast('导出失败: ' + (err.message || err));
        }
    }
}


