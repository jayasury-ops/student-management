const express = require('express');
const Mark = require('../models/Mark');
const Student = require('../models/Student');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

/**
 * GET /api/marks
 * Teachers: list all marks (optional ?studentId=...&term=...).
 * Students: list only their own marks.
 */
router.get('/', async (req, res, next) => {
  try {
    const filter = {};
    if (req.user.role === 'student') {
      if (!req.user.studentId) return res.json([]);
      filter.studentId = req.user.studentId;
    } else if (req.query.studentId) {
      filter.studentId = req.query.studentId;
    }

    if (req.query.term && req.query.term.trim()) {
      filter.term = req.query.term.trim();
    }

    const marks = await Mark.find(filter)
      .populate('studentId', 'name rollNo gradeLevel')
      .sort({ term: 1, subject: 1 });

    const out = marks.map((m) => {
      const student = m.studentId && typeof m.studentId === 'object' ? m.studentId : null;
      return {
        id: m._id.toString(),
        studentId: student ? student._id.toString() : String(m.studentId),
        studentName: student ? student.name : 'Unknown',
        rollNo: student ? student.rollNo : '',
        subject: m.subject,
        term: m.term,
        score: m.score,
        maxScore: m.maxScore,
        percentage: Math.round((m.score / m.maxScore) * 1000) / 10,
        remarks: m.remarks,
        createdAt: m.createdAt,
      };
    });

    return res.json(out);
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/marks
 * Teacher only: record a mark for a student.
 */
router.post('/', requireRole('teacher'), async (req, res, next) => {
  try {
    const { studentId, subject, term, score, maxScore, remarks } = req.body;
    const numericScore = Number(score);
    const numericMax = Number(maxScore || 100);

    if (!studentId || !subject || Number.isNaN(numericScore) || numericMax <= 0 || numericScore < 0 || numericScore > numericMax) {
      return res.status(400).json({
        error: 'Valid studentId, subject, score (>= 0 and <= maxScore), and maxScore (> 0) are required.',
      });
    }

    const student = await Student.findById(studentId);
    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const mark = await Mark.create({
      studentId,
      subject: String(subject).trim(),
      term: String(term || 'Term 1').trim(),
      score: numericScore,
      maxScore: numericMax,
      remarks: String(remarks || '').trim(),
      recordedBy: req.user._id,
    });

    return res.status(201).json(mark.toJSON());
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /api/marks/:id
 * Teacher only: remove a mark entry.
 */
router.delete('/:id', requireRole('teacher'), async (req, res, next) => {
  try {
    const deleted = await Mark.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Mark record not found.' });
    }
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
