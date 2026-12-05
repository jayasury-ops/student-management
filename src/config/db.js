const dns = require('dns');
const mongoose = require('mongoose');

let memoryServer = null;
let connectionPromise = null;

/**
 * Connect to MongoDB using MONGODB_URI (cached across serverless invocations),
 * with automatic public DNS retry for mongodb+srv:// SRV lookups and optional
 * in-memory fallback in local development when mongodb-memory-server is installed.
 */
async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return { mode: 'mongodb', cached: true };
  }
  if (connectionPromise) {
    return connectionPromise;
  }

  const useMemory = process.env.USE_IN_MEMORY_DB === 'true';
  const allowFallback =
    !process.env.VERCEL &&
    process.env.NODE_ENV !== 'production' &&
    process.env.ALLOW_IN_MEMORY_FALLBACK === 'true';
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/student_management';

  if (useMemory) {
    return connectInMemory();
  }

  connectionPromise = (async () => {
    try {
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 10000,
      });
      console.log(`[db] Connected to MongoDB: ${sanitizeUri(uri)}`);
      return { mode: 'mongodb', uri: sanitizeUri(uri) };
    } catch (err) {
      if (uri.startsWith('mongodb+srv://') && /querySrv|ESERVFAIL|ECONNREFUSED|ENOTFOUND/i.test(err.message)) {
        try {
          console.warn(`[db] SRV DNS lookup failed (${err.message}); retrying with public DNS servers...`);
          dns.setServers(['8.8.8.8', '1.1.1.1']);
          await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
          console.log(`[db] Connected to MongoDB: ${sanitizeUri(uri)}`);
          return { mode: 'mongodb', uri: sanitizeUri(uri) };
        } catch (retryErr) {
          err = retryErr;
        }
      }

      if (!allowFallback) {
        console.error('[db] Failed to connect to MongoDB:', err.message);
        throw err;
      }
      console.warn(`[db] MongoDB unreachable (${err.message}). Starting in-memory MongoDB fallback...`);
      return connectInMemory();
    }
  })().catch((err) => {
    connectionPromise = null;
    throw err;
  });

  return connectionPromise;
}

async function connectInMemory() {
  const { MongoMemoryServer } = require('mongodb-memory-server');
  memoryServer = await MongoMemoryServer.create({
    instance: { dbName: 'student_management' },
  });
  const memUri = memoryServer.getUri();
  await mongoose.connect(memUri);
  console.log('[db] Connected to in-memory MongoDB instance');
  return { mode: 'memory', uri: memUri };
}

async function disconnectDB() {
  connectionPromise = null;
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

function sanitizeUri(uri) {
  return uri.replace(/\/\/([^:]+):([^@]+)@/, '//$1:****@');
}

module.exports = { connectDB, disconnectDB };
