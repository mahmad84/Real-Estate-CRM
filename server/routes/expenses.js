const express = require('express');
const router = express.Router();
const { db, generateId } = require('../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');

// GET /expenses
router.get('/', requireAuth, requireRole('admin', 'manager', 'accountant'), (req, res) => {
  const user = req.session.user;
  const { category, from_date, to_date, page = 1 } = req.query;
  const limit = 15;
  const offset = (parseInt(page) - 1) * limit;
  let where = '1=1';
  const params = [];

  if (category) { where += ' AND category = ?'; params.push(category); }
  if (from_date) { where += ' AND expense_date >= ?'; params.push(from_date); }
  if (to_date) { where += ' AND expense_date <= ?'; params.push(to_date); }

  const totalCount = db.prepare(`SELECT COUNT(*) as count FROM expenses WHERE ${where}`).get(...params).count;
  const expenses = db.prepare(`
    SELECT e.*, u.name as created_by_name
    FROM expenses e LEFT JOIN users u ON e.created_by = u.id
    WHERE ${where}
    ORDER BY e.expense_date DESC
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset);

  const totalAmount = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) as total FROM expenses WHERE ${where}
  `).get(...params).total;

  // Category breakdown
  const byCategory = db.prepare(`
    SELECT category, COALESCE(SUM(amount), 0) as total, COUNT(*) as count
    FROM expenses GROUP BY category ORDER BY total DESC
  `).all();

  res.render('expenses/index', {
    title: 'Expenses',
    user, expenses, byCategory, totalAmount,
    totalCount,
    totalPages: Math.ceil(totalCount / limit),
    currentPage: parseInt(page),
    filters: { category, from_date, to_date }
  });
});

// POST /expenses/add
router.post('/add', requireAuth, requireRole('admin', 'manager', 'accountant'), (req, res) => {
  const user = req.session.user;
  const {
    title, category, amount, expense_date,
    paid_to, payment_method, reference, notes
  } = req.body;

  const expenseId = generateId('EXP');
  db.prepare(`
    INSERT INTO expenses (expense_id, title, category, amount, expense_date,
      paid_to, payment_method, reference, notes, created_by)
    VALUES (?,?,?,?,?,?,?,?,?,?)
  `).run(
    expenseId, title, category, parseFloat(amount), expense_date,
    paid_to, payment_method, reference, notes, user.id
  );

  db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?,?,?,?)')
    .run(user.id, 'create', 'expense', `Added expense: ${title} - PKR ${amount}`);

  res.redirect('/expenses?success=Expense added');
});

// POST /expenses/:id/edit
router.post('/:id/edit', requireAuth, requireRole('admin', 'manager', 'accountant'), (req, res) => {
  const {
    title, category, amount, expense_date,
    paid_to, payment_method, reference, notes
  } = req.body;

  db.prepare(`
    UPDATE expenses SET title=?, category=?, amount=?, expense_date=?,
      paid_to=?, payment_method=?, reference=?, notes=?
    WHERE id=?
  `).run(title, category, parseFloat(amount), expense_date,
    paid_to, payment_method, reference, notes, req.params.id);

  res.redirect('/expenses?success=Expense updated');
});

// POST /expenses/:id/delete
router.post('/:id/delete', requireAuth, requireRole('admin', 'accountant'), (req, res) => {
  db.prepare('DELETE FROM expenses WHERE id = ?').run(req.params.id);
  res.redirect('/expenses?success=Expense deleted');
});

module.exports = router;
