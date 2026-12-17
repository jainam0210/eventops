// Returns the JWT signing secret, failing loudly when it is not configured.
// There is intentionally no fallback value: a default secret would let anyone forge tokens.
const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret || !secret.trim()) {
    const error = new Error('JWT_SECRET environment variable is not configured');
    error.code = 'JWT_SECRET_MISSING';
    throw error;
  }
  return secret;
};

module.exports = { getJwtSecret };
