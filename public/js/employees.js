let allEmployees = [];

document.addEventListener('DOMContentLoaded', async () => {
  const user = await checkAuth();
  if (!user) return;
  if (user.role !== 'admin') { window.location.href = '/pages/attendance.html'; return; }

  buildSidebar(user.role, 'employees');
  document.getElementById('userDisplay').textContent = user.username;

  loadEmployees();

  document.getElementById('searchInput').addEventListener('input', debounce(loadEmployees, 300));

  document.getElementById('addEmployeeForm').addEventListener('submit', addEmployee);
});

function debounce(fn, ms) {
  let t;
  return function (...args) { clearTimeout(t); t = setTimeout(() => fn.apply(this, args), ms); };
}

async function loadEmployees() {
  const search = document.getElementById('searchInput').value;

  let url = '/api/employees?';
  if (search) url += `search=${encodeURIComponent(search)}&`;

  const employees = await API.get(url);
  if (!employees) return;
  allEmployees = employees;

  const tbody = document.getElementById('employeeTable');
  if (employees.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">No employees found</td></tr>';
    return;
  }

  tbody.innerHTML = employees.map(e => `
    <tr>
      <td><strong>${e.emp_id}</strong></td>
      <td>${e.first_name} ${e.last_name}</td>
      <td>${e.email}</td>
      <td>${e.phone || '-'}</td>
      <td><span class="status-${e.status}">${e.status}</span></td>
      <td>
        <button class="btn btn-sm btn-outline-primary me-1" onclick="editEmployee('${e.emp_id}')"><i class="bi bi-pencil"></i></button>
        ${e.status === 'active' ? `<button class="btn btn-sm btn-outline-danger" onclick="deactivateEmployee('${e.emp_id}')"><i class="bi bi-person-x"></i></button>` : ''}
      </td>
    </tr>
  `).join('');
}

async function addEmployee(e) {
  e.preventDefault();
  const form = e.target;
  const data = {
    first_name: form.first_name.value,
    last_name: form.last_name.value,
    email: form.email.value,
    phone: form.phone.value,
    join_date: form.join_date.value
  };

  const result = await API.post('/api/employees', data);
  if (result && result.emp_id !== undefined) {
    // result has employee and credentials
    showToast(`Employee ${result.employee.emp_id} added! Login: ${result.credentials.username} / ${result.credentials.password}`);
    bootstrap.Modal.getInstance(document.getElementById('addEmployeeModal')).hide();
    form.reset();
    loadEmployees();
  } else if (result) {
    showToast(result.error || 'Failed to add employee', 'danger');
  }
}

async function editEmployee(empId) {
  const emp = allEmployees.find(e => e.emp_id === empId);
  if (!emp) return;

  const form = document.getElementById('editEmployeeForm');
  form.emp_id.value = emp.emp_id;
  form.first_name.value = emp.first_name;
  form.last_name.value = emp.last_name;
  form.email.value = emp.email;
  form.phone.value = emp.phone || '';
  form.join_date.value = emp.join_date || '';
  form.status.value = emp.status;

  const modal = new bootstrap.Modal(document.getElementById('editEmployeeModal'));
  modal.show();

  form.onsubmit = async (e) => {
    e.preventDefault();
    const data = {
      first_name: form.first_name.value,
      last_name: form.last_name.value,
      email: form.email.value,
      phone: form.phone.value,
      join_date: form.join_date.value,
      status: form.status.value
    };
    const result = await API.put(`/api/employees/${empId}`, data);
    if (result && !result.error) {
      showToast('Employee updated');
      modal.hide();
      loadEmployees();
    } else {
      showToast(result?.error || 'Update failed', 'danger');
    }
  };
}

async function deactivateEmployee(empId) {
  if (!confirm(`Deactivate employee ${empId}?`)) return;
  const result = await API.delete(`/api/employees/${empId}`);
  if (result && !result.error) {
    showToast('Employee deactivated');
    loadEmployees();
  }
}
