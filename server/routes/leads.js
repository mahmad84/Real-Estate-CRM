const express = require('express');
const router = express.Router();
const { db, generateId } = require('../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');

// GET /leads
router.get('/', requireAuth, (req, res) => {
  const user = req.session.user;
  const { search, status, source, agent, page = 1 } = req.query;
  const limit = 15;
  const offset = (parseInt(page) - 1) * limit;
  let where = '1=1';
  const params = [];

  if (user.role === 'agent') {
    where += ' AND l.assigned_agent_id = ?';
    params.push(user.id);
  }
  if (search) {
    where += ' AND (l.customer_name LIKE ? OR l.phone LIKE ? OR l.lead_id LIKE ?)';
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (status) { where += ' AND l.status = ?'; params.push(status); }
  if (source) { where += ' AND l.lead_source = ?'; params.push(source); }
  if (agent && (user.role === 'admin' || user.role === 'manager')) {
    where += ' AND l.assigned_agent_id = ?'; params.push(agent);
  }

  const totalCount = db.prepare(`SELECT COUNT(*) as count FROM leads l WHERE ${where}`).get(...params).count;
  const leads = db.prepare(`
    SELECT l.*, u.name as agent_name, p.title as property_title
    FROM leads l
    LEFT JOIN users u ON l.assigned_agent_id = u.id
    LEFT JOIN properties p ON l.interested_property_id = p.id
    WHERE ${where}
    ORDER BY l.created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset);

  const agents = db.prepare("SELECT id, name FROM users WHERE role = 'agent' AND status = 'active'").all();
  const properties = db.prepare("SELECT id, title FROM properties WHERE status = 'available' ORDER BY title").all();

  res.render('leads/index', {
    title: 'Leads',
    user, leads, agents, properties,
    totalCount,
    totalPages: Math.ceil(totalCount / limit),
    currentPage: parseInt(page),
    filters: { search, status, source, agent }
  });
});

// GET /leads/add
router.get('/add', requireAuth, (req, res) => {
  const agents = db.prepare("SELECT id, name FROM users WHERE role = 'agent' AND status = 'active'").all();
  const properties = db.prepare("SELECT id, title FROM properties WHERE status = 'available' ORDER BY title").all();
  res.render('leads/add', {
    title: 'Add Lead',
    user: req.session.user,
    agents, properties, error: null
  });
});

// POST /leads/add
router.post('/add', requireAuth, (req, res) => {
  const user = req.session.user;
  const {
    customer_name, phone, email, lead_source,
    interested_property_id, budget, preferred_location,
    assigned_agent_id, next_followup_date, notes, status
  } = req.body;

  const leadId = generateId('LEAD');
  db.prepare(`
    INSERT INTO leads (lead_id, customer_name, phone, email, lead_source,
      interested_property_id, budget, preferred_location, assigned_agent_id,
      next_followup_date, notes, status, created_by)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    leadId, customer_name, phone, email, lead_source,
    interested_property_id || null, parseFloat(budget) || 0,
    preferred_location,
    assigned_agent_id || (user.role === 'agent' ? user.id : null),
    next_followup_date || null, notes, status || 'new', user.id
  );

  db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?,?,?,?)')
    .run(user.id, 'create', 'lead', `Added lead: ${customer_name}`);

  res.redirect('/leads?success=Lead added successfully');
});

// GET /leads/:id
router.get('/:id', requireAuth, (req, res) => {
  const user = req.session.user;
  const lead = db.prepare(`
    SELECT l.*, u.name as agent_name, p.title as property_title
    FROM leads l
    LEFT JOIN users u ON l.assigned_agent_id = u.id
    LEFT JOIN properties p ON l.interested_property_id = p.id
    WHERE l.id = ?
  `).get(req.params.id);

  if (!lead) return res.redirect('/leads');

  const tasks = db.prepare(`
    SELECT t.*, u.name as assigned_name FROM tasks t
    LEFT JOIN users u ON t.assigned_to = u.id
    WHERE t.related_lead_id = ? ORDER BY t.created_at DESC
  `).all(lead.id);

  res.render('leads/view', {
    title: lead.customer_name,
    user, lead, tasks
  });
});

// GET /leads/:id/edit
router.get('/:id/edit', requireAuth, (req, res) => {
  const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(req.params.id);
  if (!lead) return res.redirect('/leads');
  const agents = db.prepare("SELECT id, name FROM users WHERE role = 'agent' AND status = 'active'").all();
  const properties = db.prepare("SELECT id, title FROM properties ORDER BY title").all();
  res.render('leads/edit', {
    title: 'Edit Lead',
    user: req.session.user,
    lead, agents, properties, error: null
  });
});

// POST /leads/:id/edit
router.post('/:id/edit', requireAuth, (req, res) => {
  const user = req.session.user;
  const {
    customer_name, phone, email, lead_source,
    interested_property_id, budget, preferred_location,
    assigned_agent_id, next_followup_date, notes, status
  } = req.body;

  db.prepare(`
    UPDATE leads SET customer_name=?, phone=?, email=?, lead_source=?,
      interested_property_id=?, budget=?, preferred_location=?,
      assigned_agent_id=?, next_followup_date=?, notes=?, status=?,
      updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `).run(
    customer_name, phone, email, lead_source,
    interested_property_id || null, parseFloat(budget) || 0,
    preferred_location, assigned_agent_id || null,
    next_followup_date || null, notes, status,
    req.params.id
  );

  db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?,?,?,?)')
    .run(user.id, 'update', 'lead', `Updated lead: ${customer_name}`);

  res.redirect(`/leads/${req.params.id}?success=Lead updated`);
});

// POST /leads/:id/convert - Convert lead to client
router.post('/:id/convert', requireAuth, (req, res) => {
  const user = req.session.user;
  const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(req.params.id);
  if (!lead) return res.redirect('/leads');

  // Check if already converted
  if (lead.status === 'converted' && lead.converted_client_id) {
    return res.redirect(`/clients/${lead.converted_client_id}?info=Lead already converted`);
  }

  // Check for existing client with same phone
  let client = db.prepare('SELECT * FROM clients WHERE phone = ?').get(lead.phone);
  if (!client) {
    const clientId = generateId('CLT');
    const result = db.prepare(`
      INSERT INTO clients (client_id, full_name, phone, email, client_type, budget_max,
        preferred_location, assigned_agent_id, created_by)
      VALUES (?,?,?,?,?,?,?,?)
    `).run(
      clientId, lead.customer_name, lead.phone, lead.email || '', 'buyer',
      lead.budget, lead.preferred_location,
      lead.assigned_agent_id, user.id
    );
    client = db.prepare('SELECT * FROM clients WHERE id = ?').get(result.lastInsertRowid);
  }

  db.prepare('UPDATE leads SET status=?, converted_client_id=?, updated_at=CURRENT_TIMESTAMP WHERE id=?')
    .run('converted', client.id, lead.id);

  db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?,?,?,?)')
    .run(user.id, 'convert', 'lead', `Converted lead ${lead.customer_name} to client`);

  res.redirect(`/clients/${client.id}?success=Lead converted to client`);
});

// POST /leads/:id/delete
router.post('/:id/delete', requireAuth, requireRole('admin', 'manager'), (req, res) => {
  const user = req.session.user;
  const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(req.params.id);
  if (lead) {
    db.prepare('DELETE FROM leads WHERE id = ?').run(req.params.id);
    db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?,?,?,?)')
      .run(user.id, 'delete', 'lead', `Deleted lead: ${lead.customer_name}`);
  }
  res.redirect('/leads?success=Lead deleted');
});

module.exports = router;
