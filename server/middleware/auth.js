// Authentication middleware
function requireAuth(req, res, next) {
  if (req.session && req.session.user) {
    return next();
  }
  req.session.returnTo = req.originalUrl;
  res.redirect('/login');
}

// Role-based authorization middleware
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session || !req.session.user) {
      return res.redirect('/login');
    }
    if (roles.includes(req.session.user.role)) {
      return next();
    }
    return res.status(403).render('error', {
      user: req.session.user,
      title: 'Access Denied',
      message: 'You do not have permission to access this page.',
      code: 403
    });
  };
}

// API authentication middleware
function requireAuthAPI(req, res, next) {
  if (req.session && req.session.user) {
    return next();
  }
  res.status(401).json({ success: false, message: 'Authentication required' });
}

// API role middleware
function requireRoleAPI(...roles) {
  return (req, res, next) => {
    if (!req.session || !req.session.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    if (roles.includes(req.session.user.role)) {
      return next();
    }
    res.status(403).json({ success: false, message: 'Insufficient permissions' });
  };
}

module.exports = { requireAuth, requireRole, requireAuthAPI, requireRoleAPI };
