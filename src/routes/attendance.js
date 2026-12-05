const express = require('express');
const Attendance = require('../models/Attendance');
const Student = require('../models/Student');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

/**
 * GET /api/attendance
 * Teachers: get attendance sheet for ?date=YYYY-MM-DD across active students.
 * Students: get their own attendance history.
 */
router.get('/', async (req, res, next) => {
  try {
    if (req.user.role === 'student') {
      if (!req.user.studentId) return res.json({ records: [] });
      const history = await Attendance.find({ studentId: req.user.studentId }).sort({ date: -1 });
      return res.json({
        records: history.map((h) => ({
          id: h._id.toString(),
          date: h.date,
          status: h.status,
        })),
      });
    }

    const d = (req.query.date || new Date().toISOString().slice(0, 10)).trim();
    const [students, records] = await Promise.all([
      Student.find({ status: 'active' }).sort({ name: 1 }),
      Attendance.find({ date: d }),
    ]);

    const statusByStudent = new Map(records.map((r) => [r.studentId.toString(), r.status]));
    const sheet = students.map((s) => ({
      studentId: s._id.toString(),
      name: s.name,
      rollNo: s.rollNo,
      gradeLevel: s.gradeLevel,
      status: statusByStudent.get(s._id.toString()) || 'unmarked',
    }));

    return res.json({ date: d, records: sheet });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/attendance
 * Teacher only: bulk upsert attendance entries for a given date.
 */
router.post('/', requireRole('teacher'), async (req, res, next) => {
  try {
    const d = (req.body.date || new Date().toISOString().slice(0, 10)).trim();
    const entries = Array.isArray(req.body.entries) ? req.body.entries : [];
    const validEntries = entries.filter((e) =>
      e.studentId && ['present', 'absent', 'late'].includes(e.status)
    );

    if (validEntries.length === 0) {
      return res.status(400).json({ error: 'Provide at least one valid attendance entry.' });
    }

    const ops = validEntries.map((entry) => ({
      updateOne: {
        filter: { studentId: entry.studentId, date: d },
        update: {
          $set: {
            status: entry.status,
            markedBy: req.user._id,
          },
        },
        upsert: true,
      },
    }));

    await Attendance.bulkWrite(ops);
    return res.json({ ok: true, updated: validEntries.length, date: d });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
