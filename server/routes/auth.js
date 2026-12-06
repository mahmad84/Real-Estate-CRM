const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { db } = require('../db/database');

// GET /login
router.get('/login', (req, res) => {
  if (req.session && req.session.user) {
    return res.redirect('/dashboard');
  }
  res.render('login', { title: 'Login', error: null, success: null });
});

// POST /login
router.post('/login', (req, res) => {
  const { username, password, remember } = req.body;

  if (!username || !password) {
    return res.render('login', {
      title: 'Login',
      error: 'Please enter username and password.',
      success: null
    });
  }

  const user = db.prepare(
    'SELECT * FROM users WHERE (username = ? OR email = ?) AND status = ?'
  ).get(username, username, 'active');

  if (!user) {
    return res.render('login', {
      title: 'Login',
      error: 'Invalid credentials. Please try again.',
      success: null
    });
  }

  const passwordMatch = bcrypt.compareSync(password, user.password);
  if (!passwordMatch) {
    return res.render('login', {
      title: 'Login',
      error: 'Invalid credentials. Please try again.',
      success: null
    });
  }

  // Set session
  req.session.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    username: user.username,
    role: user.role,
    phone: user.phone,
    avatar: user.avatar
  };

  if (remember) {
    req.session.cookie.maxAge = 30 * 24 * 60 * 60 * 1000; // 30 days
  }

  // Log activity
  db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?, ?, ?, ?)')
    .run(user.id, 'login', 'auth', `User ${user.name} logged in`);

  const returnTo = req.session.returnTo || '/dashboard';
  delete req.session.returnTo;
  res.redirect(returnTo);
});

// GET /logout
router.get('/logout', (req, res) => {
  if (req.session.user) {
    db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?, ?, ?, ?)')
      .run(req.session.user.id, 'logout', 'auth', `User ${req.session.user.name} logged out`);
  }
  req.session.destroy((err) => {
    res.redirect('/login');
  });
});

// GET /forgot-password
router.get('/forgot-password', (req, res) => {
  res.render('forgot-password', { title: 'Forgot Password', message: null });
});

// POST /forgot-password
router.post('/forgot-password', (req, res) => {
  const { email } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  res.render('forgot-password', {
    title: 'Forgot Password',
    message: 'If this email is registered, password reset instructions will be sent. Please contact your administrator.'
  });
});

module.exports = router;
