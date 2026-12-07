const express = require('express');
const router = express.Router();
const { db, generateId } = require('../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');

// GET /rentals
router.get('/', requireAuth, (req, res) => {
  const user = req.session.user;
  const { search, status, page = 1 } = req.query;
  const limit = 15;
  const offset = (parseInt(page) - 1) * limit;
  let where = '1=1';
  const params = [];

  if (user.role === 'agent') {
    where += ' AND r.assigned_agent_id = ?';
    params.push(user.id);
  }
  if (search) {
    where += ' AND (r.rental_id LIKE ? OR p.title LIKE ? OR c1.full_name LIKE ? OR c2.full_name LIKE ?)';
    params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (status) { where += ' AND r.status = ?'; params.push(status); }

  const totalCount = db.prepare(`
    SELECT COUNT(*) as count FROM rentals r
    LEFT JOIN properties p ON r.property_id = p.id
    LEFT JOIN clients c1 ON r.tenant_id = c1.id
    LEFT JOIN clients c2 ON r.landlord_id = c2.id
    WHERE ${where}
  `).get(...params).count;

  const rentals = db.prepare(`
    SELECT r.*, p.title as property_title, p.city as property_city,
      c1.full_name as tenant_name, c1.phone as tenant_phone,
      c2.full_name as landlord_name, u.name as agent_name
    FROM rentals r
    LEFT JOIN properties p ON r.property_id = p.id
    LEFT JOIN clients c1 ON r.tenant_id = c1.id
    LEFT JOIN clients c2 ON r.landlord_id = c2.id
    LEFT JOIN users u ON r.assigned_agent_id = u.id
    WHERE ${where}
    ORDER BY r.created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset);

  const properties = db.prepare("SELECT id, title FROM properties WHERE status IN ('available','rented') ORDER BY title").all();
  const clients = db.prepare("SELECT id, full_name, client_type FROM clients ORDER BY full_name").all();
  const agents = db.prepare("SELECT id, name FROM users WHERE role = 'agent' AND status = 'active'").all();

  // Expiring leases (next 30 days)
  const expiringLeases = db.prepare(`
    SELECT r.*, p.title as property_title, c1.full_name as tenant_name
    FROM rentals r
    LEFT JOIN properties p ON r.property_id = p.id
    LEFT JOIN clients c1 ON r.tenant_id = c1.id
    WHERE r.status = 'active'
    AND r.lease_end_date BETWEEN date('now') AND date('now', '+30 days')
    ORDER BY r.lease_end_date ASC
  `).all();

  res.render('rentals/index', {
    title: 'Rental Management',
    user, rentals, properties, clients, agents, expiringLeases,
    totalCount,
    totalPages: Math.ceil(totalCount / limit),
    currentPage: parseInt(page),
    filters: { search, status }
  });
});

// GET /rentals/add
router.get('/add', requireAuth, requireRole('admin', 'manager', 'agent'), (req, res) => {
  const properties = db.prepare("SELECT id, title, monthly_rent, security_deposit FROM properties WHERE status = 'available' ORDER BY title").all();
  const clients = db.prepare("SELECT id, full_name, client_type FROM clients ORDER BY full_name").all();
  const agents = db.prepare("SELECT id, name FROM users WHERE role = 'agent' AND status = 'active'").all();
  res.render('rentals/add', {
    title: 'New Rental Agreement',
    user: req.session.user,
    properties, clients, agents, error: null
  });
});

// POST /rentals/add
router.post('/add', requireAuth, requireRole('admin', 'manager', 'agent'), (req, res) => {
  const user = req.session.user;
  const {
    property_id, landlord_id, tenant_id, monthly_rent,
    security_deposit, lease_start_date, lease_end_date,
    payment_due_day, assigned_agent_id, status, notes
  } = req.body;

  const rentalId = generateId('RENT');
  db.prepare(`
    INSERT INTO rentals (rental_id, property_id, landlord_id, tenant_id,
      monthly_rent, security_deposit, lease_start_date, lease_end_date,
      payment_due_day, assigned_agent_id, status, notes, created_by)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    rentalId, property_id || null, landlord_id || null, tenant_id || null,
    parseFloat(monthly_rent) || 0, parseFloat(security_deposit) || 0,
    lease_start_date, lease_end_date,
    parseInt(payment_due_day) || 1,
    assigned_agent_id || user.id,
    status || 'active', notes, user.id
  );

  // Mark property as rented
  if (property_id && status === 'active') {
    db.prepare("UPDATE properties SET status = 'rented', updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(property_id);
  }

  db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?,?,?,?)')
    .run(user.id, 'create', 'rental', `Created rental agreement ${rentalId}`);

  res.redirect('/rentals?success=Rental agreement created');
});

// GET /rentals/:id
router.get('/:id', requireAuth, (req, res) => {
  const user = req.session.user;
  const rental = db.prepare(`
    SELECT r.*, p.title as property_title, p.city as property_city,
      c1.full_name as tenant_name, c1.phone as tenant_phone,
      c2.full_name as landlord_name, c2.phone as landlord_phone,
      u.name as agent_name
    FROM rentals r
    LEFT JOIN properties p ON r.property_id = p.id
    LEFT JOIN clients c1 ON r.tenant_id = c1.id
    LEFT JOIN clients c2 ON r.landlord_id = c2.id
    LEFT JOIN users u ON r.assigned_agent_id = u.id
    WHERE r.id = ?
  `).get(req.params.id);

  if (!rental) return res.redirect('/rentals');

  const payments = db.prepare(`
    SELECT * FROM payments WHERE related_rental_id = ? ORDER BY payment_date DESC
  `).all(rental.id);

  const totalPaid = payments.reduce((sum, p) => sum + p.amount, 0);

  res.render('rentals/view', {
    title: `Rental - ${rental.rental_id}`,
    user, rental, payments, totalPaid
  });
});

// GET /rentals/:id/edit
router.get('/:id/edit', requireAuth, requireRole('admin', 'manager', 'agent'), (req, res) => {
  const rental = db.prepare('SELECT * FROM rentals WHERE id = ?').get(req.params.id);
  if (!rental) return res.redirect('/rentals');
  const properties = db.prepare("SELECT id, title FROM properties ORDER BY title").all();
  const clients = db.prepare("SELECT id, full_name FROM clients ORDER BY full_name").all();
  const agents = db.prepare("SELECT id, name FROM users WHERE role = 'agent' AND status = 'active'").all();
  res.render('rentals/edit', {
    title: 'Edit Rental',
    user: req.session.user,
    rental, properties, clients, agents, error: null
  });
});

// POST /rentals/:id/edit
router.post('/:id/edit', requireAuth, requireRole('admin', 'manager', 'agent'), (req, res) => {
  const user = req.session.user;
  const {
    property_id, landlord_id, tenant_id, monthly_rent,
    security_deposit, lease_start_date, lease_end_date,
    payment_due_day, assigned_agent_id, status, notes
  } = req.body;

  const oldRental = db.prepare('SELECT * FROM rentals WHERE id = ?').get(req.params.id);

  db.prepare(`
    UPDATE rentals SET property_id=?, landlord_id=?, tenant_id=?,
      monthly_rent=?, security_deposit=?, lease_start_date=?, lease_end_date=?,
      payment_due_day=?, assigned_agent_id=?, status=?, notes=?,
      updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `).run(
    property_id || null, landlord_id || null, tenant_id || null,
    parseFloat(monthly_rent) || 0, parseFloat(security_deposit) || 0,
    lease_start_date, lease_end_date,
    parseInt(payment_due_day) || 1, assigned_agent_id, status, notes,
    req.params.id
  );

  if (oldRental && oldRental.property_id) {
    if (status === 'terminated' || status === 'expired') {
      db.prepare("UPDATE properties SET status = 'available' WHERE id = ?").run(oldRental.property_id);
    }
  }
  if (property_id && status === 'active') {
    if (oldRental && oldRental.property_id && String(oldRental.property_id) !== String(property_id)) {
      if (oldRental.status === 'active') {
        db.prepare("UPDATE properties SET status = 'available' WHERE id = ?").run(oldRental.property_id);
      }
    }
    db.prepare("UPDATE properties SET status = 'rented' WHERE id = ?").run(property_id);
  }

  res.redirect(`/rentals/${req.params.id}?success=Rental updated`);
});

// POST /rentals/:id/delete
router.post('/:id/delete', requireAuth, requireRole('admin', 'manager'), (req, res) => {
  const rental = db.prepare('SELECT * FROM rentals WHERE id = ?').get(req.params.id);
  if (rental) {
    if (rental.status === 'active' && rental.property_id) {
      db.prepare("UPDATE properties SET status = 'available' WHERE id = ?").run(rental.property_id);
    }
    db.prepare('DELETE FROM rentals WHERE id = ?').run(req.params.id);
  }
  res.redirect('/rentals?success=Rental deleted');
});

module.exports = router;
