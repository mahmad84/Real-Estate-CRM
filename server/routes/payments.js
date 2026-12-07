const express = require('express');
const router = express.Router();
const { db, generateId } = require('../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');

// GET /payments
router.get('/', requireAuth, requireRole('admin', 'manager', 'accountant'), (req, res) => {
  const user = req.session.user;
  const { type, method, status, from_date, to_date, page = 1 } = req.query;
  const limit = 15;
  const offset = (parseInt(page) - 1) * limit;
  let where = '1=1';
  const params = [];

  if (type) { where += ' AND p.payment_type = ?'; params.push(type); }
  if (method) { where += ' AND p.payment_method = ?'; params.push(method); }
  if (status) { where += ' AND p.status = ?'; params.push(status); }
  if (from_date) { where += ' AND p.payment_date >= ?'; params.push(from_date); }
  if (to_date) { where += ' AND p.payment_date <= ?'; params.push(to_date); }

  const totalCount = db.prepare(`SELECT COUNT(*) as count FROM payments p WHERE ${where}`).get(...params).count;
  const payments = db.prepare(`
    SELECT p.*, c.full_name as client_name,
      d.deal_id, r.rental_id
    FROM payments p
    LEFT JOIN clients c ON p.related_client_id = c.id
    LEFT JOIN deals d ON p.related_deal_id = d.id
    LEFT JOIN rentals r ON p.related_rental_id = r.id
    WHERE ${where}
    ORDER BY p.payment_date DESC
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset);

  const totalAmount = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) as total FROM payments p WHERE ${where} AND p.status = 'completed'
  `).get(...params).total;

  const deals = db.prepare("SELECT id, deal_id FROM deals ORDER BY deal_id DESC").all();
  const rentals = db.prepare("SELECT id, rental_id FROM rentals ORDER BY rental_id DESC").all();
  const clients = db.prepare("SELECT id, full_name FROM clients ORDER BY full_name").all();

  res.render('payments/index', {
    title: 'Payments',
    user, payments, deals, rentals, clients, totalAmount,
    totalCount,
    totalPages: Math.ceil(totalCount / limit),
    currentPage: parseInt(page),
    filters: { type, method, status, from_date, to_date }
  });
});

// POST /payments/add
router.post('/add', requireAuth, requireRole('admin', 'manager', 'accountant'), (req, res) => {
  const user = req.session.user;
  const {
    payment_type, payment_method, amount, related_deal_id,
    related_rental_id, related_client_id, payer_name,
    reference_number, payment_date, notes, status
  } = req.body;

  const paymentId = generateId('PAY');
  db.prepare(`
    INSERT INTO payments (payment_id, payment_type, payment_method, amount,
      related_deal_id, related_rental_id, related_client_id, payer_name,
      reference_number, payment_date, notes, status, created_by)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    paymentId, payment_type, payment_method, parseFloat(amount),
    related_deal_id || null, related_rental_id || null, related_client_id || null,
    payer_name, reference_number, payment_date, notes, status || 'completed', user.id
  );

  // Update deal remaining amount if booking/sale payment
  if (related_deal_id && (payment_type === 'booking_payment' || payment_type === 'sale_payment')) {
    const deal = db.prepare('SELECT * FROM deals WHERE id = ?').get(related_deal_id);
    if (deal) {
      const paid = parseFloat(amount);
      const newRemaining = Math.max(0, deal.remaining_amount - paid);
      const newBooking = deal.booking_amount + paid;
      db.prepare('UPDATE deals SET booking_amount=?, remaining_amount=?, updated_at=CURRENT_TIMESTAMP WHERE id=?')
        .run(newBooking, newRemaining, related_deal_id);
    }
  }

  db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?,?,?,?)')
    .run(user.id, 'create', 'payment', `Recorded payment: ${paymentId} - PKR ${amount}`);

  res.redirect('/payments?success=Payment recorded');
});

// GET /payments/:id
router.get('/:id', requireAuth, requireRole('admin', 'manager', 'accountant'), (req, res) => {
  const user = req.session.user;
  const payment = db.prepare(`
    SELECT p.*, c.full_name as client_name, d.deal_id, r.rental_id,
    u.name as created_by_name
    FROM payments p
    LEFT JOIN clients c ON p.related_client_id = c.id
    LEFT JOIN deals d ON p.related_deal_id = d.id
    LEFT JOIN rentals r ON p.related_rental_id = r.id
    LEFT JOIN users u ON p.created_by = u.id
    WHERE p.id = ?
  `).get(req.params.id);

  if (!payment) return res.redirect('/payments');
  res.render('payments/view', { title: `Payment - ${payment.payment_id}`, user, payment });
});

// POST /payments/:id/delete
router.post('/:id/delete', requireAuth, requireRole('admin', 'accountant'), (req, res) => {
  const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(req.params.id);
  if (payment) {
    if (payment.related_deal_id && (payment.payment_type === 'booking_payment' || payment.payment_type === 'sale_payment')) {
      const deal = db.prepare('SELECT * FROM deals WHERE id = ?').get(payment.related_deal_id);
      if (deal) {
        const removedAmount = parseFloat(payment.amount) || 0;
        db.prepare(`
          UPDATE deals SET
            booking_amount = MAX(0, booking_amount - ?),
            remaining_amount = MIN(negotiated_price, remaining_amount + ?),
            updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(removedAmount, removedAmount, deal.id);
      }
    }
    db.prepare('DELETE FROM payments WHERE id = ?').run(req.params.id);
  }
  res.redirect('/payments?success=Payment deleted');
});

module.exports = router;
