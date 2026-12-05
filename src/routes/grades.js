const express = require('express');
const Student = require('../models/Student');
const Mark = require('../models/Mark');
const Attendance = require('../models/Attendance');
const { requireAuth } = require('../middleware/auth');
const { computeStudentReport } = require('../utils/grades');

const router = express.Router();

router.use(requireAuth);

/**
 * GET /api/grades
 * Teachers: cumulative grade & attendance report for all students.
 * Students: cumulative report for themselves only.
 */
router.get('/', async (req, res, next) => {
  try {
    const studentQuery =
      req.user.role === 'student'
        ? { _id: req.user.studentId }
        : {};

    if (req.user.role === 'student' && !req.user.studentId) {
      return res.json([]);
    }

    const students = await Student.find(studentQuery).sort({ name: 1 });
    const studentIds = students.map((s) => s._id);

    const [marks, attendance] = await Promise.all([
      Mark.find({ studentId: { $in: studentIds } }),
      Attendance.find({ studentId: { $in: studentIds } }),
    ]);

    const marksByStudent = new Map();
    for (const m of marks) {
      const key = m.studentId.toString();
      if (!marksByStudent.has(key)) marksByStudent.set(key, []);
      marksByStudent.get(key).push(m);
    }

    const attByStudent = new Map();
    for (const a of attendance) {
      const key = a.studentId.toString();
      if (!attByStudent.has(key)) attByStudent.set(key, []);
      attByStudent.get(key).push(a);
    }

    const reports = students.map((s) =>
      computeStudentReport(
        s,
        marksByStudent.get(s._id.toString()) || [],
        attByStudent.get(s._id.toString()) || []
      )
    );

    return res.json(reports);
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/grades/summary
 * Teachers: global school metrics (active, previous, overall attendance, average GPA).
 * Students: personal academic KPIs.
 */
router.get('/summary', async (req, res, next) => {
  try {
    if (req.user.role === 'student') {
      if (!req.user.studentId) {
        return res.json({
          role: 'student',
          averagePct: null,
          letterGrade: 'N/A',
          gpa: 0,
          attendanceRate: null,
          subjectsCount: 0,
        });
      }
      const [student, marks, attendance] = await Promise.all([
        Student.findById(req.user.studentId),
        Mark.find({ studentId: req.user.studentId }),
        Attendance.find({ studentId: req.user.studentId }),
      ]);
      if (!student) {
        return res.status(404).json({ error: 'Student profile not found.' });
      }
      const report = computeStudentReport(student, marks, attendance);
      return res.json({ role: 'student', ...report });
    }

    const [activeStudents, previousStudents, allAttendance, allStudents, allMarks] = await Promise.all([
      Student.countDocuments({ status: 'active' }),
      Student.countDocuments({ status: 'previous' }),
      Attendance.find(),
      Student.find({ status: 'active' }),
      Mark.find(),
    ]);

    const presentOrLate = allAttendance.reduce((acc, a) => {
      if (a.status === 'present') return acc + 1;
      if (a.status === 'late') return acc + 0.5;
      return acc;
    }, 0);
    const attendanceRate =
      allAttendance.length > 0
        ? Math.round(((presentOrLate / allAttendance.length) * 100) * 100) / 100
        : 0;

    // Average GPA across active students who have marks
    const marksByStudent = new Map();
    for (const m of allMarks) {
      const k = m.studentId.toString();
      if (!marksByStudent.has(k)) marksByStudent.set(k, []);
      marksByStudent.get(k).push(m);
    }

    const gpas = allStudents
      .map((s) => computeStudentReport(s, marksByStudent.get(s._id.toString()) || [], []))
      .filter((r) => r.subjectsCount > 0)
      .map((r) => r.gpa);

    const averageGpa =
      gpas.length > 0
        ? Math.round((gpas.reduce((a, b) => a + b, 0) / gpas.length) * 100) / 100
        : 0;

    return res.json({
      role: 'teacher',
      activeStudents,
      previousStudents,
      attendanceRate,
      averageGpa,
      totalMarks: allMarks.length,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
