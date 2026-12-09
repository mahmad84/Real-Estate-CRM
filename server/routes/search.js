'use strict';
const express = require('express');
const router  = express.Router();
const { db }  = require('../db/database');
const { requireAuth } = require('../middleware/auth');

// GET /search?q=...
router.get('/', requireAuth, (req, res) => {
  const q = (req.query.q || '').trim();

  if (!q) {
    return res.render('search', {
      title: 'Search',
      user: req.session.user,
      query: '',
      properties: [],
      clients: [],
      leads: [],
      totalResults: 0
    });
  }

  const like = `%${q}%`;

  const properties = db.prepare(`
    SELECT id, property_id, title, type, category, status, city, area, sale_price, monthly_rent, total_area, area_unit
    FROM properties
    WHERE title LIKE ? OR property_id LIKE ? OR city LIKE ? OR area LIKE ? OR society LIKE ? OR owner_name LIKE ?
    ORDER BY created_at DESC
    LIMIT 20
  `).all(like, like, like, like, like, like);

  const clients = db.prepare(`
    SELECT c.id, c.client_id, c.full_name, c.phone, c.email, c.client_type, c.city, c.status,
           u.name as agent_name
    FROM clients c
    LEFT JOIN users u ON c.assigned_agent_id = u.id
    WHERE c.full_name LIKE ? OR c.phone LIKE ? OR c.client_id LIKE ? OR c.email LIKE ? OR c.cnic LIKE ? OR c.city LIKE ?
    ORDER BY c.created_at DESC
    LIMIT 20
  `).all(like, like, like, like, like, like);

  const leads = db.prepare(`
    SELECT l.id, l.lead_id, l.customer_name, l.phone, l.email, l.lead_source, l.status,
           l.budget, l.preferred_location,
           u.name as agent_name
    FROM leads l
    LEFT JOIN users u ON l.assigned_agent_id = u.id
    WHERE l.customer_name LIKE ? OR l.phone LIKE ? OR l.lead_id LIKE ? OR l.email LIKE ? OR l.preferred_location LIKE ?
    ORDER BY l.created_at DESC
    LIMIT 20
  `).all(like, like, like, like, like);

  const totalResults = properties.length + clients.length + leads.length;

  res.render('search', {
    title: `Search: "${q}"`,
    user: req.session.user,
    query: q,
    properties,
    clients,
    leads,
    totalResults
  });
});

module.exports = router;
