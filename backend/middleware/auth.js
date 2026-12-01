const jwt = require('jsonwebtoken');

/**
 * Strict JWT verification for protected routes
 */
function verifyToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access denied. Please log in first.' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret');
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(403).json({ error: 'Invalid or expired session. Please log in again.' });
  }
}

/**
 * Optional JWT verification (used by the Public + Authenticated AI Chatbot so anyone can chat!)
 */
function optionalToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    req.user = null;
    return next();
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret');
  } catch (err) {
    req.user = null;
  }
  next();
}

/**
 * Role-Based Access Control (RBAC)
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Forbidden: This action requires role [${allowedRoles.join(' or ')}].`
      });
    }
    next();
  };
}

module.exports = { verifyToken, optionalToken, requireRole };
