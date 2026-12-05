const ApiKey = require('../models/ApiKey');

/**
 * Middleware requiring a valid, active API key in the `x-api-key` header.
 * Tracks usage count and lastUsedAt in MongoDB.
 */
async function requireApiKey(req, res, next) {
  try {
    const rawKey = (req.get('x-api-key') || '').trim();
    if (!rawKey) {
      return res.status(401).json({
        error: 'API key required. Provide a valid key in the x-api-key header.',
      });
    }

    const keyHash = ApiKey.hashKey(rawKey);
    const keyDoc = await ApiKey.findOne({ keyHash });

    if (!keyDoc || !keyDoc.active) {
      return res.status(401).json({
        error: 'Invalid or revoked API key.',
      });
    }

    if (keyDoc.scope === 'read' && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      return res.status(403).json({
        error: 'This API key has read-only scope and cannot perform write operations.',
      });
    }

    req.apiKey = {
      id: keyDoc._id.toString(),
      name: keyDoc.name,
      prefix: keyDoc.prefix,
      scope: keyDoc.scope,
    };

    // Update usage metrics without blocking the request
    ApiKey.updateOne(
      { _id: keyDoc._id },
      { $inc: { usageCount: 1 }, $set: { lastUsedAt: new Date() } }
    ).catch((err) => console.error('[apiKey] failed to update usage:', err.message));

    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = { requireApiKey };
