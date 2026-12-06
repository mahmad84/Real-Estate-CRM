const express = require('express');
const router = express.Router();
const { db } = require('../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');

// GET /tasks
router.get('/', requireAuth, (req, res) => {
  const user = req.session.user;
  const { status, priority, type, page = 1 } = req.query;
  const limit = 15;
  const offset = (parseInt(page) - 1) * limit;
  let where = '1=1';
  const params = [];

  if (user.role === 'agent') {
    where += ' AND (t.assigned_to = ? OR t.created_by = ?)';
    params.push(user.id, user.id);
  }
  if (status) { where += ' AND t.status = ?'; params.push(status); }
  if (priority) { where += ' AND t.priority = ?'; params.push(priority); }
  if (type) { where += ' AND t.task_type = ?'; params.push(type); }

  const totalCount = db.prepare(`SELECT COUNT(*) as count FROM tasks t WHERE ${where}`).get(...params).count;
  const tasks = db.prepare(`
    SELECT t.*, 
      u1.name as assigned_name,
      u2.name as created_by_name,
      c.full_name as client_name,
      l.customer_name as lead_name
    FROM tasks t
    LEFT JOIN users u1 ON t.assigned_to = u1.id
    LEFT JOIN users u2 ON t.created_by = u2.id
    LEFT JOIN clients c ON t.related_client_id = c.id
    LEFT JOIN leads l ON t.related_lead_id = l.id
    WHERE ${where}
    ORDER BY 
      CASE t.priority WHEN 'urgent' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END,
      t.due_date ASC
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset);

  const users = db.prepare("SELECT id, name FROM users WHERE status = 'active'").all();
  const clients = db.prepare("SELECT id, full_name FROM clients ORDER BY full_name").all();
  const leads = db.prepare("SELECT id, customer_name FROM leads WHERE status != 'converted' ORDER BY customer_name").all();

  // Overdue count
  const overdueCount = db.prepare(`
    SELECT COUNT(*) as count FROM tasks 
    WHERE status IN ('pending','in_progress') 
    AND due_date < datetime('now')
    ${user.role === 'agent' ? 'AND assigned_to = ' + user.id : ''}
  `).get().count;

  res.render('tasks/index', {
    title: 'Tasks & Follow-ups',
    user, tasks, users, clients, leads, overdueCount,
    totalCount,
    totalPages: Math.ceil(totalCount / limit),
    currentPage: parseInt(page),
    filters: { status, priority, type }
  });
});

// POST /tasks/add
router.post('/add', requireAuth, (req, res) => {
  const user = req.session.user;
  const {
    title, description, task_type, related_client_id, related_lead_id,
    assigned_to, due_date, priority, status
  } = req.body;

  db.prepare(`
    INSERT INTO tasks (title, description, task_type, related_client_id, related_lead_id,
      assigned_to, due_date, priority, status, created_by)
    VALUES (?,?,?,?,?,?,?,?,?,?)
  `).run(
    title, description, task_type || 'task',
    related_client_id || null, related_lead_id || null,
    assigned_to || user.id, due_date || null,
    priority || 'medium', status || 'pending', user.id
  );

  db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?,?,?,?)')
    .run(user.id, 'create', 'task', `Created task: ${title}`);

  res.redirect('/tasks?success=Task created');
});

// POST /tasks/:id/update-status
router.post('/:id/update-status', requireAuth, (req, res) => {
  const { status } = req.body;
  db.prepare('UPDATE tasks SET status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?')
    .run(status, req.params.id);
  res.json({ success: true });
});

// POST /tasks/:id/edit
router.post('/:id/edit', requireAuth, (req, res) => {
  const user = req.session.user;
  const {
    title, description, task_type, related_client_id, related_lead_id,
    assigned_to, due_date, priority, status
  } = req.body;

  db.prepare(`
    UPDATE tasks SET title=?, description=?, task_type=?,
      related_client_id=?, related_lead_id=?, assigned_to=?,
      due_date=?, priority=?, status=?, updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `).run(
    title, description, task_type,
    related_client_id || null, related_lead_id || null,
    assigned_to, due_date || null, priority, status,
    req.params.id
  );

  res.redirect('/tasks?success=Task updated');
});

// POST /tasks/:id/delete
router.post('/:id/delete', requireAuth, (req, res) => {
  db.prepare('DELETE FROM tasks WHERE id = ?').run(req.params.id);
  res.redirect('/tasks?success=Task deleted');
});

module.exports = router;
