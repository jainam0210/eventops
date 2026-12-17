const jwt = require('jsonwebtoken');
const { findUserById, getModelForRole } = require('../utils/userLookup');
const { getJwtSecret } = require('../utils/config');

// Organizers disabled by an admin lose access immediately, even with a previously issued token
const isDisabledAccount = (user) => user.role === 'organizer' && user.accountStatus !== 'Active';

// Verifies the Bearer JWT and attaches the matching user to req.user
const protect = async (req, res, next) => {
  let token;

  try {
    
    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith('Bearer')
    ) {
      
      
      token = req.headers.authorization.split(' ')[1];
    }

    
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized, no token provided',
      });
    }

    
    
    const decoded = jwt.verify(token, getJwtSecret());

    
    
    let user;
    if (decoded.role) {
      const Model = getModelForRole(decoded.role);
      user = await Model.findById(decoded.id).select('-password');
    }
    if (!user) {
      const result = await findUserById(decoded.id);
      user = result ? result.user : null;
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized, user not found',
      });
    }

    if (isDisabledAccount(user)) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been disabled by an admin. Please contact the administrator.',
      });
    }

    req.user = user;

    next();
  } catch (error) {
    if (error.code === 'JWT_SECRET_MISSING') {
      console.error('Protect Middleware Error: JWT_SECRET is not configured');
      return res.status(500).json({
        success: false,
        message: 'Server authentication is not configured',
      });
    }

    console.error('Protect Middleware Error:', error);

    
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Not authorized, invalid token',
      });
    }

    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Not authorized, token expired',
      });
    }

    
    res.status(401).json({
      success: false,
      message: 'Not authorized, authentication failed',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// Returns a middleware that blocks the request if the user's role is not in the allowed list
const authorize = (...roles) => {
  return (req, res, next) => {
    try {
      
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: 'Not authorized, user not authenticated',
        });
      }

      
      if (!roles.includes(req.user.role)) {
        return res.status(403).json({
          success: false,
          message: `Access denied. User role '${req.user.role}' is not authorized to access this resource. Required roles: ${roles.join(', ')}`,
        });
      }

      
      next();
    } catch (error) {
      console.error('Authorize Middleware Error:', error);

      res.status(500).json({
        success: false,
        message: 'Authorization check failed',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined,
      });
    }
  };
};

// Attaches req.user from the JWT if a valid token is present, but does not block if missing
const optionalAuth = async (req, res, next) => {
  let token;

  try {
    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith('Bearer')
    ) {
      token = req.headers.authorization.split(' ')[1];

      if (token) {
        const decoded = jwt.verify(token, getJwtSecret());
        let user;
        if (decoded.role) {
          const Model = getModelForRole(decoded.role);
          user = await Model.findById(decoded.id).select('-password');
        }
        if (!user) {
          const result = await findUserById(decoded.id);
          user = result ? result.user : null;
        }
        
        if (user && !isDisabledAccount(user)) {
          req.user = user;
        }
      }
    }

    
    next();
  } catch (error) {
    
    
    next();
  }
};

module.exports = {
  protect,
  authorize,
  optionalAuth,
};
