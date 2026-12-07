const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { db } = require('../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');

// GET /users
router.get('/', requireAuth, requireRole('admin', 'manager'), (req, res) => {
  const user = req.session.user;
  const { search, role, status } = req.query;
  let where = '1=1';
  const params = [];

  if (user.role === 'manager') {
    where += " AND role NOT IN ('admin')";
  }
  if (search) {
    where += ' AND (name LIKE ? OR email LIKE ? OR username LIKE ?)';
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (role) { where += ' AND role = ?'; params.push(role); }
  if (status) { where += ' AND status = ?'; params.push(status); }

  const users = db.prepare(`SELECT * FROM users WHERE ${where} ORDER BY created_at DESC`).all(...params);

  res.render('users/index', {
    title: 'User Management',
    user, users,
    filters: { search, role, status }
  });
});

// GET /users/add  — MUST be before /:id
router.get('/add', requireAuth, requireRole('admin'), (req, res) => {
  res.render('users/add', { title: 'Add User', user: req.session.user, error: null });
});

// GET /users/profile  — MUST be before /:id
router.get('/profile', requireAuth, (req, res) => {
  const profileUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.user.id);
  res.render('users/profile', {
    title: 'My Profile',
    user: req.session.user,
    profileUser,
    error: null, success: null
  });
});

// POST /users/profile
router.post('/profile', requireAuth, (req, res) => {
  const { name, phone, current_password, new_password } = req.body;
  const dbUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.user.id);

  if (new_password && new_password.length > 0) {
    if (new_password.length < 6) {
      return res.render('users/profile', {
        title: 'My Profile', user: req.session.user, profileUser: dbUser,
        error: 'New password must be at least 6 characters.', success: null
      });
    }
    if (!bcrypt.compareSync(current_password, dbUser.password)) {
      return res.render('users/profile', {
        title: 'My Profile', user: req.session.user, profileUser: dbUser,
        error: 'Current password is incorrect.', success: null
      });
    }
    const hashed = bcrypt.hashSync(new_password, 10);
    db.prepare('UPDATE users SET name=?, phone=?, password=?, updated_at=CURRENT_TIMESTAMP WHERE id=?')
      .run(name, phone, hashed, dbUser.id);
  } else {
    db.prepare('UPDATE users SET name=?, phone=?, updated_at=CURRENT_TIMESTAMP WHERE id=?')
      .run(name, phone, dbUser.id);
  }

  req.session.user.name = name;
  req.session.user.phone = phone;

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(dbUser.id);
  res.render('users/profile', {
    title: 'My Profile', user: req.session.user, profileUser: updated,
    error: null, success: 'Profile updated successfully.'
  });
});

// POST /users/add
router.post('/add', requireAuth, requireRole('admin'), (req, res) => {
  const { name, email, username, password, role, phone, status } = req.body;

  const existing = db.prepare('SELECT id FROM users WHERE username = ? OR email = ?').get(username, email);
  if (existing) {
    return res.render('users/add', {
      title: 'Add User', user: req.session.user,
      error: 'Username or email already exists.'
    });
  }

  const hashed = bcrypt.hashSync(password, 10);
  db.prepare('INSERT INTO users (name, email, username, password, role, phone, status) VALUES (?,?,?,?,?,?,?)')
    .run(name, email, username, hashed, role, phone, status || 'active');

  db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?,?,?,?)')
    .run(req.session.user.id, 'create', 'user', `Created user: ${name}`);

  res.redirect('/users?success=User created');
});

// GET /users/:id/edit
router.get('/:id/edit', requireAuth, requireRole('admin'), (req, res) => {
  const targetUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!targetUser) return res.redirect('/users');
  res.render('users/edit', { title: 'Edit User', user: req.session.user, targetUser, error: null });
});

// POST /users/:id/edit
router.post('/:id/edit', requireAuth, requireRole('admin'), (req, res) => {
  const { name, email, username, role, phone, status, password } = req.body;

  if (password && password.length >= 6) {
    const hashed = bcrypt.hashSync(password, 10);
    db.prepare('UPDATE users SET name=?,email=?,username=?,role=?,phone=?,status=?,password=?,updated_at=CURRENT_TIMESTAMP WHERE id=?')
      .run(name, email, username, role, phone, status, hashed, req.params.id);
  } else {
    db.prepare('UPDATE users SET name=?,email=?,username=?,role=?,phone=?,status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?')
      .run(name, email, username, role, phone, status, req.params.id);
  }

  if (parseInt(req.params.id) === req.session.user.id) {
    req.session.user.name = name;
    req.session.user.email = email;
  }

  res.redirect('/users?success=User updated');
});

// POST /users/:id/toggle-status
router.post('/:id/toggle-status', requireAuth, requireRole('admin'), (req, res) => {
  const targetUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (targetUser && targetUser.id !== req.session.user.id) {
    const newStatus = targetUser.status === 'active' ? 'inactive' : 'active';
    db.prepare('UPDATE users SET status=? WHERE id=?').run(newStatus, req.params.id);
  }
  res.redirect('/users?success=User status updated');
});

// POST /users/:id/delete
router.post('/:id/delete', requireAuth, requireRole('admin'), (req, res) => {
  if (parseInt(req.params.id) !== req.session.user.id) {
    db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  }
  res.redirect('/users?success=User deleted');
});

module.exports = router;
