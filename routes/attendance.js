const express = require('express');
const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');
const { query, run, getOne } = require('../database');
const { isAuthenticated, isAdmin } = require('../middleware/auth');
const router = express.Router();

function formatDateTime(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  let hh = d.getHours();
  const min = String(d.getMinutes()).padStart(2, '0');
  const ampm = hh >= 12 ? 'PM' : 'AM';
  hh = hh % 12 || 12;
  return `${dd}-${mm}-${yyyy} ${String(hh).padStart(2, '0')}:${min} ${ampm}`;
}

function formatDateOnly(isoStr) {
  if (!isoStr) return '';
  const parts = isoStr.split('-');
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

const uploadsDir = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

function saveSelfie(base64Data, filename) {
  const base64 = base64Data.replace(/^data:image\/\w+;base64,/, '');
  const buffer = Buffer.from(base64, 'base64');
  const filePath = path.join(uploadsDir, filename);
  fs.writeFileSync(filePath, buffer);
  return `/uploads/${filename}`;
}

// Check in
router.post('/check-in', isAuthenticated, (req, res) => {
  const emp_id = req.session.user.employee_id;
  if (!emp_id) return res.status(400).json({ error: 'No employee linked to this account' });

  if (!req.body.selfie) {
    return res.status(400).json({ error: 'Selfie is required for check-in' });
  }

  const today = new Date().toISOString().split('T')[0];
  const existing = getOne('SELECT * FROM attendance WHERE emp_id = ? AND date = ?', [emp_id, today]);

  if (existing) {
    return res.status(400).json({ error: 'Already checked in today' });
  }

  const now = new Date().toISOString();
  const location = req.body.location || '';
  const selfieFilename = `checkin_${emp_id}_${today}.jpg`;
  const selfiePath = saveSelfie(req.body.selfie, selfieFilename);

  run('INSERT INTO attendance (emp_id, date, check_in, location, status, selfie_checkin) VALUES (?, ?, ?, ?, ?, ?)',
    [emp_id, today, now, location, 'present', selfiePath]);

  res.json({ message: 'Checked in successfully', check_in: now });
});

// Check out
router.post('/check-out', isAuthenticated, (req, res) => {
  const emp_id = req.session.user.employee_id;
  if (!emp_id) return res.status(400).json({ error: 'No employee linked to this account' });

  if (!req.body.selfie) {
    return res.status(400).json({ error: 'Selfie is required for check-out' });
  }

  const today = new Date().toISOString().split('T')[0];
  const record = getOne('SELECT * FROM attendance WHERE emp_id = ? AND date = ? AND check_out IS NULL', [emp_id, today]);

  if (!record) {
    return res.status(400).json({ error: 'No active check-in found for today' });
  }

  const now = new Date().toISOString();
  const checkIn = new Date(record.check_in);
  const checkOut = new Date(now);
  const workHours = ((checkOut - checkIn) / (1000 * 60 * 60)).toFixed(2);

  const status = parseFloat(workHours) < 4 ? 'half-day' : 'present';
  const location = req.body.location || '';
  const selfieFilename = `checkout_${emp_id}_${today}.jpg`;
  const selfiePath = saveSelfie(req.body.selfie, selfieFilename);

  run('UPDATE attendance SET check_out = ?, work_hours = ?, status = ?, location = ?, selfie_checkout = ? WHERE id = ?',
    [now, parseFloat(workHours), status, location, selfiePath, record.id]);

  res.json({ message: 'Checked out successfully', check_out: now, work_hours: workHours });
});

// Get today's status for current employee
router.get('/today', isAuthenticated, (req, res) => {
  const emp_id = req.session.user.employee_id;
  if (!emp_id) return res.status(400).json({ error: 'No employee linked' });

  const today = new Date().toISOString().split('T')[0];
  const record = getOne('SELECT * FROM attendance WHERE emp_id = ? AND date = ?', [emp_id, today]);
  res.json(record || { status: 'not_checked_in' });
});

// Get attendance history for current employee
router.get('/my-history', isAuthenticated, (req, res) => {
  const emp_id = req.session.user.employee_id;
  if (!emp_id) return res.status(400).json({ error: 'No employee linked' });

  const { month, year } = req.query;
  let sql = 'SELECT * FROM attendance WHERE emp_id = ?';
  const params = [emp_id];

  if (month && year) {
    const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const endMonth = parseInt(month) === 12 ? 1 : parseInt(month) + 1;
    const endYear = parseInt(month) === 12 ? parseInt(year) + 1 : parseInt(year);
    const endDate = `${endYear}-${String(endMonth).padStart(2, '0')}-01`;
    sql += ' AND date >= ? AND date < ?';
    params.push(startDate, endDate);
  }

  sql += ' ORDER BY date DESC';
  const records = query(sql, params);
  res.json(records);
});

// Admin: Export attendance as Excel
router.get('/export', isAuthenticated, isAdmin, async (req, res) => {
  const { month, year } = req.query;
  if (!month || !year) {
    return res.status(400).json({ error: 'Month and year are required' });
  }

  const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
  const endMonth = parseInt(month) === 12 ? 1 : parseInt(month) + 1;
  const endYear = parseInt(month) === 12 ? parseInt(year) + 1 : parseInt(year);
  const endDate = `${endYear}-${String(endMonth).padStart(2, '0')}-01`;

  const records = query(`
    SELECT a.*, e.first_name, e.last_name
    FROM attendance a
    JOIN employees e ON a.emp_id = e.emp_id
    WHERE a.date >= ? AND a.date < ?
    ORDER BY a.date ASC, a.emp_id ASC
  `, [startDate, endDate]);

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Attendance');

  sheet.columns = [
    { header: 'Emp ID', key: 'emp_id', width: 12 },
    { header: 'Name', key: 'name', width: 25 },
    { header: 'Date', key: 'date', width: 14 },
    { header: 'Check In', key: 'check_in', width: 22 },
    { header: 'Check Out', key: 'check_out', width: 22 },
    { header: 'Location', key: 'location', width: 20 },
    { header: 'Work Hours', key: 'work_hours', width: 12 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Selfie Check-In', key: 'selfie_checkin', width: 30 },
    { header: 'Selfie Check-Out', key: 'selfie_checkout', width: 30 }
  ];

  // Style header row
  sheet.getRow(1).font = { bold: true };

  records.forEach(r => {
    sheet.addRow({
      emp_id: r.emp_id,
      name: `${r.first_name} ${r.last_name}`,
      date: formatDateOnly(r.date),
      check_in: formatDateTime(r.check_in),
      check_out: formatDateTime(r.check_out),
      location: r.location || '',
      work_hours: r.work_hours || 0,
      status: r.status,
      selfie_checkin: r.selfie_checkin || '',
      selfie_checkout: r.selfie_checkout || ''
    });
  });

  const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const filename = `Attendance_${monthNames[parseInt(month) - 1]}_${year}.xlsx`;

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

  await workbook.xlsx.write(res);
  res.end();
});

// Admin: Get all attendance for a date
router.get('/all', isAuthenticated, isAdmin, (req, res) => {
  const { date } = req.query;
  const targetDate = date || new Date().toISOString().split('T')[0];

  const records = query(`
    SELECT a.*, e.first_name, e.last_name
    FROM attendance a
    JOIN employees e ON a.emp_id = e.emp_id
    WHERE a.date = ?
    ORDER BY a.check_in ASC
  `, [targetDate]);

  res.json(records);
});

// Admin: Get attendance summary
router.get('/summary', isAuthenticated, isAdmin, (req, res) => {
  const today = new Date().toISOString().split('T')[0];

  const totalEmployees = getOne("SELECT COUNT(*) as count FROM employees WHERE status = 'active'");
  const presentToday = getOne('SELECT COUNT(*) as count FROM attendance WHERE date = ?', [today]);
  const absent = (totalEmployees ? totalEmployees.count : 0) - (presentToday ? presentToday.count : 0);

  res.json({
    total: totalEmployees ? totalEmployees.count : 0,
    present: presentToday ? presentToday.count : 0,
    absent: absent < 0 ? 0 : absent
  });
});

module.exports = router;
