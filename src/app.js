const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const mongoose = require('mongoose');

const { requireApiKey } = require('./middleware/apiKey');
const authRoutes = require('./routes/auth');
const studentRoutes = require('./routes/students');
const attendanceRoutes = require('./routes/attendance');
const markRoutes = require('./routes/marks');
const gradeRoutes = require('./routes/grades');
const apiKeyRoutes = require('./routes/apiKeys');

function createApp() {
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: false,
    })
  );
  app.use(cors());
  app.use(express.json());
  if (process.env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  // Public health check
  app.get('/api/health', (_req, res) => {
    const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
    return res.json({
      ok: true,
      database: states[mongoose.connection.readyState] || 'unknown',
      timestamp: new Date().toISOString(),
    });
  });

  // Public client bootstrap for browser demo convenience when explicitly enabled
  app.get('/api/bootstrap', (_req, res) => {
    const allowBootstrap = process.env.ENABLE_CLIENT_KEY_BOOTSTRAP === 'true';
    const configuredApiKey = (process.env.APP_API_KEY || '').trim();
    return res.json({
      apiKeyRequired: true,
      clientApiKey: allowBootstrap && configuredApiKey ? configuredApiKey : null,
    });
  });

  // All business & auth API endpoints require a valid x-api-key header
  app.use('/api', requireApiKey);
  app.use('/api/auth', authRoutes);
  app.use('/api/students', studentRoutes);
  app.use('/api/attendance', attendanceRoutes);
  app.use('/api/marks', markRoutes);
  app.use('/api/grades', gradeRoutes);
  app.use('/api/keys', apiKeyRoutes);

  // Serve frontend static assets
  const publicDir = path.join(__dirname, '..', 'public');
  app.use(express.static(publicDir));

  app.get('/login', (_req, res) => {
    return res.sendFile(path.join(publicDir, 'login.html'));
  });

  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'API endpoint not found.' });
    }
    return res.sendFile(path.join(publicDir, 'index.html'));
  });

  // Global error handler
  app.use((err, _req, res, _next) => {
    if (err.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid record identifier.' });
    }
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: err.message });
    }
    console.error('[server] Unhandled error:', err);
    return res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}

module.exports = { createApp };
