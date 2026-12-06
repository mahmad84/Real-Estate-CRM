const express = require('express');
const router = express.Router();
const { db, generateId } = require('../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');

// GET /appointments
router.get('/', requireAuth, (req, res) => {
  const user = req.session.user;
  const { status, date, agent, page = 1 } = req.query;
  const limit = 15;
  const offset = (parseInt(page) - 1) * limit;
  let where = '1=1';
  const params = [];

  if (user.role === 'agent') {
    where += ' AND a.assigned_agent_id = ?';
    params.push(user.id);
  }
  if (status) { where += ' AND a.status = ?'; params.push(status); }
  if (date) { where += ' AND a.appointment_date = ?'; params.push(date); }
  if (agent && (user.role !== 'agent')) {
    where += ' AND a.assigned_agent_id = ?'; params.push(agent);
  }

  const totalCount = db.prepare(`SELECT COUNT(*) as count FROM appointments a WHERE ${where}`).get(...params).count;
  const appointments = db.prepare(`
    SELECT a.*, c.full_name as client_name, c.phone as client_phone,
      p.title as property_title, p.city as property_city,
      u.name as agent_name
    FROM appointments a
    LEFT JOIN clients c ON a.client_id = c.id
    LEFT JOIN properties p ON a.property_id = p.id
    LEFT JOIN users u ON a.assigned_agent_id = u.id
    WHERE ${where}
    ORDER BY a.appointment_date DESC, a.appointment_time DESC
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset);

  const clients = db.prepare("SELECT id, full_name FROM clients ORDER BY full_name").all();
  const properties = db.prepare("SELECT id, title FROM properties ORDER BY title").all();
  const agents = db.prepare("SELECT id, name FROM users WHERE role = 'agent' AND status = 'active'").all();

  // Today's appointments
  const todayAppts = db.prepare(`
    SELECT a.*, c.full_name as client_name, p.title as property_title, u.name as agent_name
    FROM appointments a
    LEFT JOIN clients c ON a.client_id = c.id
    LEFT JOIN properties p ON a.property_id = p.id
    LEFT JOIN users u ON a.assigned_agent_id = u.id
    WHERE a.appointment_date = date('now')
    AND a.status IN ('scheduled','confirmed')
    ${user.role === 'agent' ? 'AND a.assigned_agent_id = ' + user.id : ''}
    ORDER BY a.appointment_time ASC
  `).all();

  res.render('appointments/index', {
    title: 'Appointments',
    user, appointments, clients, properties, agents, todayAppts,
    totalCount,
    totalPages: Math.ceil(totalCount / limit),
    currentPage: parseInt(page),
    filters: { status, date, agent }
  });
});

// POST /appointments/add
router.post('/add', requireAuth, (req, res) => {
  const user = req.session.user;
  const {
    client_id, property_id, assigned_agent_id,
    appointment_date, appointment_time, location, notes, status
  } = req.body;

  const apptId = generateId('APT');
  db.prepare(`
    INSERT INTO appointments (appointment_id, client_id, property_id, assigned_agent_id,
      appointment_date, appointment_time, location, notes, status, created_by)
    VALUES (?,?,?,?,?,?,?,?,?,?)
  `).run(
    apptId, client_id || null, property_id || null,
    assigned_agent_id || user.id,
    appointment_date, appointment_time, location, notes,
    status || 'scheduled', user.id
  );

  db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?,?,?,?)')
    .run(user.id, 'create', 'appointment', `Created appointment for ${appointment_date}`);

  res.redirect('/appointments?success=Appointment scheduled');
});

// POST /appointments/:id/update-status
router.post('/:id/update-status', requireAuth, (req, res) => {
  const { status } = req.body;
  db.prepare('UPDATE appointments SET status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?')
    .run(status, req.params.id);
  res.json({ success: true });
});

// POST /appointments/:id/edit
router.post('/:id/edit', requireAuth, (req, res) => {
  const {
    client_id, property_id, assigned_agent_id,
    appointment_date, appointment_time, location, notes, status
  } = req.body;

  db.prepare(`
    UPDATE appointments SET client_id=?, property_id=?, assigned_agent_id=?,
      appointment_date=?, appointment_time=?, location=?, notes=?, status=?,
      updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `).run(
    client_id || null, property_id || null, assigned_agent_id,
    appointment_date, appointment_time, location, notes, status,
    req.params.id
  );

  res.redirect('/appointments?success=Appointment updated');
});

// POST /appointments/:id/delete
router.post('/:id/delete', requireAuth, (req, res) => {
  db.prepare('DELETE FROM appointments WHERE id = ?').run(req.params.id);
  res.redirect('/appointments?success=Appointment deleted');
});

module.exports = router;
