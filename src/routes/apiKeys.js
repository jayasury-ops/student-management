const express = require('express');
const ApiKey = require('../models/ApiKey');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth, requireRole('teacher'));

/**
 * GET /api/keys
 * List all API keys (without exposing raw secret hashes).
 */
router.get('/', async (_req, res, next) => {
  try {
    const keys = await ApiKey.find()
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 });
    return res.json(keys.map((k) => k.toJSON()));
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/keys
 * Generate a new API key and return the plaintext key once.
 */
router.post('/', async (req, res, next) => {
  try {
    const name = (req.body.name || '').trim();
    const scope = req.body.scope === 'read' ? 'read' : 'full';
    if (!name) {
      return res.status(400).json({ error: 'API key name is required.' });
    }

    const rawKey = ApiKey.generateRawKey();
    const keyHash = ApiKey.hashKey(rawKey);
    const prefix = `${rawKey.slice(0, 14)}...`;

    const created = await ApiKey.create({
      name,
      keyHash,
      prefix,
      scope,
      active: true,
      createdBy: req.user._id,
    });

    return res.status(201).json({
      ...created.toJSON(),
      rawKey,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * PATCH /api/keys/:id
 * Activate or revoke an API key.
 */
router.patch('/:id', async (req, res, next) => {
  try {
    const active = Boolean(req.body.active);
    const updated = await ApiKey.findByIdAndUpdate(
      req.params.id,
      { active },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ error: 'API key not found.' });
    }
    return res.json(updated.toJSON());
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /api/keys/:id
 * Delete an API key permanently.
 */
router.delete('/:id', async (req, res, next) => {
  try {
    if (req.apiKey && req.apiKey.id === req.params.id) {
      return res.status(400).json({ error: 'You cannot delete the API key currently authenticating this request.' });
    }
    const deleted = await ApiKey.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'API key not found.' });
    }
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
