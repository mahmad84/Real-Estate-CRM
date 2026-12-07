const express = require('express');
const router = express.Router();
const { db, generateId } = require('../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');

// GET /clients
router.get('/', requireAuth, (req, res) => {
  const user = req.session.user;
  const { search, type, city, agent, page = 1 } = req.query;
  const limit = 15;
  const offset = (parseInt(page) - 1) * limit;
  let where = '1=1';
  const params = [];

  if (user.role === 'agent') {
    where += ' AND c.assigned_agent_id = ?';
    params.push(user.id);
  }
  if (search) {
    where += ' AND (c.full_name LIKE ? OR c.phone LIKE ? OR c.email LIKE ? OR c.client_id LIKE ?)';
    params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (type) { where += ' AND c.client_type = ?'; params.push(type); }
  if (city) { where += ' AND c.city LIKE ?'; params.push(`%${city}%`); }
  if (agent && (user.role === 'admin' || user.role === 'manager')) {
    where += ' AND c.assigned_agent_id = ?'; params.push(agent);
  }

  const totalCount = db.prepare(`SELECT COUNT(*) as count FROM clients c WHERE ${where}`).get(...params).count;
  const clients = db.prepare(`
    SELECT c.*, u.name as agent_name
    FROM clients c
    LEFT JOIN users u ON c.assigned_agent_id = u.id
    WHERE ${where}
    ORDER BY c.created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset);

  const agents = db.prepare("SELECT id, name FROM users WHERE role = 'agent' AND status = 'active'").all();

  res.render('clients/index', {
    title: 'Clients',
    user,
    clients,
    agents,
    totalCount,
    totalPages: Math.ceil(totalCount / limit),
    currentPage: parseInt(page),
    filters: { search, type, city, agent }
  });
});

// GET /clients/add
router.get('/add', requireAuth, (req, res) => {
  const agents = db.prepare("SELECT id, name FROM users WHERE role = 'agent' AND status = 'active'").all();
  res.render('clients/add', {
    title: 'Add Client',
    user: req.session.user,
    agents,
    error: null
  });
});

// POST /clients/add
router.post('/add', requireAuth, (req, res) => {
  const user = req.session.user;
  const {
    full_name, phone, whatsapp, email, cnic, address, city,
    client_type, budget_min, budget_max, preferred_location,
    preferred_property_type, assigned_agent_id, notes
  } = req.body;

  // Duplicate check
  const existing = db.prepare(
    'SELECT id FROM clients WHERE phone = ? OR (email IS NOT NULL AND email != ? AND email = ?)'
  ).get(phone, '', email || '');
  if (existing) {
    const agents = db.prepare("SELECT id, name FROM users WHERE role = 'agent' AND status = 'active'").all();
    return res.render('clients/add', {
      title: 'Add Client',
      user,
      agents,
      error: 'A client with this phone number or email already exists.'
    });
  }

  const clientId = generateId('CLT');
  db.prepare(`
    INSERT INTO clients (client_id, full_name, phone, whatsapp, email, cnic, address, city,
      client_type, budget_min, budget_max, preferred_location, preferred_property_type,
      assigned_agent_id, notes, created_by)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    clientId, full_name, phone, whatsapp || phone, email, cnic,
    address, city, client_type,
    parseFloat(budget_min) || 0, parseFloat(budget_max) || 0,
    preferred_location, preferred_property_type,
    assigned_agent_id || (user.role === 'agent' ? user.id : null),
    notes, user.id
  );

  db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?,?,?,?)')
    .run(user.id, 'create', 'client', `Added client: ${full_name}`);

  res.redirect('/clients?success=Client added successfully');
});

