const express = require('express');
const router = express.Router();
const { db } = require('../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');

// GET /reports
router.get('/', requireAuth, requireRole('admin', 'manager', 'accountant'), (req, res) => {
  const user = req.session.user;

  // Summary financials
  const totalRevenue = db.prepare("SELECT COALESCE(SUM(amount),0) as total FROM payments WHERE status='completed'").get().total;
  const totalExpenses = db.prepare("SELECT COALESCE(SUM(amount),0) as total FROM expenses").get().total;
  const netProfit = totalRevenue - totalExpenses;

  const totalSales = db.prepare("SELECT COALESCE(SUM(negotiated_price),0) as total, COUNT(*) as count FROM deals WHERE status='completed'").get();
  const totalRental = db.prepare("SELECT COALESCE(SUM(amount),0) as total FROM payments WHERE payment_type='monthly_rent'").get().total;

  // Monthly revenue last 12 months
  const monthlyRevenue = db.prepare(`
    SELECT strftime('%Y-%m', payment_date) as month,
    COALESCE(SUM(amount), 0) as revenue
    FROM payments WHERE status='completed'
    AND payment_date >= date('now', '-12 months')
    GROUP BY month ORDER BY month
  `).all();

  // Monthly expenses last 12 months
  const monthlyExpenses = db.prepare(`
    SELECT strftime('%Y-%m', expense_date) as month,
    COALESCE(SUM(amount), 0) as expenses
    FROM expenses
    WHERE expense_date >= date('now', '-12 months')
    GROUP BY month ORDER BY month
  `).all();

  // Agent performance
  const agentPerformance = db.prepare(`
    SELECT u.name, u.id,
    COUNT(DISTINCT d.id) as total_deals,
    COALESCE(SUM(CASE WHEN d.status='completed' THEN d.negotiated_price ELSE 0 END), 0) as sales_value,
    COALESCE(SUM(CASE WHEN d.status='completed' THEN d.commission ELSE 0 END), 0) as commission,
    COUNT(DISTINCT l.id) as total_leads,
    COUNT(DISTINCT c.id) as total_clients
    FROM users u
    LEFT JOIN deals d ON d.assigned_agent_id = u.id
    LEFT JOIN leads l ON l.assigned_agent_id = u.id
    LEFT JOIN clients c ON c.assigned_agent_id = u.id
    WHERE u.role = 'agent'
    GROUP BY u.id ORDER BY sales_value DESC
  `).all();

  // Property status breakdown
  const propStatus = db.prepare(`
    SELECT status, COUNT(*) as count FROM properties GROUP BY status
  `).all();

  // Lead conversion rates
  const leadStats = db.prepare(`
    SELECT status, COUNT(*) as count FROM leads GROUP BY status
  `).all();

  // Expense by category
  const expensesByCategory = db.prepare(`
    SELECT category, COALESCE(SUM(amount),0) as total FROM expenses GROUP BY category ORDER BY total DESC
  `).all();

  // Top properties by value
  const topProperties = db.prepare(`
    SELECT p.title, p.city, d.negotiated_price, d.deal_date
    FROM deals d JOIN properties p ON d.property_id = p.id
    WHERE d.status = 'completed'
    ORDER BY d.negotiated_price DESC LIMIT 10
  `).all();

  res.render('reports/index', {
    title: 'Reports & Analytics',
    user,
    summary: { totalRevenue, totalExpenses, netProfit, totalRental },
    totalSales,
    agentPerformance,
    propStatus,
    leadStats,
    expensesByCategory,
    topProperties,
    chartData: {
      monthlyRevenue: JSON.stringify(monthlyRevenue),
      monthlyExpenses: JSON.stringify(monthlyExpenses),
      agentPerformance: JSON.stringify(agentPerformance),
      propStatus: JSON.stringify(propStatus),
      leadStats: JSON.stringify(leadStats),
      expensesByCategory: JSON.stringify(expensesByCategory)
    }
  });
});

module.exports = router;
