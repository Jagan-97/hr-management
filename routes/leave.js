const express = require('express');
const { query, run, getOne } = require('../database');
const { isAuthenticated, isAdmin } = require('../middleware/auth');
const router = express.Router();

// Apply for leave (employee)
router.post('/', isAuthenticated, (req, res) => {
  const emp_id = req.session.user.employee_id;
  if (!emp_id) return res.status(400).json({ error: 'No employee linked to this account' });

  const { leave_type, from_date, to_date, reason } = req.body;
  if (!leave_type || !from_date || !to_date) {
    return res.status(400).json({ error: 'Leave type, from date, and to date are required' });
  }

  run(`INSERT INTO leaves (emp_id, leave_type, from_date, to_date, reason)
       VALUES (?, ?, ?, ?, ?)`,
    [emp_id, leave_type, from_date, to_date, reason || '']);

  res.status(201).json({ message: 'Leave request submitted' });
});

// Get my leave history (employee)
router.get('/my-leaves', isAuthenticated, (req, res) => {
  const emp_id = req.session.user.employee_id;
  if (!emp_id) return res.status(400).json({ error: 'No employee linked' });

  const leaves = query('SELECT * FROM leaves WHERE emp_id = ? ORDER BY applied_on DESC', [emp_id]);
  res.json(leaves);
});

// Get all leave requests (admin)
router.get('/all', isAuthenticated, isAdmin, (req, res) => {
  const { status: leaveStatus } = req.query;
  let sql = `SELECT l.*, e.first_name, e.last_name, e.department
             FROM leaves l
             JOIN employees e ON l.emp_id = e.emp_id`;
  const params = [];

  if (leaveStatus) {
    sql += ' WHERE l.status = ?';
    params.push(leaveStatus);
  }

  sql += ' ORDER BY l.applied_on DESC';
  const leaves = query(sql, params);
  res.json(leaves);
});

// Approve/reject leave (admin)
router.put('/:id', isAuthenticated, isAdmin, (req, res) => {
  const { status } = req.body;
  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Status must be approved or rejected' });
  }

  const leave = getOne('SELECT * FROM leaves WHERE id = ?', [req.params.id]);
  if (!leave) return res.status(404).json({ error: 'Leave request not found' });

  run('UPDATE leaves SET status = ? WHERE id = ?', [status, req.params.id]);
  res.json({ message: `Leave ${status}` });
});

// Get pending count (admin)
router.get('/pending-count', isAuthenticated, isAdmin, (req, res) => {
  const result = getOne("SELECT COUNT(*) as count FROM leaves WHERE status = 'pending'");
  res.json({ count: result ? result.count : 0 });
});

module.exports = router;
