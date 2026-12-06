const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { db, generateId } = require('../db/database');
const { requireAuth, requireRole, requireAuthAPI } = require('../middleware/auth');

// Multer config for property images
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '..', '..', 'uploads', 'properties');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, unique + path.extname(file.originalname));
  }
});
const docStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '..', '..', 'uploads', 'documents');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, unique + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp/;
    if (allowed.test(path.extname(file.originalname).toLowerCase())) cb(null, true);
    else cb(new Error('Only image files allowed'));
  }
});

const docUpload = multer({ storage: docStorage, limits: { fileSize: 10 * 1024 * 1024 } });

// GET /properties - list
router.get('/', requireAuth, (req, res) => {
  const user = req.session.user;
  const { search, type, status, category, city, page = 1 } = req.query;
  const limit = 12;
  const offset = (parseInt(page) - 1) * limit;

  let where = '1=1';
  const params = [];

  if (user.role === 'agent') {
    where += ' AND p.assigned_agent_id = ?';
    params.push(user.id);
  }
  if (search) {
    where += ' AND (p.title LIKE ? OR p.city LIKE ? OR p.area LIKE ? OR p.property_id LIKE ?)';
    params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (type) { where += ' AND p.type = ?'; params.push(type); }
  if (status) { where += ' AND p.status = ?'; params.push(status); }
  if (category) { where += ' AND p.category = ?'; params.push(category); }
  if (city) { where += ' AND p.city LIKE ?'; params.push(`%${city}%`); }

  const totalCount = db.prepare(`SELECT COUNT(*) as count FROM properties p WHERE ${where}`).get(...params).count;
  const properties = db.prepare(`
    SELECT p.*, u.name as agent_name,
    (SELECT image_path FROM property_images WHERE property_id = p.id AND is_primary = 1 LIMIT 1) as primary_image
    FROM properties p
    LEFT JOIN users u ON p.assigned_agent_id = u.id
    WHERE ${where}
    ORDER BY p.created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset);

  const agents = db.prepare("SELECT id, name FROM users WHERE role = 'agent' AND status = 'active'").all();
  const totalPages = Math.ceil(totalCount / limit);

  res.render('properties/index', {
    title: 'Properties',
    user,
    properties,
    agents,
    totalCount,
    totalPages,
    currentPage: parseInt(page),
    filters: { search, type, status, category, city }
  });
});

// GET /properties/add
router.get('/add', requireAuth, requireRole('admin', 'manager', 'agent'), (req, res) => {
  const agents = db.prepare("SELECT id, name FROM users WHERE role = 'agent' AND status = 'active'").all();
  res.render('properties/add', {
    title: 'Add Property',
    user: req.session.user,
    agents,
    error: null
  });
});

// POST /properties/add
router.post('/add', requireAuth, requireRole('admin', 'manager', 'agent'),
  upload.array('images', 10), (req, res) => {
    try {
      const user = req.session.user;
      const propId = generateId('PROP');
      const {
        title, type, category, status, description,
        country, city, area, society, block, street_address, map_url,
        bedrooms, bathrooms, kitchen, floors, total_area, area_unit, parking_spaces,
        furnished, construction_year,
        sale_price, monthly_rent, security_deposit, maintenance_charges, negotiable,
        owner_name, owner_phone, assigned_agent_id, video_url, featured
      } = req.body;

      const result = db.prepare(`
        INSERT INTO properties (
          property_id, title, type, category, status, description,
          country, city, area, society, block, street_address, map_url,
          bedrooms, bathrooms, kitchen, floors, total_area, area_unit, parking_spaces,
          furnished, construction_year, sale_price, monthly_rent, security_deposit,
          maintenance_charges, negotiable, owner_name, owner_phone, assigned_agent_id,
          video_url, featured, created_by
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      `).run(
        propId, title, type, category, status || 'available', description,
        country || 'Pakistan', city, area, society, block, street_address, map_url,
        parseInt(bedrooms) || 0, parseInt(bathrooms) || 0, parseInt(kitchen) || 0,
        parseInt(floors) || 1, parseFloat(total_area) || 0, area_unit || 'Marla',
        parseInt(parking_spaces) || 0, furnished || 'unfurnished',
        parseInt(construction_year) || null,
        parseFloat(sale_price) || 0, parseFloat(monthly_rent) || 0,
        parseFloat(security_deposit) || 0, parseFloat(maintenance_charges) || 0,
        negotiable ? 1 : 0, owner_name, owner_phone,
        assigned_agent_id || null, video_url, featured ? 1 : 0, user.id
      );

      const propertyDbId = result.lastInsertRowid;

      // Save uploaded images
      if (req.files && req.files.length > 0) {
        req.files.forEach((file, index) => {
          db.prepare('INSERT INTO property_images (property_id, image_path, is_primary) VALUES (?,?,?)')
            .run(propertyDbId, '/uploads/properties/' + file.filename, index === 0 ? 1 : 0);
        });
      }

      db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?,?,?,?)')
        .run(user.id, 'create', 'property', `Added property: ${title}`);

      res.redirect('/properties?success=Property added successfully');
    } catch (err) {
      console.error(err);
      const agents = db.prepare("SELECT id, name FROM users WHERE role = 'agent' AND status = 'active'").all();
      res.render('properties/add', {
        title: 'Add Property',
        user: req.session.user,
        agents,
        error: 'Failed to add property: ' + err.message
      });
    }
  }
);

// GET /properties/:id - view
router.get('/:id', requireAuth, (req, res) => {
  const user = req.session.user;
  const property = db.prepare(`
    SELECT p.*, u.name as agent_name, u.phone as agent_phone
    FROM properties p
    LEFT JOIN users u ON p.assigned_agent_id = u.id
    WHERE p.id = ?
  `).get(req.params.id);

  if (!property) return res.redirect('/properties');

  const images = db.prepare('SELECT * FROM property_images WHERE property_id = ? ORDER BY is_primary DESC').all(property.id);
  const documents = db.prepare('SELECT * FROM property_documents WHERE property_id = ?').all(property.id);
  const deals = db.prepare(`
    SELECT d.*, c.full_name as buyer_name 
    FROM deals d LEFT JOIN clients c ON d.buyer_id = c.id 
    WHERE d.property_id = ? ORDER BY d.created_at DESC
  `).all(property.id);
  const rentals = db.prepare(`
    SELECT r.*, c1.full_name as tenant_name, c2.full_name as landlord_name
    FROM rentals r 
    LEFT JOIN clients c1 ON r.tenant_id = c1.id 
    LEFT JOIN clients c2 ON r.landlord_id = c2.id
    WHERE r.property_id = ?
  `).all(property.id);
  const appointments = db.prepare(`
    SELECT a.*, c.full_name as client_name 
    FROM appointments a LEFT JOIN clients c ON a.client_id = c.id
    WHERE a.property_id = ? ORDER BY a.appointment_date DESC LIMIT 5
  `).all(property.id);

  res.render('properties/view', {
    title: property.title,
    user,
    property,
    images,
    documents,
    deals,
    rentals,
    appointments
  });
});

// GET /properties/:id/edit
router.get('/:id/edit', requireAuth, requireRole('admin', 'manager', 'agent'), (req, res) => {
  const property = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id);
  if (!property) return res.redirect('/properties');
  const agents = db.prepare("SELECT id, name FROM users WHERE role = 'agent' AND status = 'active'").all();
  const images = db.prepare('SELECT * FROM property_images WHERE property_id = ?').all(property.id);
  res.render('properties/edit', {
    title: 'Edit Property',
    user: req.session.user,
    property,
    agents,
    images,
    error: null
  });
});

// POST /properties/:id/edit
router.post('/:id/edit', requireAuth, requireRole('admin', 'manager', 'agent'),
  upload.array('images', 10), (req, res) => {
    try {
      const user = req.session.user;
      const { id } = req.params;
      const {
        title, type, category, status, description,
        country, city, area, society, block, street_address, map_url,
        bedrooms, bathrooms, kitchen, floors, total_area, area_unit, parking_spaces,
        furnished, construction_year,
        sale_price, monthly_rent, security_deposit, maintenance_charges, negotiable,
        owner_name, owner_phone, assigned_agent_id, video_url, featured
      } = req.body;

      db.prepare(`
        UPDATE properties SET
          title=?, type=?, category=?, status=?, description=?,
          country=?, city=?, area=?, society=?, block=?, street_address=?, map_url=?,
          bedrooms=?, bathrooms=?, kitchen=?, floors=?, total_area=?, area_unit=?,
          parking_spaces=?, furnished=?, construction_year=?,
          sale_price=?, monthly_rent=?, security_deposit=?, maintenance_charges=?,
          negotiable=?, owner_name=?, owner_phone=?, assigned_agent_id=?,
          video_url=?, featured=?, updated_at=CURRENT_TIMESTAMP
        WHERE id=?
      `).run(
        title, type, category, status, description,
        country || 'Pakistan', city, area, society, block, street_address, map_url,
        parseInt(bedrooms) || 0, parseInt(bathrooms) || 0, parseInt(kitchen) || 0,
        parseInt(floors) || 1, parseFloat(total_area) || 0, area_unit || 'Marla',
        parseInt(parking_spaces) || 0, furnished || 'unfurnished',
        parseInt(construction_year) || null,
        parseFloat(sale_price) || 0, parseFloat(monthly_rent) || 0,
        parseFloat(security_deposit) || 0, parseFloat(maintenance_charges) || 0,
        negotiable ? 1 : 0, owner_name, owner_phone,
        assigned_agent_id || null, video_url, featured ? 1 : 0, id
      );

      if (req.files && req.files.length > 0) {
        req.files.forEach((file, index) => {
          db.prepare('INSERT INTO property_images (property_id, image_path, is_primary) VALUES (?,?,?)')
            .run(id, '/uploads/properties/' + file.filename, 0);
        });
      }

      db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?,?,?,?)')
        .run(user.id, 'update', 'property', `Updated property: ${title}`);

      res.redirect(`/properties/${id}?success=Property updated successfully`);
    } catch (err) {
      console.error(err);
      res.redirect(`/properties/${req.params.id}/edit?error=Update failed`);
    }
  }
);

// POST /properties/:id/delete
router.post('/:id/delete', requireAuth, requireRole('admin', 'manager'), (req, res) => {
  const user = req.session.user;
  const property = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id);
  if (property) {
    // Delete associated images from disk
    const images = db.prepare('SELECT * FROM property_images WHERE property_id = ?').all(property.id);
    images.forEach(img => {
      const filePath = path.join(__dirname, '..', '..', img.image_path.replace(/^\//, ''));
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    });
    db.prepare('DELETE FROM properties WHERE id = ?').run(req.params.id);
    db.prepare('INSERT INTO activity_log (user_id, action, module, description) VALUES (?,?,?,?)')
      .run(user.id, 'delete', 'property', `Deleted property: ${property.title}`);
  }
  res.redirect('/properties?success=Property deleted');
});

// POST /properties/images/:imgId/delete
router.post('/images/:imgId/delete', requireAuth, requireRole('admin', 'manager', 'agent'), (req, res) => {
  const img = db.prepare('SELECT * FROM property_images WHERE id = ?').get(req.params.imgId);
  if (img) {
    const filePath = path.join(__dirname, '..', '..', img.image_path.replace(/^\//, ''));
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    db.prepare('DELETE FROM property_images WHERE id = ?').run(img.id);
  }
  res.json({ success: true });
});

module.exports = router;
