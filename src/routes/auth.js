const express = require('express');
const User = require('../models/User');
const Student = require('../models/Student');
const { requireAuth, signToken } = require('../middleware/auth');

const router = express.Router();

/**
 * POST /api/auth/login
 * Authenticate a student or teacher with email, password, and optional expected role.
 */
router.post('/login', async (req, res, next) => {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    const password = req.body.password || '';
    const expectedRole = req.body.role; // optional: 'student' | 'teacher'

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || !user.active) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const valid = await user.verifyPassword(password);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (expectedRole && user.role !== expectedRole) {
      return res.status(403).json({
        error: `This account is registered as a ${user.role}. Please switch to the ${user.role === 'teacher' ? 'Teacher' : 'Student'} login tab.`,
      });
    }

    let studentProfile = null;
    if (user.role === 'student' && user.studentId) {
      studentProfile = await Student.findById(user.studentId);
    }

    const token = signToken(user);
    return res.json({
      token,
      user: user.toJSON(),
      student: studentProfile ? studentProfile.toJSON() : null,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/auth/register
 * Register a Student (links to existing Student by rollNo or creates one)
 * or a Teacher (requires TEACHER_INVITE_CODE).
 */
router.post('/register', async (req, res, next) => {
  try {
    const name = (req.body.name || '').trim();
    const email = (req.body.email || '').trim().toLowerCase();
    const password = req.body.password || '';
    const role = req.body.role === 'teacher' ? 'teacher' : 'student';

    if (!name || !email || password.length < 6) {
      return res.status(400).json({
        error: 'Name, valid email, and password (at least 6 characters) are required.',
      });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await User.hashPassword(password);

    if (role === 'teacher') {
      const inviteCode = (req.body.inviteCode || '').trim();
      const expectedCode = (process.env.TEACHER_INVITE_CODE || '').trim();
      if (!expectedCode || inviteCode !== expectedCode) {
        return res.status(403).json({ error: 'Invalid teacher invite code.' });
      }

      const teacher = await User.create({
        name,
        email,
        passwordHash,
        role: 'teacher',
        department: (req.body.department || '').trim(),
      });

      return res.status(201).json({
        token: signToken(teacher),
        user: teacher.toJSON(),
        student: null,
      });
    }

    // Student registration
    const rollNo = (req.body.rollNo || '').trim().toUpperCase();
    if (!rollNo) {
      return res.status(400).json({ error: 'Roll number is required for student registration.' });
    }

    let student = await Student.findOne({ rollNo });
    if (student) {
      const linkedUser = await User.findOne({ studentId: student._id });
      if (linkedUser) {
        return res.status(409).json({ error: 'This roll number already has a registered student login.' });
      }
      if (!student.email) {
        student.email = email;
        await student.save();
      }
    } else {
      student = await Student.create({
        name,
        rollNo,
        gradeLevel: (req.body.gradeLevel || 'Grade 10').trim(),
        section: (req.body.section || 'A').trim(),
        email,
        status: 'active',
      });
    }

    const user = await User.create({
      name: student.name,
      email,
      passwordHash,
      role: 'student',
      studentId: student._id,
    });

    return res.status(201).json({
      token: signToken(user),
      user: user.toJSON(),
      student: student.toJSON(),
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Duplicate email or roll number.' });
    }
    return next(err);
  }
});

/**
 * GET /api/auth/me
 * Return the authenticated user's profile (and linked student record if student).
 */
router.get('/me', requireAuth, async (req, res, next) => {
  try {
    let studentProfile = null;
    if (req.user.role === 'student' && req.user.studentId) {
      studentProfile = await Student.findById(req.user.studentId);
    }
    return res.json({
      user: req.user.toJSON(),
      student: studentProfile ? studentProfile.toJSON() : null,
      apiKey: req.apiKey,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
