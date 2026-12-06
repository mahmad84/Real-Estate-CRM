'use strict';
const path = require('path');
const bcrypt = require('bcryptjs');

// ── Try to load better-sqlite3 (needs build tools) ─────────────────────────
let Database;
try {
  Database = require('better-sqlite3');
} catch (e) {
  console.error('\n❌  better-sqlite3 could not be loaded.');
  console.error('    Run:  npm install  (may need Python + VS Build Tools)');
  console.error('    Or open install.bat\n');
  process.exit(1);
}

const DB_PATH = path.join(__dirname, '..', '..', 'crm.db');
const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ─── Schema ─────────────────────────────────────────────────────────────────
function initializeDatabase() {

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'agent',
      phone TEXT,
      avatar TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS properties (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      property_id TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      type TEXT NOT NULL,
      category TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'available',
      description TEXT,
      country TEXT DEFAULT 'Pakistan',
      city TEXT,
      area TEXT,
      society TEXT,
      block TEXT,
      street_address TEXT,
      map_url TEXT,
      bedrooms INTEGER DEFAULT 0,
      bathrooms INTEGER DEFAULT 0,
      kitchen INTEGER DEFAULT 0,
      floors INTEGER DEFAULT 1,
      total_area REAL DEFAULT 0,
      area_unit TEXT DEFAULT 'Marla',
      parking_spaces INTEGER DEFAULT 0,
      furnished TEXT DEFAULT 'unfurnished',
      construction_year INTEGER,
      sale_price REAL DEFAULT 0,
      monthly_rent REAL DEFAULT 0,
      security_deposit REAL DEFAULT 0,
      maintenance_charges REAL DEFAULT 0,
      negotiable INTEGER DEFAULT 0,
      owner_name TEXT,
      owner_phone TEXT,
      assigned_agent_id INTEGER,
      video_url TEXT,
      featured INTEGER DEFAULT 0,
      created_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS property_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      property_id INTEGER NOT NULL,
      image_path TEXT NOT NULL,
      is_primary INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS property_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      property_id INTEGER NOT NULL,
      doc_name TEXT NOT NULL,
      doc_path TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_id TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      whatsapp TEXT,
      email TEXT,
      cnic TEXT,
      address TEXT,
      city TEXT,
      client_type TEXT NOT NULL,
      budget_min REAL DEFAULT 0,
      budget_max REAL DEFAULT 0,
      preferred_location TEXT,
      preferred_property_type TEXT,
      assigned_agent_id INTEGER,
      notes TEXT,
      status TEXT DEFAULT 'active',
      created_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id TEXT UNIQUE NOT NULL,
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT,
      lead_source TEXT NOT NULL,
      interested_property_id INTEGER,
      budget REAL DEFAULT 0,
      preferred_location TEXT,
      assigned_agent_id INTEGER,
      lead_date DATETIME DEFAULT CURRENT_TIMESTAMP,
      next_followup_date DATETIME,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'new',
      converted_client_id INTEGER,
      created_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      task_type TEXT DEFAULT 'task',
      related_client_id INTEGER,
      related_lead_id INTEGER,
      assigned_to INTEGER,
      due_date DATETIME,
      priority TEXT DEFAULT 'medium',
      status TEXT DEFAULT 'pending',
      created_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      appointment_id TEXT UNIQUE NOT NULL,
      client_id INTEGER,
      property_id INTEGER,
      assigned_agent_id INTEGER,
      appointment_date DATE NOT NULL,
      appointment_time TIME NOT NULL,
      location TEXT,
      notes TEXT,
      status TEXT DEFAULT 'scheduled',
      created_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS deals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      deal_id TEXT UNIQUE NOT NULL,
      property_id INTEGER,
      buyer_id INTEGER,
      seller_name TEXT,
      seller_phone TEXT,
      assigned_agent_id INTEGER,
      sale_price REAL DEFAULT 0,
      negotiated_price REAL DEFAULT 0,
      booking_amount REAL DEFAULT 0,
      remaining_amount REAL DEFAULT 0,
      deal_date DATE,
      payment_status TEXT DEFAULT 'pending',
      status TEXT DEFAULT 'pending',
      commission REAL DEFAULT 0,
      notes TEXT,
      created_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS rentals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rental_id TEXT UNIQUE NOT NULL,
      property_id INTEGER,
      landlord_id INTEGER,
      tenant_id INTEGER,
      monthly_rent REAL DEFAULT 0,
      security_deposit REAL DEFAULT 0,
      lease_start_date DATE,
      lease_end_date DATE,
      payment_due_day INTEGER DEFAULT 1,
      assigned_agent_id INTEGER,
      agreement_doc TEXT,
      status TEXT DEFAULT 'active',
      notes TEXT,
      created_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payment_id TEXT UNIQUE NOT NULL,
      payment_type TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      amount REAL NOT NULL,
      related_deal_id INTEGER,
      related_rental_id INTEGER,
      related_client_id INTEGER,
      payer_name TEXT,
      reference_number TEXT,
      payment_date DATE NOT NULL,
      notes TEXT,
      status TEXT DEFAULT 'completed',
      created_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      expense_id TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      amount REAL NOT NULL,
      expense_date DATE NOT NULL,
      paid_to TEXT,
      payment_method TEXT,
      reference TEXT,
      notes TEXT,
      receipt_path TEXT,
      created_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS activity_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      action TEXT NOT NULL,
      module TEXT,
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Seed default admin
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get('admin');
  if (!existing) {
    const users = [
      ['System Administrator', 'admin@realestate.com',    'admin',      'Admin@123',   'admin'],
      ['Sarah Manager',        'manager@realestate.com',  'manager',    'Manager@123', 'manager'],
      ['Ali Agent',            'agent@realestate.com',    'agent1',     'Agent@123',   'agent'],
      ['Accounts User',        'accounts@realestate.com', 'accountant', 'Account@123', 'accountant'],
    ];
    const stmt = db.prepare(
      'INSERT INTO users (name, email, username, password, role, phone, status) VALUES (?,?,?,?,?,?,?)'
    );
    for (const [name, email, username, pass, role] of users) {
      stmt.run(name, email, username, bcrypt.hashSync(pass, 10), role, '030000000' + Math.floor(Math.random()*9), 'active');
    }
    console.log('✅  Default users seeded.');
  }

  console.log('✅  Database ready:', DB_PATH);
}

function generateId(prefix) {
  const ts  = Date.now().toString().slice(-6);
  const rnd = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
  return `${prefix}-${ts}${rnd}`;
}

module.exports = { db, initializeDatabase, generateId };