// GET /clients/:id
router.get('/:id', requireAuth, (req, res) => {
  const user = req.session.user;
  const client = db.prepare(`
    SELECT c.*, u.name as agent_name, u.phone as agent_phone
    FROM clients c LEFT JOIN users u ON c.assigned_agent_id = u.id
    WHERE c.id = ?
  `).get(req.params.id);

  if (!client) return res.redirect('/clients');

  const deals = db.prepare(`
    SELECT d.*, p.title as property_title FROM deals d
    LEFT JOIN properties p ON d.property_id = p.id
    WHERE d.buyer_id = ? ORDER BY d.created_at DESC
  `).all(client.id);

  const rentals = db.prepare(`
    SELECT r.*, p.title as property_title FROM rentals r
    LEFT JOIN properties p ON r.property_id = p.id
    WHERE r.tenant_id = ? OR r.landlord_id = ? ORDER BY r.created_at DESC
  `).all(client.id, client.id);

  const leads = db.prepare(`
    SELECT l.*, p.title as property_title FROM leads l
    LEFT JOIN properties p ON l.interested_property_id = p.id
    WHERE l.phone = ? OR l.email = ? ORDER BY l.created_at DESC
  `).all(client.phone, client.email || '');

  const tasks = db.prepare(`
    SELECT t.*, u.name as assigned_name FROM tasks t
    LEFT JOIN users u ON t.assigned_to = u.id
    WHERE t.related_client_id = ? ORDER BY t.created_at DESC LIMIT 10
  `).all(client.id);

  const appointments = db.prepare(`
    SELECT a.*, p.title as property_title, u.name as agent_name FROM appointments a
    LEFT JOIN properties p ON a.property_id = p.id
    LEFT JOIN users u ON a.assigned_agent_id = u.id
    WHERE a.client_id = ? ORDER BY a.appointment_date DESC LIMIT 10
  `).all(client.id);

  const payments = db.prepare(`
    SELECT * FROM payments WHERE related_client_id = ? ORDER BY payment_date DESC LIMIT 10
  `).all(client.id);

  res.render('clients/view', {
    title: client.full_name,
    user, client, deals, rentals, leads, tasks, appointments, payments
  });
});

// GET /clients/:id/edit
router.get('/:id/edit', requireAuth, (req, res) => {
  const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id);
  if (!client) return res.redirect('/clients');
  const agents = db.prepare("SELECT id, name FROM users WHERE role = 'agent' AND status = 'active'").all();
  res.render('clients/edit', {
    title: 'Edit Client',
    user: req.session.user,
    client,
    agents,
    error: null
  });
});

// POST /clients/:id/edit
router.post('/:id/edit', requireAuth, (req, res) => {
  const user = req.session.user;
  const {
    full_name, phone, whatsapp, email, cnic, address, city,
    client_type, budget_min, budget_max, preferred_location,
    preferred_property_type, assigned_agent_id, notes, status
  } = req.body;

  db.prepare(`
    UPDATE clients SET full_name=?, phone=?, whatsapp=?, email=?, cnic=?,
      address=?, city=?, client_type=?, budget_min=?, budget_max=?,
      preferred_location=?, preferred_property_type=?, assigned_agent_id=?,
      notes=?, status=?, updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `).run(
    full_name, phone, whatsapp || phone, email, cnic,
    address, city, client_type,
    parseFloat(budget_min) || 0, parseFloat(budget_max) || 0,
    preferred_location, preferred_property_type,
    assigned_agent_id || null, notes, status || 'active',
    req.params.id
  );

  db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?,?,?,?)')
    .run(user.id, 'update', 'client', `Updated client: ${full_name}`);

  res.redirect(`/clients/${req.params.id}?success=Client updated`);
});

// POST /clients/:id/delete
router.post('/:id/delete', requireAuth, requireRole('admin', 'manager'), (req, res) => {
  const user = req.session.user;
  const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id);
  if (client) {
    db.prepare('DELETE FROM clients WHERE id = ?').run(req.params.id);
    db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?,?,?,?)')
      .run(user.id, 'delete', 'client', `Deleted client: ${client.full_name}`);
  }
  res.redirect('/clients?success=Client deleted');
});

module.exports = router;
