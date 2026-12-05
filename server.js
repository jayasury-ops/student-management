require('dotenv').config();

const { connectDB } = require('./src/config/db');
const { seedDatabase } = require('./src/utils/seed');
const { createApp } = require('./src/app');
const { assertRequiredEnvVars } = require('./src/utils/env');

const PORT = Number(process.env.PORT || 5000);

async function start() {
  assertRequiredEnvVars();

  await connectDB();
  await seedDatabase();

  const app = createApp();
  app.listen(PORT, () => {
    console.log(`[server] Student Management System running at http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('[fatal] Failed to start server:', err);
  process.exit(1);
});
