const express = require('express');
const { query, getOne } = require('../database');
const { isAuthenticated, isAdmin } = require('../middleware/auth');
const router = express.Router();

router.get('/stats', isAuthenticated, isAdmin, (req, res) => {
  const today = new Date().toISOString().split('T')[0];

  const totalEmployees = getOne("SELECT COUNT(*) as count FROM employees WHERE status = 'active'");
  const presentToday = getOne('SELECT COUNT(*) as count FROM attendance WHERE date = ?', [today]);
  const pendingLeaves = getOne("SELECT COUNT(*) as count FROM leaves WHERE status = 'pending'");

  const total = totalEmployees ? totalEmployees.count : 0;
  const present = presentToday ? presentToday.count : 0;

  res.json({
    totalEmployees: total,
    presentToday: present,
    absentToday: Math.max(0, total - present),
    pendingLeaves: pendingLeaves ? pendingLeaves.count : 0
  });
});

router.get('/recent-activity', isAuthenticated, isAdmin, (req, res) => {
  const records = query(`
    SELECT a.*, e.first_name, e.last_name
    FROM attendance a
    JOIN employees e ON a.emp_id = e.emp_id
    ORDER BY a.check_in DESC
    LIMIT 10
  `);
  res.json(records);
});

module.exports = router;
