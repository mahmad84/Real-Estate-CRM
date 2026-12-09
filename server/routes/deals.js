const express = require('express');
const router = express.Router();
const { db, generateId } = require('../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');

// GET /deals
router.get('/', requireAuth, (req, res) => {
  const user = req.session.user;
  const { search, status, page = 1 } = req.query;
  const limit = 15;
  const offset = (parseInt(page) - 1) * limit;
  let where = '1=1';
  const params = [];

  if (user.role === 'agent') {
    where += ' AND d.assigned_agent_id = ?';
    params.push(user.id);
  }
  if (search) {
    where += ' AND (d.deal_id LIKE ? OR p.title LIKE ? OR c.full_name LIKE ?)';
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (status) { where += ' AND d.status = ?'; params.push(status); }

  const totalCount = db.prepare(`
    SELECT COUNT(*) as count FROM deals d
    LEFT JOIN properties p ON d.property_id = p.id
    LEFT JOIN clients c ON d.buyer_id = c.id
    WHERE ${where}
  `).get(...params).count;

  const deals = db.prepare(`
    SELECT d.*, p.title as property_title, p.city as property_city,
      c.full_name as buyer_name, c.phone as buyer_phone,
      u.name as agent_name
    FROM deals d
    LEFT JOIN properties p ON d.property_id = p.id
    LEFT JOIN clients c ON d.buyer_id = c.id
    LEFT JOIN users u ON d.assigned_agent_id = u.id
    WHERE ${where}
    ORDER BY d.created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset);

  const properties = db.prepare("SELECT id, title FROM properties WHERE status NOT IN ('sold') ORDER BY title").all();
  const clients = db.prepare("SELECT id, full_name FROM clients ORDER BY full_name").all();
  const agents = db.prepare("SELECT id, name FROM users WHERE role = 'agent' AND status = 'active'").all();

  res.render('deals/index', {
    title: 'Sales & Deals',
    user, deals, properties, clients, agents,
    totalCount,
    totalPages: Math.ceil(totalCount / limit),
    currentPage: parseInt(page),
    filters: { search, status }
  });
});

// GET /deals/add
router.get('/add', requireAuth, requireRole('admin', 'manager', 'agent'), (req, res) => {
  const properties = db.prepare("SELECT id, title, sale_price FROM properties WHERE status = 'available' ORDER BY title").all();
  const clients = db.prepare("SELECT id, full_name FROM clients ORDER BY full_name").all();
  const agents = db.prepare("SELECT id, name FROM users WHERE role = 'agent' AND status = 'active'").all();
  res.render('deals/add', {
    title: 'New Deal',
    user: req.session.user,
    properties, clients, agents, error: null
  });
});

// POST /deals/add
router.post('/add', requireAuth, requireRole('admin', 'manager', 'agent'), (req, res) => {
  const user = req.session.user;
  const {
    property_id, buyer_id, seller_name, seller_phone,
    assigned_agent_id, sale_price, negotiated_price, booking_amount,
    deal_date, payment_status, status, commission, notes
  } = req.body;

  const negPrice = parseFloat(negotiated_price) || parseFloat(sale_price) || 0;
  const bookAmt = parseFloat(booking_amount) || 0;
  const remaining = negPrice - bookAmt;

  const dealId = generateId('DEAL');
  db.prepare(`
    INSERT INTO deals (deal_id, property_id, buyer_id, seller_name, seller_phone,
      assigned_agent_id, sale_price, negotiated_price, booking_amount, remaining_amount,
      deal_date, payment_status, status, commission, notes, created_by)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    dealId, property_id || null, buyer_id || null, seller_name, seller_phone,
    assigned_agent_id || user.id,
    parseFloat(sale_price) || 0, negPrice, bookAmt, remaining,
    deal_date || new Date().toISOString().split('T')[0],
    payment_status || 'pending', status || 'pending',
    parseFloat(commission) || 0, notes, user.id
  );

  // If deal completed, mark property as sold
  if (status === 'completed' && property_id) {
    db.prepare("UPDATE properties SET status = 'sold', updated_at = CURRENT_TIMESTAMP WHERE id = ?")
      .run(property_id);
  }

  db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?,?,?,?)')
    .run(user.id, 'create', 'deal', `Created deal ${dealId}`);

  res.redirect('/deals?success=Deal created successfully');
});

// GET /deals/:id
router.get('/:id', requireAuth, (req, res) => {
  const user = req.session.user;
  const deal = db.prepare(`
    SELECT d.*, p.title as property_title, p.city as property_city,
      p.sale_price as listed_price, p.type as property_type,
      c.full_name as buyer_name, c.phone as buyer_phone, c.email as buyer_email,
      u.name as agent_name, u.phone as agent_phone
    FROM deals d
    LEFT JOIN properties p ON d.property_id = p.id
    LEFT JOIN clients c ON d.buyer_id = c.id
    LEFT JOIN users u ON d.assigned_agent_id = u.id
    WHERE d.id = ?
  `).get(req.params.id);

  if (!deal) return res.redirect('/deals');

  const payments = db.prepare(`
    SELECT * FROM payments WHERE related_deal_id = ? ORDER BY payment_date DESC
  `).all(deal.id);

  res.render('deals/view', {
    title: `Deal - ${deal.deal_id}`,
    user, deal, payments
  });
});

