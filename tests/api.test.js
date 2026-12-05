process.env.NODE_ENV = 'test';
process.env.USE_IN_MEMORY_DB = 'true';
process.env.ENABLE_CLIENT_KEY_BOOTSTRAP = 'false';
process.env.APP_API_KEY = 'sms_test_api_key_1234567890abcdef';
process.env.JWT_SECRET = 'test_jwt_secret';
process.env.TEACHER_INVITE_CODE = 'TEACH-TEST';
process.env.SEED_DEMO_DATA = 'true';
process.env.DEMO_TEACHER_PASSWORD = 'Teacher@123';
process.env.DEMO_STUDENT_PASSWORD = 'Student@123';

const assert = require('assert');
const http = require('http');
const { connectDB, disconnectDB } = require('../src/config/db');
const { seedDatabase } = require('../src/utils/seed');
const { createApp } = require('../src/app');

function request(server, method, path, { headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const payload = body ? JSON.stringify(body) : null;
    const reqHeaders = { ...headers };
    if (payload) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: addr.port,
        path,
        method,
        headers: reqHeaders,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: data ? JSON.parse(data) : {} });
          } catch {
            resolve({ status: res.statusCode, body: data });
          }
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function runTests() {
  await connectDB();
  await seedDatabase();
  const app = createApp();
  const server = app.listen(0);

  const apiKey = process.env.APP_API_KEY;

  try {
    // 1. Health check works without API key
    const health = await request(server, 'GET', '/api/health');
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.body.ok, true);
    assert.strictEqual(health.body.database, 'connected');

    const bootstrap = await request(server, 'GET', '/api/bootstrap');
    assert.strictEqual(bootstrap.status, 200);
    assert.strictEqual(bootstrap.body.clientApiKey, null);

    // 2. Protected route rejects missing or invalid API key
    const noKey = await request(server, 'GET', '/api/students');
    assert.strictEqual(noKey.status, 401);

    const badKey = await request(server, 'GET', '/api/students', {
      headers: { 'x-api-key': 'wrong-key' },
    });
    assert.strictEqual(badKey.status, 401);

    // 3. Role mismatch on login is rejected
    const wrongTab = await request(server, 'POST', '/api/auth/login', {
      headers: { 'x-api-key': apiKey },
      body: { email: 'teacher@school.edu', password: 'Teacher@123', role: 'student' },
    });
    assert.strictEqual(wrongTab.status, 403);

    // 4. Teacher login succeeds
    const teacherLogin = await request(server, 'POST', '/api/auth/login', {
      headers: { 'x-api-key': apiKey },
      body: { email: 'teacher@school.edu', password: 'Teacher@123', role: 'teacher' },
    });
    assert.strictEqual(teacherLogin.status, 200);
    assert.ok(teacherLogin.body.token);
    const teacherToken = teacherLogin.body.token;

    // 5. Student login succeeds and is scoped to own records only
    const studentLogin = await request(server, 'POST', '/api/auth/login', {
      headers: { 'x-api-key': apiKey },
      body: { email: 'alice@school.edu', password: 'Student@123', role: 'student' },
    });
    assert.strictEqual(studentLogin.status, 200);
    const studentToken = studentLogin.body.token;

    const studentListForStudent = await request(server, 'GET', '/api/students', {
      headers: { 'x-api-key': apiKey, Authorization: `Bearer ${studentToken}` },
    });
    assert.strictEqual(studentListForStudent.status, 200);
    assert.strictEqual(studentListForStudent.body.length, 1);
    assert.strictEqual(studentListForStudent.body[0].rollNo, 'R001');

    // Student cannot create students or API keys
    const forbiddenCreate = await request(server, 'POST', '/api/students', {
      headers: { 'x-api-key': apiKey, Authorization: `Bearer ${studentToken}` },
      body: { name: 'Hacker', rollNo: 'R999' },
    });
    assert.strictEqual(forbiddenCreate.status, 403);

    // 6. Teacher creates student, marks attendance, adds mark, checks cumulative grades
    const createdStudent = await request(server, 'POST', '/api/students', {
      headers: { 'x-api-key': apiKey, Authorization: `Bearer ${teacherToken}` },
      body: { name: 'Elena Rostova', rollNo: 'R010', gradeLevel: 'Grade 10', email: 'elena@school.edu' },
    });
    assert.strictEqual(createdStudent.status, 201);
    const elenaId = createdStudent.body.id;

    const markAtt = await request(server, 'POST', '/api/attendance', {
      headers: { 'x-api-key': apiKey, Authorization: `Bearer ${teacherToken}` },
      body: { date: '2026-12-05', entries: [{ studentId: elenaId, status: 'present' }] },
    });
    assert.strictEqual(markAtt.status, 200);

    const addMark = await request(server, 'POST', '/api/marks', {
      headers: { 'x-api-key': apiKey, Authorization: `Bearer ${teacherToken}` },
      body: { studentId: elenaId, subject: 'Physics', term: 'Term 1', score: 95, maxScore: 100 },
    });
    assert.strictEqual(addMark.status, 201);

    const grades = await request(server, 'GET', '/api/grades', {
      headers: { 'x-api-key': apiKey, Authorization: `Bearer ${teacherToken}` },
    });
    assert.strictEqual(grades.status, 200);
    const elenaGrade = grades.body.find((g) => g.id === elenaId);
    assert.strictEqual(elenaGrade.letterGrade, 'A+');
    assert.strictEqual(elenaGrade.attendanceRate, 100);

    // 7. Teacher generates a read-only API key & tests write rejection
    const newKeyRes = await request(server, 'POST', '/api/keys', {
      headers: { 'x-api-key': apiKey, Authorization: `Bearer ${teacherToken}` },
      body: { name: 'ReadOnly CI Key', scope: 'read' },
    });
    assert.strictEqual(newKeyRes.status, 201);
    const readOnlyKey = newKeyRes.body.rawKey;
    assert.ok(readOnlyKey.startsWith('sms_live_'));

    const readCheck = await request(server, 'GET', '/api/students', {
      headers: { 'x-api-key': readOnlyKey, Authorization: `Bearer ${teacherToken}` },
    });
    assert.strictEqual(readCheck.status, 200);

    const writeBlocked = await request(server, 'POST', '/api/students', {
      headers: { 'x-api-key': readOnlyKey, Authorization: `Bearer ${teacherToken}` },
      body: { name: 'Blocked Write', rollNo: 'R011' },
    });
    assert.strictEqual(writeBlocked.status, 403);

    // 8. Revoking the key blocks access
    const revokeRes = await request(server, 'PATCH', `/api/keys/${newKeyRes.body.id}`, {
      headers: { 'x-api-key': apiKey, Authorization: `Bearer ${teacherToken}` },
      body: { active: false },
    });
    assert.strictEqual(revokeRes.status, 200);

    const afterRevoke = await request(server, 'GET', '/api/students', {
      headers: { 'x-api-key': readOnlyKey, Authorization: `Bearer ${teacherToken}` },
    });
    assert.strictEqual(afterRevoke.status, 401);

    console.log('ALL API TESTS PASSED!');
  } finally {
    server.close();
    await disconnectDB();
  }
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
