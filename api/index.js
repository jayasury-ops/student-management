require('dotenv').config();

const { connectDB } = require('../src/config/db');
const { seedDatabase } = require('../src/utils/seed');
const { createApp } = require('../src/app');
const { assertRequiredEnvVars } = require('../src/utils/env');

const app = createApp();
let initPromise = null;

async function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      assertRequiredEnvVars();
      await connectDB();
      await seedDatabase();
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

module.exports = async (req, res) => {
  try {
    await ensureInitialized();
    return app(req, res);
  } catch (err) {
    console.error('[vercel] Function invocation error:', err);
    return res.status(500).json({
      error: err.message || 'Server initialization failed.',
    });
  }
};