// GET /deals/:id/invoice
router.get('/:id/invoice', requireAuth, (req, res) => {
  const deal = db.prepare(`
    SELECT d.*, p.title as property_title, p.city as property_city,
      p.type as property_type, p.total_area, p.area_unit,
      c.full_name as buyer_name, c.phone as buyer_phone, c.email as buyer_email, c.cnic as buyer_cnic,
      u.name as agent_name, u.phone as agent_phone
    FROM deals d
    LEFT JOIN properties p ON d.property_id = p.id
    LEFT JOIN clients c ON d.buyer_id = c.id
    LEFT JOIN users u ON d.assigned_agent_id = u.id
    WHERE d.id = ?
  `).get(req.params.id);
  if (!deal) return res.redirect('/deals');
  const payments = db.prepare('SELECT * FROM payments WHERE related_deal_id = ? ORDER BY payment_date').all(deal.id);
  res.render('deals/invoice', { title: 'Invoice - ' + deal.deal_id, user: req.session.user, deal, payments });
});

// GET /deals/:id/edit
router.get('/:id/edit', requireAuth, requireRole('admin', 'manager', 'agent'), (req, res) => {
  const deal = db.prepare('SELECT * FROM deals WHERE id = ?').get(req.params.id);
  if (!deal) return res.redirect('/deals');
  const properties = db.prepare("SELECT id, title FROM properties ORDER BY title").all();
  const clients = db.prepare("SELECT id, full_name FROM clients ORDER BY full_name").all();
  const agents = db.prepare("SELECT id, name FROM users WHERE role = 'agent' AND status = 'active'").all();
  res.render('deals/edit', {
    title: 'Edit Deal',
    user: req.session.user,
    deal, properties, clients, agents, error: null
  });
});

// POST /deals/:id/edit
router.post('/:id/edit', requireAuth, requireRole('admin', 'manager', 'agent'), (req, res) => {
  const user = req.session.user;
  const {
    property_id, buyer_id, seller_name, seller_phone,
    assigned_agent_id, sale_price, negotiated_price, booking_amount,
    deal_date, payment_status, status, commission, notes
  } = req.body;

  const negPrice = parseFloat(negotiated_price) || 0;
  const bookAmt = parseFloat(booking_amount) || 0;

  const oldDeal = db.prepare('SELECT * FROM deals WHERE id = ?').get(req.params.id);

  db.prepare(`
    UPDATE deals SET property_id=?, buyer_id=?, seller_name=?, seller_phone=?,
      assigned_agent_id=?, sale_price=?, negotiated_price=?, booking_amount=?,
      remaining_amount=?, deal_date=?, payment_status=?, status=?, commission=?,
      notes=?, updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `).run(
    property_id || null, buyer_id || null, seller_name, seller_phone,
    assigned_agent_id, parseFloat(sale_price) || 0, negPrice, bookAmt,
    negPrice - bookAmt, deal_date, payment_status, status,
    parseFloat(commission) || 0, notes, req.params.id
  );

  // Handle property status changes
  if (status === 'completed' && property_id) {
    db.prepare("UPDATE properties SET status = 'sold' WHERE id = ?").run(property_id);
  } else if (oldDeal && oldDeal.status === 'completed' && status !== 'completed' && oldDeal.property_id) {
    db.prepare("UPDATE properties SET status = 'available' WHERE id = ?").run(oldDeal.property_id);
  }
  if (oldDeal && oldDeal.property_id && property_id && String(oldDeal.property_id) !== String(property_id)) {
    if (oldDeal.status === 'completed') {
      db.prepare("UPDATE properties SET status = 'available' WHERE id = ?").run(oldDeal.property_id);
    }
  }

  db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?,?,?,?)')
    .run(user.id, 'update', 'deal', `Updated deal ${req.params.id}`);

  res.redirect(`/deals/${req.params.id}?success=Deal updated`);
});

// POST /deals/:id/delete
router.post('/:id/delete', requireAuth, requireRole('admin', 'manager'), (req, res) => {
  const user = req.session.user;
  const deal = db.prepare('SELECT * FROM deals WHERE id = ?').get(req.params.id);
  if (deal) {
    if (deal.status === 'completed' && deal.property_id) {
      db.prepare("UPDATE properties SET status = 'available' WHERE id = ?").run(deal.property_id);
    }
    db.prepare('DELETE FROM deals WHERE id = ?').run(req.params.id);
    db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?,?,?,?)')
      .run(user.id, 'delete', 'deal', `Deleted deal ${deal.deal_id}`);
  }
  res.redirect('/deals?success=Deal deleted');
});

module.exports = router;
