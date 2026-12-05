const express = require('express');
const Student = require('../models/Student');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Mark = require('../models/Mark');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

/**
 * GET /api/students
 * Teachers: list all students (optional ?status=active|previous&q=search)
 * Students: returns only their own student record
 */
router.get('/', async (req, res, next) => {
  try {
    if (req.user.role === 'student') {
      if (!req.user.studentId) return res.json([]);
      const own = await Student.findById(req.user.studentId);
      return res.json(own ? [own.toJSON()] : []);
    }

    const filter = {};
    const { status, q } = req.query;
    if (status === 'active' || status === 'previous') {
      filter.status = status;
    }
    if (q && q.trim()) {
      const regex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: regex }, { rollNo: regex }, { email: regex }, { gradeLevel: regex }];
    }

    const students = await Student.find(filter).sort({ name: 1 });
    return res.json(students.map((s) => s.toJSON()));
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/students
 * Teacher only: create a student (and optionally create a student login account).
 */
router.post('/', requireRole('teacher'), async (req, res, next) => {
  try {
    const name = (req.body.name || '').trim();
    const rollNo = (req.body.rollNo || '').trim().toUpperCase();
    const gradeLevel = (req.body.gradeLevel || '').trim();
    const section = (req.body.section || 'A').trim();
    const email = (req.body.email || '').trim().toLowerCase();
    const phone = (req.body.phone || '').trim();
    const loginPassword = (req.body.loginPassword || '').trim();

    if (!name || !rollNo) {
      return res.status(400).json({ error: 'Student name and roll number are required.' });
    }

    const student = await Student.create({
      name,
      rollNo,
      gradeLevel,
      section,
      email,
      phone,
      status: 'active',
    });

    let createdLogin = false;
    if (email && loginPassword) {
      const existingUser = await User.findOne({ email });
      if (!existingUser) {
        const passwordHash = await User.hashPassword(loginPassword);
        await User.create({
          name,
          email,
          passwordHash,
          role: 'student',
          studentId: student._id,
        });
        createdLogin = true;
      }
    }

    return res.status(201).json({ ...student.toJSON(), createdLogin });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'A student with that roll number already exists.' });
    }
    return next(err);
  }
});

/**
 * PUT /api/students/:id
 * Teacher only: update student fields or archive/restore status.
 */
router.put('/:id', requireRole('teacher'), async (req, res, next) => {
  try {
    const allowed = ['name', 'rollNo', 'gradeLevel', 'section', 'email', 'phone', 'status'];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        updates[key] = key === 'rollNo' ? String(req.body[key]).trim().toUpperCase() : req.body[key];
      }
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid update fields provided.' });
    }

    const updated = await Student.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!updated) {
      return res.status(404).json({ error: 'Student not found.' });
    }
    return res.json(updated.toJSON());
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Roll number already in use.' });
    }
    return next(err);
  }
});

/**
 * DELETE /api/students/:id
 * Teacher only: delete student and cascade attendance, marks, and linked student user login.
 */
router.delete('/:id', requireRole('teacher'), async (req, res, next) => {
  try {
    const student = await Student.findByIdAndDelete(req.params.id);
    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    await Promise.all([
      Attendance.deleteMany({ studentId: student._id }),
      Mark.deleteMany({ studentId: student._id }),
      User.deleteMany({ studentId: student._id, role: 'student' }),
    ]);

    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
