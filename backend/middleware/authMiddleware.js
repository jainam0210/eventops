const jwt = require('jsonwebtoken');
const { findUserById, getModelForRole } = require('../utils/userLookup');

/**
 * Protect Middleware
 * Verifies JWT token and attaches user to request object
 * 
 * @desc    Authenticates user via JWT token in Authorization header
 * @access  Use this middleware on protected routes
 * @header  Authorization: Bearer <token>
 */
const protect = async (req, res, next) => {
  let token;

  try {
    // Check if Authorization header exists and starts with 'Bearer'
    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith('Bearer')
    ) {
      // Extract token from "Bearer <token>" format
      // Split by space and take the second element (the token)
      token = req.headers.authorization.split(' ')[1];
    }

    // If no token found, deny access
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized, no token provided',
      });
    }

    // Verify token
    // jwt.verify throws an error if token is invalid or expired
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || 'your-secret-key-here'
    );

    // decoded contains the payload we encoded (user id + role)
    // If JWT contains a role hint, do a targeted lookup; otherwise search all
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

    // Attach user object to request for use in subsequent middleware/routes
    req.user = user;

    // Call next middleware/route handler
    next();
  } catch (error) {
    console.error('Protect Middleware Error:', error);

    // Handle specific JWT errors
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

    // Generic error response
    res.status(401).json({
      success: false,
      message: 'Not authorized, authentication failed',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

/**
 * Authorize Middleware Factory
 * Creates a middleware that checks if user has required role(s)
 * 
 * @param {...string} roles - Allowed roles (e.g., 'admin', 'organizer')
 * @returns {Function} - Express middleware function
 * 
 * @example
 * router.delete('/event/:id', protect, authorize('admin', 'organizer'), deleteEvent);
 * 
 * @desc    This middleware must be used AFTER the protect middleware
 *          as it requires req.user to be set
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    try {
      // Check if user exists on request object (set by protect middleware)
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: 'Not authorized, user not authenticated',
        });
      }

      // Check if user's role is included in allowed roles
      if (!roles.includes(req.user.role)) {
        return res.status(403).json({
          success: false,
          message: `Access denied. User role '${req.user.role}' is not authorized to access this resource. Required roles: ${roles.join(', ')}`,
        });
      }

      // User has required role, proceed to next middleware/route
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

/**
 * Optional Auth Middleware
 * Similar to protect but doesn't fail if no token is provided
 * Useful for routes that work differently for authenticated vs non-authenticated users
 * 
 * @desc    Attaches user to req.user if valid token exists, otherwise continues
 */
const optionalAuth = async (req, res, next) => {
  let token;

  try {
    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith('Bearer')
    ) {
      token = req.headers.authorization.split(' ')[1];

      if (token) {
        const decoded = jwt.verify(
          token,
          process.env.JWT_SECRET || 'your-secret-key-here'
        );
        let user;
        if (decoded.role) {
          const Model = getModelForRole(decoded.role);
          user = await Model.findById(decoded.id).select('-password');
        }
        if (!user) {
          const result = await findUserById(decoded.id);
          user = result ? result.user : null;
        }
        
        if (user) {
          req.user = user;
        }
      }
    }

    // Continue regardless of whether user was found
    next();
  } catch (error) {
    // If token verification fails, just continue without user
    // This allows the route to handle unauthenticated requests
    next();
  }
};

module.exports = {
  protect,
  authorize,
  optionalAuth,
};
