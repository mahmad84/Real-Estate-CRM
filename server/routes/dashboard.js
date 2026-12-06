const express = require('express');
const router = express.Router();
const { db } = require('../db/database');
const { requireAuth } = require('../middleware/auth');

router.get('/', requireAuth, (req, res) => {
  const user = req.session.user;

  // Core statistics
  const totalProperties = db.prepare('SELECT COUNT(*) as count FROM properties').get().count;
  const availableProperties = db.prepare("SELECT COUNT(*) as count FROM properties WHERE status = 'available'").get().count;
  const soldProperties = db.prepare("SELECT COUNT(*) as count FROM properties WHERE status = 'sold'").get().count;
  const rentedProperties = db.prepare("SELECT COUNT(*) as count FROM properties WHERE status = 'rented'").get().count;

  const totalClients = db.prepare('SELECT COUNT(*) as count FROM clients').get().count;
  const totalLeads = db.prepare('SELECT COUNT(*) as count FROM leads').get().count;
  const newLeads = db.prepare("SELECT COUNT(*) as count FROM leads WHERE status = 'new'").get().count;
  const convertedLeads = db.prepare("SELECT COUNT(*) as count FROM leads WHERE status = 'converted'").get().count;

  const totalAgents = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'agent' AND status = 'active'").get().count;

  const totalSalesResult = db.prepare("SELECT COALESCE(SUM(negotiated_price), 0) as total FROM deals WHERE status = 'completed'").get();
  const totalSales = totalSalesResult.total;

  const totalRentalResult = db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE payment_type = 'monthly_rent'").get();
  const totalRentalIncome = totalRentalResult.total;

  const pendingPaymentsResult = db.prepare("SELECT COALESCE(SUM(remaining_amount), 0) as total FROM deals WHERE status != 'cancelled'").get();
  const pendingPayments = pendingPaymentsResult.total;

  const totalExpensesResult = db.prepare('SELECT COALESCE(SUM(amount), 0) as total FROM expenses').get();
  const totalExpenses = totalExpensesResult.total;

  const totalRevenueResult = db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE status = 'completed'").get();
  const totalRevenue = totalRevenueResult.total;

  // Recent activities
  const recentActivities = db.prepare(`
    SELECT al.*, u.name as user_name 
    FROM activity_log al 
    LEFT JOIN users u ON al.user_id = u.id 
    ORDER BY al.created_at DESC LIMIT 10
  `).all();

  // Recent clients
  const recentClients = db.prepare(`
    SELECT c.*, u.name as agent_name 
    FROM clients c 
    LEFT JOIN users u ON c.assigned_agent_id = u.id 
    ORDER BY c.created_at DESC LIMIT 5
  `).all();

  // Recent properties
  const recentProperties = db.prepare(`
    SELECT p.*, u.name as agent_name,
    (SELECT image_path FROM property_images WHERE property_id = p.id AND is_primary = 1 LIMIT 1) as primary_image
    FROM properties p 
    LEFT JOIN users u ON p.assigned_agent_id = u.id 
    ORDER BY p.created_at DESC LIMIT 5
  `).all();

  // Upcoming appointments
  const upcomingAppointments = db.prepare(`
    SELECT a.*, c.full_name as client_name, p.title as property_title, u.name as agent_name
    FROM appointments a
    LEFT JOIN clients c ON a.client_id = c.id
    LEFT JOIN properties p ON a.property_id = p.id
    LEFT JOIN users u ON a.assigned_agent_id = u.id
    WHERE a.appointment_date >= date('now') AND a.status IN ('scheduled','confirmed')
    ORDER BY a.appointment_date ASC, a.appointment_time ASC
    LIMIT 5
  `).all();

  // Pending follow-ups
  const pendingFollowups = db.prepare(`
    SELECT t.*, u.name as assigned_name,
    c.full_name as client_name, l.customer_name as lead_name
    FROM tasks t
    LEFT JOIN users u ON t.assigned_to = u.id
    LEFT JOIN clients c ON t.related_client_id = c.id
    LEFT JOIN leads l ON t.related_lead_id = l.id
    WHERE t.status IN ('pending','in_progress')
    AND (t.assigned_to = ? OR ? = 'admin' OR ? = 'manager')
    ORDER BY t.due_date ASC LIMIT 5
  `).all(user.id, user.role, user.role);

  // Recent transactions
  const recentTransactions = db.prepare(`
    SELECT p.*, c.full_name as client_name
    FROM payments p
    LEFT JOIN clients c ON p.related_client_id = c.id
    ORDER BY p.created_at DESC LIMIT 5
  `).all();

  // Monthly sales chart data (last 6 months)
  const monthlySales = db.prepare(`
    SELECT strftime('%Y-%m', deal_date) as month,
    COUNT(*) as count,
    COALESCE(SUM(negotiated_price), 0) as total
    FROM deals
    WHERE status = 'completed'
    AND deal_date >= date('now', '-6 months')
    GROUP BY month ORDER BY month ASC
  `).all();

  // Monthly rental income (last 6 months)
  const monthlyRental = db.prepare(`
    SELECT strftime('%Y-%m', payment_date) as month,
    COALESCE(SUM(amount), 0) as total
    FROM payments
    WHERE payment_type = 'monthly_rent'
    AND payment_date >= date('now', '-6 months')
    GROUP BY month ORDER BY month ASC
  `).all();

  // Lead sources chart
  const leadSources = db.prepare(`
    SELECT lead_source, COUNT(*) as count FROM leads GROUP BY lead_source
  `).all();

  // Property types chart
  const propertyTypes = db.prepare(`
    SELECT type, COUNT(*) as count FROM properties GROUP BY type
  `).all();

  // Lease expiry reminders
  const expiringLeases = db.prepare(`
    SELECT r.*, p.title as property_title, 
    c1.full_name as tenant_name, c2.full_name as landlord_name
    FROM rentals r
    LEFT JOIN properties p ON r.property_id = p.id
    LEFT JOIN clients c1 ON r.tenant_id = c1.id
    LEFT JOIN clients c2 ON r.landlord_id = c2.id
    WHERE r.status = 'active'
    AND r.lease_end_date BETWEEN date('now') AND date('now', '+30 days')
    ORDER BY r.lease_end_date ASC LIMIT 5
  `).all();

  res.render('dashboard', {
    title: 'Dashboard',
    user,
    stats: {
      totalProperties, availableProperties, soldProperties, rentedProperties,
      totalClients, totalLeads, newLeads, convertedLeads,
      totalAgents, totalSales, totalRentalIncome, pendingPayments,
      totalExpenses, totalRevenue
    },
    recentActivities,
    recentClients,
    recentProperties,
    upcomingAppointments,
    pendingFollowups,
    recentTransactions,
    expiringLeases,
    chartData: {
      monthlySales: JSON.stringify(monthlySales),
      monthlyRental: JSON.stringify(monthlyRental),
      leadSources: JSON.stringify(leadSources),
      propertyTypes: JSON.stringify(propertyTypes)
    }
  });
});

module.exports = router;
