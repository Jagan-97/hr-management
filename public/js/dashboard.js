document.addEventListener('DOMContentLoaded', async () => {
  const user = await checkAuth();
  if (!user) return;
  if (user.role !== 'admin') { window.location.href = '/pages/attendance.html'; return; }

  buildSidebar(user.role, 'dashboard');
  document.getElementById('userDisplay').textContent = user.username;

  loadStats();
  loadRecentActivity();
});

async function loadStats() {
  const stats = await API.get('/api/dashboard/stats');
  if (!stats) return;

  document.getElementById('totalEmployees').textContent = stats.totalEmployees;
  document.getElementById('presentToday').textContent = stats.presentToday;
  document.getElementById('absentToday').textContent = stats.absentToday;
  document.getElementById('pendingLeaves').textContent = stats.pendingLeaves;
}

async function loadRecentActivity() {
  const records = await API.get('/api/dashboard/recent-activity');
  if (!records) return;

  const tbody = document.getElementById('recentActivity');
  if (records.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">No recent activity</td></tr>';
    return;
  }

  tbody.innerHTML = records.map(r => `
    <tr>
      <td>${r.emp_id}</td>
      <td>${r.first_name} ${r.last_name}</td>
      <td>${formatDate(r.date)}</td>
      <td>${formatTime(r.check_in)}</td>
      <td>${r.check_out ? formatTime(r.check_out) : '<span class="text-warning">Active</span>'}</td>
    </tr>
  `).join('');
}
