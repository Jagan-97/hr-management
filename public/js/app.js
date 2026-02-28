// Common utilities
const API = {
  async get(url) {
    const res = await fetch(url);
    if (res.status === 401) { window.location.href = '/pages/login.html'; return null; }
    return res.json();
  },
  async post(url, data) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (res.status === 401) { window.location.href = '/pages/login.html'; return null; }
    return res.json();
  },
  async put(url, data) {
    const res = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (res.status === 401) { window.location.href = '/pages/login.html'; return null; }
    return res.json();
  },
  async delete(url) {
    const res = await fetch(url, { method: 'DELETE' });
    if (res.status === 401) { window.location.href = '/pages/login.html'; return null; }
    return res.json();
  }
};

function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container') || createToastContainer();
  const toast = document.createElement('div');
  toast.className = `alert alert-${type} alert-dismissible fade show`;
  toast.style.cssText = 'min-width:300px;margin-bottom:8px;';
  toast.innerHTML = `${message}<button type="button" class="btn-close" data-bs-dismiss="alert"></button>`;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}

function createToastContainer() {
  const c = document.createElement('div');
  c.id = 'toast-container';
  c.className = 'toast-container';
  document.body.appendChild(c);
  return c;
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatTime(dateStr) {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

async function checkAuth() {
  try {
    const data = await API.get('/api/auth/me');
    return data ? data.user : null;
  } catch {
    window.location.href = '/pages/login.html';
    return null;
  }
}

async function logout() {
  await API.post('/api/auth/logout');
  window.location.href = '/pages/login.html';
}

function buildSidebar(role, activePage) {
  const sidebar = document.getElementById('sidebar');
  const adminItems = [
    { href: '/pages/dashboard.html', icon: 'bi-speedometer2', label: 'Dashboard', id: 'dashboard' },
    { href: '/pages/employees.html', icon: 'bi-people', label: 'Employees', id: 'employees' },
    { href: '/pages/attendance.html', icon: 'bi-clock-history', label: 'Attendance', id: 'attendance' },
    { href: '/pages/leave.html', icon: 'bi-calendar-check', label: 'Leave Management', id: 'leave' }
  ];
  const empItems = [
    { href: '/pages/attendance.html', icon: 'bi-clock-history', label: 'Attendance', id: 'attendance' },
    { href: '/pages/leave.html', icon: 'bi-calendar-check', label: 'Leave', id: 'leave' }
  ];

  const items = role === 'admin' ? adminItems : empItems;
  sidebar.innerHTML = `
    <div class="brand"><h4>HR Management</h4></div>
    <div class="nav-items">
      ${items.map(i => `<a href="${i.href}" class="nav-item ${activePage === i.id ? 'active' : ''}"><i class="bi ${i.icon}"></i>${i.label}</a>`).join('')}
      <a href="#" class="nav-item" onclick="logout()"><i class="bi bi-box-arrow-left"></i>Logout</a>
    </div>
  `;
}
