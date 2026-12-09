const express = require('express');
const session = require('express-session');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Initialize database
const { initializeDatabase } = require('./db/database');
initializeDatabase();

// View engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));

// Session configuration (memory store – works without sqlite3 package)
app.use(session({
  secret: 'realestate_crm_secret_key_2024',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// Locals for every view
app.use((req, res, next) => {
  res.locals.currentUser = req.session.user || null;
  res.locals.successMsg = req.query.success || null;
  res.locals.errorMsg = req.query.error || null;
  res.locals.infoMsg = req.query.info || null;
  next();
});

// Routes
app.use('/', require('./routes/auth'));
app.use('/dashboard', require('./routes/dashboard'));
app.use('/properties', require('./routes/properties'));
app.use('/clients', require('./routes/clients'));
app.use('/leads', require('./routes/leads'));
app.use('/tasks', require('./routes/tasks'));
app.use('/appointments', require('./routes/appointments'));
app.use('/deals', require('./routes/deals'));
app.use('/rentals', require('./routes/rentals'));
app.use('/payments', require('./routes/payments'));
app.use('/expenses', require('./routes/expenses'));
app.use('/users', require('./routes/users'));
app.use('/reports', require('./routes/reports'));
app.use('/search', require('./routes/search'));

// Root redirect
app.get('/', (req, res) => {
  if (req.session && req.session.user) return res.redirect('/dashboard');
  res.redirect('/login');
});

// 404
app.use((req, res) => {
  res.status(404).render('error', {
    user: req.session.user || null,
    title: 'Page Not Found',
    message: 'The page you are looking for does not exist.',
    code: 404
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).render('error', {
    user: req.session.user || null,
    title: 'Server Error',
    message: err.message || 'An internal server error occurred.',
    code: 500
  });
});

app.listen(PORT, () => {
  console.log('\n╔══════════════════════════════════════╗');
  console.log('║   Real Estate CRM - Server Started   ║');
  console.log('╚══════════════════════════════════════╝');
  console.log(`\n🌐  URL: http://localhost:${PORT}`);
  console.log('\n📋  Login Credentials:');
  console.log('    Admin:      admin       / Admin@123');
  console.log('    Manager:    manager     / Manager@123');
  console.log('    Agent:      agent1      / Agent@123');
  console.log('    Accountant: accountant  / Account@123\n');
});
