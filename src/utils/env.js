const REQUIRED_ENV_VARS = ['APP_API_KEY', 'JWT_SECRET', 'TEACHER_INVITE_CODE'];

/**
 * Validate required runtime environment variables and return any missing names.
 */
function getMissingEnvVars() {
  const required = [...REQUIRED_ENV_VARS];
  if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
    required.push('MONGODB_URI');
  }
  return required.filter((name) => !process.env[name] || !process.env[name].trim());
}

function assertRequiredEnvVars() {
  const missing = getMissingEnvVars();
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
}

module.exports = { getMissingEnvVars, assertRequiredEnvVars };
