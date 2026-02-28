let currentUser = null;

document.addEventListener('DOMContentLoaded', async () => {
  currentUser = await checkAuth();
  if (!currentUser) return;

  buildSidebar(currentUser.role, 'leave');
  document.getElementById('userDisplay').textContent = currentUser.username;

  if (currentUser.role === 'admin') {
    document.getElementById('adminLeaveView').classList.remove('d-none');
    document.getElementById('employeeLeaveView').classList.add('d-none');
    loadAllLeaves();
    document.getElementById('statusFilter').addEventListener('change', loadAllLeaves);
  } else {
    document.getElementById('employeeLeaveView').classList.remove('d-none');
    document.getElementById('adminLeaveView').classList.add('d-none');
    loadMyLeaves();
    document.getElementById('applyLeaveForm').addEventListener('submit', applyLeave);
  }
});

// Employee functions
async function applyLeave(e) {
  e.preventDefault();
  const form = e.target;
  const data = {
    leave_type: form.leave_type.value,
    from_date: form.from_date.value,
    to_date: form.to_date.value,
    reason: form.reason.value
  };

  const result = await API.post('/api/leave', data);
  if (result && !result.error) {
    showToast('Leave request submitted!');
    bootstrap.Modal.getInstance(document.getElementById('applyLeaveModal')).hide();
    form.reset();
    loadMyLeaves();
  } else {
    showToast(result?.error || 'Failed to apply', 'danger');
  }
}

async function loadMyLeaves() {
  const leaves = await API.get('/api/leave/my-leaves');
  if (!leaves) return;

  const tbody = document.getElementById('myLeaves');
  if (leaves.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">No leave requests</td></tr>';
    return;
  }

  tbody.innerHTML = leaves.map(l => `
    <tr>
      <td>${capitalize(l.leave_type)}</td>
      <td>${formatDate(l.from_date)}</td>
      <td>${formatDate(l.to_date)}</td>
      <td>${l.reason || '-'}</td>
      <td><span class="status-${l.status}">${capitalize(l.status)}</span></td>
      <td>${formatDate(l.applied_on)}</td>
    </tr>
  `).join('');
}

// Admin functions
async function loadAllLeaves() {
  const status = document.getElementById('statusFilter').value;
  let url = '/api/leave/all';
  if (status) url += `?status=${status}`;

  const leaves = await API.get(url);
  if (!leaves) return;

  const tbody = document.getElementById('allLeaves');
  if (leaves.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted">No leave requests</td></tr>';
    return;
  }

  tbody.innerHTML = leaves.map(l => `
    <tr>
      <td>${l.emp_id}</td>
      <td>${l.first_name} ${l.last_name}</td>
      <td>${capitalize(l.leave_type)}</td>
      <td>${formatDate(l.from_date)}</td>
      <td>${formatDate(l.to_date)}</td>
      <td>${l.reason || '-'}</td>
      <td><span class="status-${l.status}">${capitalize(l.status)}</span></td>
      <td>
        ${l.status === 'pending' ? `
          <button class="btn btn-sm btn-success me-1" onclick="updateLeave(${l.id}, 'approved')"><i class="bi bi-check-lg"></i></button>
          <button class="btn btn-sm btn-danger" onclick="updateLeave(${l.id}, 'rejected')"><i class="bi bi-x-lg"></i></button>
        ` : '-'}
      </td>
    </tr>
  `).join('');
}

async function updateLeave(id, status) {
  const result = await API.put(`/api/leave/${id}`, { status });
  if (result && !result.error) {
    showToast(`Leave ${status}`);
    loadAllLeaves();
  } else {
    showToast(result?.error || 'Update failed', 'danger');
  }
}

function capitalize(str) {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
}
