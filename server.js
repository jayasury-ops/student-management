require('dotenv').config();

const { connectDB } = require('./src/config/db');
const { seedDatabase } = require('./src/utils/seed');
const { createApp } = require('./src/app');

const PORT = Number(process.env.PORT || 5000);

async function start() {
  const requiredVariables = ['APP_API_KEY', 'JWT_SECRET', 'TEACHER_INVITE_CODE'];
  const missingVariables = requiredVariables.filter((name) => !process.env[name] || !process.env[name].trim());
  if (missingVariables.length) {
    throw new Error(`Missing required environment variables: ${missingVariables.join(', ')}`);
  }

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
