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

  // ── Seed sample demo data ───────────────────────────────────────────────
  const propCount = db.prepare('SELECT COUNT(*) as c FROM properties').get().c;
  if (propCount === 0) {
    const adminUser = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
    const agentUser = db.prepare("SELECT id FROM users WHERE username = 'agent1'").get();
    const adminId  = adminUser  ? adminUser.id  : 1;
    const agentId  = agentUser  ? agentUser.id  : 3;

    // 5 sample properties
    const propStmt = db.prepare(`
      INSERT INTO properties (property_id, title, type, category, status, description,
        country, city, area, society, bedrooms, bathrooms, floors, total_area, area_unit,
        furnished, sale_price, monthly_rent, security_deposit, owner_name, owner_phone,
        assigned_agent_id, featured, created_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `);
    propStmt.run('PROP-001001', '5 Marla Modern House DHA', 'House', 'sale', 'available',
      'Beautiful modern house in DHA Phase 5 with all amenities, marble flooring, and park facing.',
      'Pakistan', 'Lahore', 'DHA Phase 5', 'DHA', 4, 3, 2, 5, 'Marla',
      'semi-furnished', 18500000, 0, 0, 'Mr. Shahid Khan', '03001234567', agentId, 1, adminId);

    propStmt.run('PROP-002002', 'Luxury 3-Bed Apartment Clifton', 'Apartment', 'sale', 'available',
      'High-rise apartment in Clifton Block 5 with sea view, gym, and 24/7 security.',
      'Pakistan', 'Karachi', 'Clifton Block 5', 'Clifton', 3, 2, 1, 2200, 'Sq Ft',
      'fully-furnished', 22000000, 0, 0, 'Mrs. Fatima Ali', '03021234567', agentId, 1, adminId);

    propStmt.run('PROP-003003', '10 Marla Residential Plot F-10', 'Plot', 'sale', 'available',
      'Prime location 10 Marla plot in F-10/2 Islamabad. All utilities available. Ready for construction.',
      'Pakistan', 'Islamabad', 'F-10/2', 'CDA', 0, 0, 0, 10, 'Marla',
      'unfurnished', 35000000, 0, 0, 'Mr. Tariq Mehmood', '03331234567', agentId, 0, adminId);

    propStmt.run('PROP-004004', '2-Bed Upper Portion for Rent', 'House', 'rent', 'available',
      'Well-maintained upper portion in Gulberg III. Separate entrance, parking, 24-hour water supply.',
      'Pakistan', 'Lahore', 'Gulberg III', 'Gulberg', 2, 2, 1, 5, 'Marla',
      'unfurnished', 0, 55000, 110000, 'Mr. Kamran Baig', '03451234567', agentId, 0, adminId);

    propStmt.run('PROP-005005', 'Commercial Shop DHA Commercial Area', 'Shop', 'rent', 'available',
      'Ground floor shop in DHA Y-Block commercial area. High footfall area, suitable for any business.',
      'Pakistan', 'Lahore', 'DHA Y-Block', 'DHA', 0, 1, 1, 450, 'Sq Ft',
      'unfurnished', 0, 120000, 240000, 'Mr. Imran Sheikh', '03111234567', agentId, 0, adminId);

    console.log('✅  Sample properties seeded.');
  }

  const clientCount = db.prepare('SELECT COUNT(*) as c FROM clients').get().c;
  if (clientCount === 0) {
    const adminUser = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
    const agentUser = db.prepare("SELECT id FROM users WHERE username = 'agent1'").get();
    const adminId  = adminUser  ? adminUser.id  : 1;
    const agentId  = agentUser  ? agentUser.id  : 3;

    const cStmt = db.prepare(`
      INSERT INTO clients (client_id, full_name, phone, whatsapp, email, cnic, city,
        client_type, budget_min, budget_max, preferred_location, preferred_property_type,
        assigned_agent_id, notes, status, created_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `);
    cStmt.run('CLT-001001', 'Ahmed Hassan', '03001112233', '03001112233', 'ahmed.hassan@gmail.com',
      '35202-1234567-1', 'Lahore', 'Buyer', 15000000, 25000000, 'DHA / Bahria Town',
      'House', agentId, 'Looking for 5-7 Marla house in DHA or Bahria Town.', 'active', adminId);

    cStmt.run('CLT-002002', 'Nadia Iqbal', '03211112233', '03211112233', 'nadia.iqbal@yahoo.com',
      '42101-9876543-2', 'Karachi', 'Buyer', 18000000, 30000000, 'Clifton / Defence',
      'Apartment', agentId, 'Interested in luxury apartments, sea-facing preferred.', 'active', adminId);

    cStmt.run('CLT-003003', 'Muhammad Raza', '03451112233', '03451112233', null,
      '37405-5556667-3', 'Lahore', 'Seller', 0, 0, 'Gulberg',
      'House', agentId, 'Wants to sell his house in Gulberg, urgent sale required.', 'active', adminId);

    cStmt.run('CLT-004004', 'Sana Tariq', '03321112233', '03321112233', 'sana.tariq@hotmail.com',
      '61101-7778889-4', 'Islamabad', 'Tenant', 40000, 70000, 'F-10 / G-11',
      'Apartment', agentId, 'Looking for furnished apartment on rent, 2-3 bedrooms.', 'active', adminId);

    cStmt.run('CLT-005005', 'Bilal Chaudhry', '03131112233', '03131112233', 'bilal@business.pk',
      '35301-4445556-5', 'Lahore', 'Investor', 50000000, 100000000, 'DHA / Bahria',
      'Plot', agentId, 'Commercial investor looking for plots and commercial properties.', 'active', adminId);

    console.log('✅  Sample clients seeded.');
  }

  const leadCount = db.prepare('SELECT COUNT(*) as c FROM leads').get().c;
  if (leadCount === 0) {
    const adminUser = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
    const agentUser = db.prepare("SELECT id FROM users WHERE username = 'agent1'").get();
    const adminId  = adminUser  ? adminUser.id  : 1;
    const agentId  = agentUser  ? agentUser.id  : 3;
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    const nextWeek = new Date(); nextWeek.setDate(nextWeek.getDate() + 7);

    const lStmt = db.prepare(`
      INSERT INTO leads (lead_id, customer_name, phone, email, lead_source,
        budget, preferred_location, assigned_agent_id, next_followup_date,
        notes, status, created_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
    `);
    lStmt.run('LEAD-001001', 'Usman Malik', '03501234567', 'usman.malik@gmail.com',
      'Facebook', 12000000, 'Bahria Town Lahore', agentId,
      tomorrow.toISOString(), 'Interested in 5 Marla house, budget up to 1.2 Cr.', 'new', adminId);

    lStmt.run('LEAD-002002', 'Ayesha Nawaz', '03601234567', null,
      'OLX', 8000000, 'Gulberg Lahore', agentId,
      tomorrow.toISOString(), 'Looking for 2-bed apartment, flexible on location.', 'contacted', adminId);

    lStmt.run('LEAD-003003', 'Farhan Hussain', '03701234567', 'farhan@email.com',
      'Walk-in', 25000000, 'DHA Karachi', agentId,
      nextWeek.toISOString(), 'High budget client, wants sea-facing property.', 'interested', adminId);

    lStmt.run('LEAD-004004', 'Zainab Shah', '03801234567', null,
      'Referral', 5000000, 'Johar Town Lahore', agentId,
      nextWeek.toISOString(), 'First-time buyer, needs guidance on process.', 'follow_up', adminId);

    lStmt.run('LEAD-005005', 'Kashif Rehman', '03901234567', 'kashif@business.com',
      'Zameen.com', 45000000, 'Islamabad F-7', agentId,
      null, 'Looking for commercial property near blue area.', 'site_visit', adminId);

    console.log('✅  Sample leads seeded.');
  }

  const taskCount = db.prepare('SELECT COUNT(*) as c FROM tasks').get().c;
  if (taskCount === 0) {
    const adminUser = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
    const agentUser = db.prepare("SELECT id FROM users WHERE username = 'agent1'").get();
    const adminId  = adminUser  ? adminUser.id  : 1;
    const agentId  = agentUser  ? agentUser.id  : 3;
    const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
    const tomorrow  = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    const nextWeek  = new Date(); nextWeek.setDate(nextWeek.getDate() + 5);

    const tStmt = db.prepare(`
      INSERT INTO tasks (title, description, task_type, assigned_to, due_date, priority, status, created_by)
      VALUES (?,?,?,?,?,?,?,?)
    `);
    tStmt.run('Follow up with Ahmed Hassan', 'Call client regarding DHA house shortlist. Share 3 options via WhatsApp.',
      'follow_up', agentId, tomorrow.toISOString(), 'high', 'pending', adminId);

    tStmt.run('Site visit with Nadia Iqbal', 'Schedule and accompany client for apartment viewing in Clifton.',
      'site_visit', agentId, nextWeek.toISOString(), 'medium', 'pending', adminId);

    tStmt.run('Prepare property documents for PROP-001', 'Collect all ownership documents and NOC from DHA for listing verification.',
      'task', adminId, yesterday.toISOString(), 'urgent', 'pending', adminId);

    console.log('✅  Sample tasks seeded.');
  }

  const apptCount = db.prepare('SELECT COUNT(*) as c FROM appointments').get().c;
  if (apptCount === 0) {
    const adminUser = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
    const agentUser = db.prepare("SELECT id FROM users WHERE username = 'agent1'").get();
    const adminId  = adminUser  ? adminUser.id  : 1;
    const agentId  = agentUser  ? agentUser.id  : 3;

    const today    = new Date().toISOString().split('T')[0];
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split('T')[0];

    const aStmt = db.prepare(`
      INSERT INTO appointments (appointment_id, assigned_agent_id,
        appointment_date, appointment_time, location, notes, status, created_by)
      VALUES (?,?,?,?,?,?,?,?)
    `);
    aStmt.run('APPT-001001', agentId, today, '11:00',
      'DHA Phase 5, Lahore', 'Show PROP-001001 to potential buyer Ahmed Hassan.', 'scheduled', adminId);

    aStmt.run('APPT-002002', agentId, tomorrowStr, '14:30',
      'Clifton Block 5, Karachi', 'Property viewing for luxury apartment with Nadia Iqbal.', 'scheduled', adminId);

    console.log('✅  Sample appointments seeded.');
  }

  console.log('✅  Database ready:', DB_PATH);
}

function generateId(prefix) {
  const ts  = Date.now().toString().slice(-6);
  const rnd = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
  return `${prefix}-${ts}${rnd}`;
}

module.exports = { db, initializeDatabase, generateId };
