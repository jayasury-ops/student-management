const ApiKey = require('../models/ApiKey');
const Student = require('../models/Student');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Mark = require('../models/Mark');

/**
 * Register the configured APP_API_KEY and optionally seed demo data in an empty database.
 */
async function seedDatabase() {
  const defaultKey = (process.env.APP_API_KEY || '').trim();
  if (!defaultKey) {
    throw new Error('APP_API_KEY must be configured.');
  }
  const defaultKeyHash = ApiKey.hashKey(defaultKey);

  const existingDefaultKey = await ApiKey.findOne({ keyHash: defaultKeyHash });
  if (!existingDefaultKey) {
    await ApiKey.create({
      name: 'Default Web App Key',
      keyHash: defaultKeyHash,
      prefix: `${defaultKey.slice(0, 14)}...`,
      scope: 'full',
      active: true,
    });
    console.log('[seed] Registered configured APP_API_KEY in MongoDB');
  }

  if (process.env.SEED_DEMO_DATA !== 'true') {
    return;
  }

  const [studentCount, userCount] = await Promise.all([
    Student.countDocuments(),
    User.countDocuments(),
  ]);

  if (studentCount > 0 || userCount > 0) {
    return;
  }

  const teacherPassword = process.env.DEMO_TEACHER_PASSWORD;
  const studentPassword = process.env.DEMO_STUDENT_PASSWORD;
  if (!teacherPassword || !studentPassword) {
    throw new Error('DEMO_TEACHER_PASSWORD and DEMO_STUDENT_PASSWORD are required when SEED_DEMO_DATA=true.');
  }

  const teacherPasswordHash = await User.hashPassword(teacherPassword);
  const studentPasswordHash = await User.hashPassword(studentPassword);

  const teacher = await User.create({
    name: 'Prof. Priya Sharma',
    email: 'teacher@school.edu',
    passwordHash: teacherPasswordHash,
    role: 'teacher',
    department: 'Computer Science & Academics',
  });

  // Link the default API key to the seeded teacher
  await ApiKey.updateOne({ keyHash: defaultKeyHash }, { $set: { createdBy: teacher._id } });

  const students = await Student.insertMany([
    {
      name: 'Alice Johnson',
      rollNo: 'R001',
      gradeLevel: 'Grade 10',
      section: 'A',
      email: 'alice@school.edu',
      phone: '+1-555-0101',
      status: 'active',
    },
    {
      name: 'Bob Smith',
      rollNo: 'R002',
      gradeLevel: 'Grade 10',
      section: 'A',
      email: 'bob@school.edu',
      phone: '+1-555-0102',
      status: 'active',
    },
    {
      name: 'Carla Diaz',
      rollNo: 'R003',
      gradeLevel: 'Grade 9',
      section: 'B',
      email: 'carla@school.edu',
      phone: '+1-555-0103',
      status: 'active',
    },
    {
      name: 'David Lee',
      rollNo: 'R004',
      gradeLevel: 'Grade 11',
      section: 'A',
      email: 'david@school.edu',
      phone: '+1-555-0104',
      status: 'previous',
    },
  ]);

  const [alice, bob, carla] = students;

  await User.insertMany([
    {
      name: alice.name,
      email: alice.email,
      passwordHash: studentPasswordHash,
      role: 'student',
      studentId: alice._id,
    },
    {
      name: bob.name,
      email: bob.email,
      passwordHash: studentPasswordHash,
      role: 'student',
      studentId: bob._id,
    },
    {
      name: carla.name,
      email: carla.email,
      passwordHash: studentPasswordHash,
      role: 'student',
      studentId: carla._id,
    },
  ]);

  await Mark.insertMany([
    { studentId: alice._id, subject: 'Mathematics', term: 'Term 1', score: 94, maxScore: 100, remarks: 'Outstanding problem solving', recordedBy: teacher._id },
    { studentId: alice._id, subject: 'Science', term: 'Term 1', score: 89, maxScore: 100, remarks: 'Strong lab analysis', recordedBy: teacher._id },
    { studentId: alice._id, subject: 'English', term: 'Term 1', score: 86, maxScore: 100, remarks: 'Well-structured essays', recordedBy: teacher._id },
    { studentId: bob._id, subject: 'Mathematics', term: 'Term 1', score: 76, maxScore: 100, remarks: 'Steady progress', recordedBy: teacher._id },
    { studentId: bob._id, subject: 'Science', term: 'Term 1', score: 71, maxScore: 100, remarks: 'Good participation', recordedBy: teacher._id },
    { studentId: bob._id, subject: 'English', term: 'Term 1', score: 82, maxScore: 100, remarks: 'Clear presentation skills', recordedBy: teacher._id },
    { studentId: carla._id, subject: 'Mathematics', term: 'Term 1', score: 63, maxScore: 100, remarks: 'Needs practice with algebra', recordedBy: teacher._id },
    { studentId: carla._id, subject: 'Science', term: 'Term 1', score: 68, maxScore: 100, remarks: 'Improving steadily', recordedBy: teacher._id },
  ]);

  const today = new Date();
  const fmt = (daysAgo) => {
    const d = new Date(today);
    d.setDate(d.getDate() - daysAgo);
    return d.toISOString().slice(0, 10);
  };

  await Attendance.insertMany([
    { studentId: alice._id, date: fmt(2), status: 'present', markedBy: teacher._id },
    { studentId: bob._id, date: fmt(2), status: 'present', markedBy: teacher._id },
    { studentId: carla._id, date: fmt(2), status: 'absent', markedBy: teacher._id },
    { studentId: alice._id, date: fmt(1), status: 'present', markedBy: teacher._id },
    { studentId: bob._id, date: fmt(1), status: 'late', markedBy: teacher._id },
    { studentId: carla._id, date: fmt(1), status: 'present', markedBy: teacher._id },
    { studentId: alice._id, date: fmt(0), status: 'present', markedBy: teacher._id },
    { studentId: bob._id, date: fmt(0), status: 'present', markedBy: teacher._id },
    { studentId: carla._id, date: fmt(0), status: 'present', markedBy: teacher._id },
  ]);

  console.log('[seed] Seeded initial teacher, students, marks, and attendance in MongoDB');
}

module.exports = { seedDatabase };
