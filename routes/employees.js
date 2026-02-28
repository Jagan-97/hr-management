const express = require('express');
const bcrypt = require('bcryptjs');
const { query, run, getOne } = require('../database');
const { isAuthenticated, isAdmin } = require('../middleware/auth');
const router = express.Router();

// Generate next employee ID
function generateEmpId() {
  const last = getOne('SELECT emp_id FROM employees ORDER BY id DESC LIMIT 1');
  if (!last) return 'EMP001';
  const num = parseInt(last.emp_id.replace('EMP', '')) + 1;
  return 'EMP' + String(num).padStart(3, '0');
}

// Get all employees
router.get('/', isAuthenticated, (req, res) => {
  const { search, status } = req.query;
  let sql = 'SELECT * FROM employees WHERE 1=1';
  const params = [];

  if (search) {
    sql += ' AND (first_name LIKE ? OR last_name LIKE ? OR emp_id LIKE ? OR email LIKE ?)';
    const term = `%${search}%`;
    params.push(term, term, term, term);
  }
  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }

  sql += ' ORDER BY id DESC';
  const employees = query(sql, params);
  res.json(employees);
});

// Get single employee
router.get('/:empId', isAuthenticated, (req, res) => {
  const employee = getOne('SELECT * FROM employees WHERE emp_id = ?', [req.params.empId]);
  if (!employee) return res.status(404).json({ error: 'Employee not found' });
  res.json(employee);
});

// Add new employee (admin only)
router.post('/', isAuthenticated, isAdmin, (req, res) => {
  const { first_name, last_name, email, phone, join_date } = req.body;

  if (!first_name || !last_name || !email) {
    return res.status(400).json({ error: 'First name, last name, and email are required' });
  }

  // Check email uniqueness
  const existing = getOne('SELECT id FROM employees WHERE email = ?', [email]);
  if (existing) {
    return res.status(400).json({ error: 'Email already exists' });
  }

  const emp_id = generateEmpId();

  run(`INSERT INTO employees (emp_id, first_name, last_name, email, phone, join_date)
       VALUES (?, ?, ?, ?, ?, ?)`,
    [emp_id, first_name, last_name, email, phone || '', join_date || new Date().toISOString().split('T')[0]]);

  // Auto-create user account: username = first_name.last_name (lowercase), password = emp_id
  const username = `${first_name.toLowerCase()}.${last_name.toLowerCase()}`;
  const hashedPassword = bcrypt.hashSync(emp_id, 10);

  // Ensure unique username
  let finalUsername = username;
  const existingUser = getOne('SELECT id FROM users WHERE username = ?', [username]);
  if (existingUser) {
    finalUsername = `${username}.${emp_id.toLowerCase()}`;
  }

  run('INSERT INTO users (username, password, role, employee_id) VALUES (?, ?, ?, ?)',
    [finalUsername, hashedPassword, 'employee', emp_id]);

  res.status(201).json({
    message: 'Employee added successfully',
    employee: { emp_id, first_name, last_name, email },
    credentials: { username: finalUsername, password: emp_id }
  });
});

// Update employee (admin only)
router.put('/:empId', isAuthenticated, isAdmin, (req, res) => {
  const { first_name, last_name, email, phone, join_date, status } = req.body;
  const emp = getOne('SELECT * FROM employees WHERE emp_id = ?', [req.params.empId]);
  if (!emp) return res.status(404).json({ error: 'Employee not found' });

  run(`UPDATE employees SET
       first_name = ?, last_name = ?, email = ?, phone = ?,
       join_date = ?, status = ?
       WHERE emp_id = ?`,
    [
      first_name || emp.first_name,
      last_name || emp.last_name,
      email || emp.email,
      phone !== undefined ? phone : emp.phone,
      join_date || emp.join_date,
      status || emp.status,
      req.params.empId
    ]);

  res.json({ message: 'Employee updated successfully' });
});

// Delete/deactivate employee (admin only)
router.delete('/:empId', isAuthenticated, isAdmin, (req, res) => {
  const emp = getOne('SELECT * FROM employees WHERE emp_id = ?', [req.params.empId]);
  if (!emp) return res.status(404).json({ error: 'Employee not found' });

  run("UPDATE employees SET status = 'inactive' WHERE emp_id = ?", [req.params.empId]);
  res.json({ message: 'Employee deactivated' });
});

module.exports = router;
