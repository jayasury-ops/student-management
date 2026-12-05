// ---------- State ----------
const STORAGE_KEYS = {
  token: 'sms_jwt_token',
  apiKey: 'sms_x_api_key',
};

const state = {
  apiKey: localStorage.getItem(STORAGE_KEYS.apiKey) || '',
  defaultApiKey: '',
  token: localStorage.getItem(STORAGE_KEYS.token) || '',
  user: null,
  student: null,
  cachedStudents: [],
  cachedGrades: [],
};

// ---------- Helpers ----------
function toast(message, type = 'info') {
  const stack = document.getElementById('toast-stack');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function api(url, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (!opts.skipApiKey && state.apiKey) {
    headers['x-api-key'] = state.apiKey;
  }
  if (!opts.skipAuth && state.token) {
    headers['Authorization'] = `Bearer ${state.token}`;
  }

  const res = await fetch(url, {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

function setApiKey(key) {
  state.apiKey = (key || '').trim();
  if (state.apiKey) {
    localStorage.setItem(STORAGE_KEYS.apiKey, state.apiKey);
  } else {
    localStorage.removeItem(STORAGE_KEYS.apiKey);
  }
}

function redirectToLogin() {
  localStorage.removeItem(STORAGE_KEYS.token);
  window.location.replace('/login');
}

// ---------- Bootstrap ----------
async function init() {
  try {
    const boot = await api('/api/bootstrap', { skipApiKey: true, skipAuth: true });
    state.defaultApiKey = boot.clientApiKey || '';
    if (!state.apiKey && state.defaultApiKey) {
      setApiKey(state.defaultApiKey);
    }
  } catch {
    // Continue to auth check
  }

  if (!state.token || !state.apiKey) {
    return redirectToLogin();
  }

  try {
    const me = await api('/api/auth/me');
    state.user = me.user;
    state.student = me.student;
    enterApp();
  } catch {
    return redirectToLogin();
  }
}

// ---------- App Shell & Navigation ----------
const TEACHER_TABS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'students', label: 'Students' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'marks', label: 'Marks' },
  { id: 'grades', label: 'Grades' },
];

const STUDENT_TABS = [
  { id: 'student-overview', label: 'My Overview' },
  { id: 'student-attendance', label: 'My Attendance' },
  { id: 'student-marks', label: 'My Marks' },
  { id: 'student-profile', label: 'My Profile' },
];

function enterApp() {
  document.getElementById('app-shell').classList.remove('hidden');

  const isTeacher = state.user.role === 'teacher';
  document.getElementById('role-badge').textContent = isTeacher ? 'Teacher Portal' : 'Student Portal';
  document.getElementById('nav-user-name').textContent = state.user.name;
  document.getElementById('nav-user-sub').textContent = isTeacher
    ? state.user.email
    : `${state.student?.rollNo || ''} • ${state.student?.gradeLevel || 'Student'}`;

  const tabs = isTeacher ? TEACHER_TABS : STUDENT_TABS;
  const nav = document.getElementById('main-nav');
  nav.innerHTML = tabs
    .map((t, idx) => `<button type="button" class="tab-btn ${idx === 0 ? 'active' : ''}" data-view="${t.id}">${t.label}</button>`)
    .join('');

  nav.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.onclick = () => switchView(btn.dataset.view);
  });

  switchView(tabs[0].id);
}

function switchView(viewId) {
  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === viewId);
  });
  document.querySelectorAll('.view').forEach((v) => {
    v.classList.toggle('active', v.id === `view-${viewId}`);
  });
  refreshView(viewId);
}

function refreshView(viewId) {
  if (viewId === 'dashboard') loadTeacherDashboard();
  if (viewId === 'students') loadStudents();
  if (viewId === 'attendance') loadAttendance();
  if (viewId === 'marks') loadMarksView();
  if (viewId === 'grades') loadGrades();
  if (viewId === 'student-overview') loadStudentOverview();
  if (viewId === 'student-attendance') loadStudentAttendance();
  if (viewId === 'student-marks') loadStudentMarks();
  if (viewId === 'student-profile') loadStudentProfile();
}

document.getElementById('logout-btn').onclick = redirectToLogin;

// ---------- TEACHER: Dashboard ----------
async function loadTeacherDashboard() {
  try {
    document.getElementById('teacher-dept-label').textContent = state.user.department || 'Faculty Account';
    const [summary, grades] = await Promise.all([
      api('/api/grades/summary'),
      api('/api/grades'),
    ]);

    document.getElementById('t-stat-active').textContent = summary.activeStudents;
    document.getElementById('t-stat-prev').textContent = summary.previousStudents;
    document.getElementById('t-stat-att').textContent = `${summary.attendanceRate}%`;
    document.getElementById('t-stat-gpa').textContent = summary.averageGpa.toFixed(2);

    const top = grades
      .filter((g) => g.averagePct !== null)
      .sort((a, b) => b.averagePct - a.averagePct)
      .slice(0, 5);

    document.querySelector('#top-performers-table tbody').innerHTML =
      top
        .map(
          (g) => `
          <tr>
            <td><strong>${escapeHtml(g.name)}</strong></td>
            <td>${escapeHtml(g.rollNo)}</td>
            <td>${g.averagePct}%</td>
            <td><span class="badge active">${escapeHtml(g.letterGrade)}</span></td>
            <td>${g.gpa.toFixed(1)}</td>
          </tr>`
        )
        .join('') || '<tr><td colspan="5" class="muted">No marks recorded yet.</td></tr>';

    const buckets = ['A+', 'A', 'B', 'C', 'D', 'F'];
    const counts = Object.fromEntries(buckets.map((b) => [b, 0]));
    grades.forEach((g) => {
      if (counts[g.letterGrade] !== undefined) counts[g.letterGrade] += 1;
    });
    const maxCount = Math.max(1, ...Object.values(counts));
    document.getElementById('grade-dist-bars').innerHTML = buckets
      .map(
        (b) => `
        <div class="bar-row">
          <span>Grade <strong>${b}</strong></span>
          <div class="bar-track"><div class="bar-fill" style="width:${(counts[b] / maxCount) * 100}%"></div></div>
          <span>${counts[b]} std</span>
        </div>`
      )
      .join('');
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ---------- TEACHER: Students ----------
async function loadStudents() {
  try {
    const status = document.querySelector('input[name="status-filter"]:checked').value;
    const q = document.getElementById('student-search').value.trim();
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (q) params.set('q', q);

    const list = await api(`/api/students?${params.toString()}`);
    state.cachedStudents = list;

    document.querySelector('#students-table tbody').innerHTML =
      list
        .map(
          (s) => `
          <tr>
            <td><strong>${escapeHtml(s.name)}</strong></td>
            <td class="mono">${escapeHtml(s.rollNo)}</td>
            <td>${escapeHtml(s.gradeLevel || '—')} ${s.section ? `(${escapeHtml(s.section)})` : ''}</td>
            <td>${escapeHtml(s.email || '—')}</td>
            <td><span class="badge ${s.status}">${escapeHtml(s.status)}</span></td>
            <td class="actions-cell">
              <button type="button" class="sm" onclick="openEditStudent('${s.id}')">Edit</button>
              <button type="button" class="sm" onclick="toggleStudentStatus('${s.id}', '${s.status}')">
                ${s.status === 'active' ? 'Archive' : 'Restore'}
              </button>
              <button type="button" class="sm danger" onclick="deleteStudent('${s.id}')">Delete</button>
            </td>
          </tr>`
        )
        .join('') || '<tr><td colspan="6" class="muted">No matching students found.</td></tr>';
  } catch (err) {
    toast(err.message, 'error');
  }
}

document.querySelectorAll('input[name="status-filter"]').forEach((r) => {
  r.onchange = loadStudents;
});
document.getElementById('student-search').oninput = loadStudents;

document.getElementById('student-form').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const body = Object.fromEntries(new FormData(e.target));
    const created = await api('/api/students', { method: 'POST', body });
    e.target.reset();
    e.target.section.value = 'A';
    toast(
      created.createdLogin
        ? `Added ${created.name} + created student login!`
        : `Added student ${created.name}.`,
      'success'
    );
    loadStudents();
  } catch (err) {
    toast(err.message, 'error');
  }
};

window.toggleStudentStatus = async (id, cur) => {
  try {
    await api(`/api/students/${id}`, {
      method: 'PUT',
      body: { status: cur === 'active' ? 'previous' : 'active' },
    });
    toast('Student status updated.', 'success');
    loadStudents();
  } catch (err) {
    toast(err.message, 'error');
  }
};

window.deleteStudent = async (id) => {
  if (!confirm('Delete this student and all their attendance, marks, and login account?')) return;
  try {
    await api(`/api/students/${id}`, { method: 'DELETE' });
    toast('Student removed.', 'success');
    loadStudents();
  } catch (err) {
    toast(err.message, 'error');
  }
};

window.openEditStudent = (id) => {
  const s = state.cachedStudents.find((x) => x.id === id);
  if (!s) return;
  const form = document.getElementById('edit-student-form');
  form.id.value = s.id;
  form.name.value = s.name;
  form.rollNo.value = s.rollNo;
  form.status.value = s.status;
  form.gradeLevel.value = s.gradeLevel || '';
  form.section.value = s.section || '';
  form.email.value = s.email || '';
  form.phone.value = s.phone || '';
  document.getElementById('edit-student-modal').classList.remove('hidden');
};

document.getElementById('close-edit-modal').onclick = () => {
  document.getElementById('edit-student-modal').classList.add('hidden');
};

document.getElementById('edit-student-form').onsubmit = async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  const id = data.id;
  delete data.id;
  try {
    await api(`/api/students/${id}`, { method: 'PUT', body: data });
    document.getElementById('edit-student-modal').classList.add('hidden');
    toast('Student updated.', 'success');
    loadStudents();
  } catch (err) {
    toast(err.message, 'error');
  }
};

// ---------- TEACHER: Attendance ----------
const attDateInput = document.getElementById('att-date');
attDateInput.value = new Date().toISOString().slice(0, 10);

document.getElementById('att-load').onclick = loadAttendance;
document.getElementById('att-all-present').onclick = () => {
  document.querySelectorAll('#att-table select').forEach((sel) => {
    sel.value = 'present';
  });
};

document.getElementById('att-save').onclick = async () => {
  const entries = [...document.querySelectorAll('#att-table tr[data-id]')]
    .map((tr) => ({
      studentId: tr.dataset.id,
      status: tr.querySelector('select').value,
    }))
    .filter((e) => e.status !== 'unmarked');

  try {
    const res = await api('/api/attendance', {
      method: 'POST',
      body: { date: attDateInput.value, entries },
    });
    toast(`Saved attendance for ${res.updated} students.`, 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
};

async function loadAttendance() {
  try {
    const data = await api(`/api/attendance?date=${attDateInput.value}`);
    document.querySelector('#att-table tbody').innerHTML =
      data.records
        .map(
          (r) => `
          <tr data-id="${r.studentId}">
            <td><strong>${escapeHtml(r.name)}</strong></td>
            <td class="mono">${escapeHtml(r.rollNo)}</td>
            <td>${escapeHtml(r.gradeLevel || '—')}</td>
            <td>
              <select>
                <option value="unmarked" ${r.status === 'unmarked' ? 'selected' : ''}>— Unmarked —</option>
                <option value="present" ${r.status === 'present' ? 'selected' : ''}>Present</option>
                <option value="late" ${r.status === 'late' ? 'selected' : ''}>Late</option>
                <option value="absent" ${r.status === 'absent' ? 'selected' : ''}>Absent</option>
              </select>
            </td>
          </tr>`
        )
        .join('') || '<tr><td colspan="4" class="muted">No active students.</td></tr>';
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ---------- TEACHER: Marks ----------
async function loadMarksView() {
  try {
    const [students, marks] = await Promise.all([
      api('/api/students?status=active'),
      api('/api/marks'),
    ]);

    document.querySelector('#mark-form select[name="studentId"]').innerHTML = students
      .map((s) => `<option value="${s.id}">${escapeHtml(s.name)} (${escapeHtml(s.rollNo)})</option>`)
      .join('');

    document.querySelector('#marks-table tbody').innerHTML =
      marks
        .map(
          (m) => `
          <tr>
            <td><strong>${escapeHtml(m.studentName)}</strong> <span class="muted">(${escapeHtml(m.rollNo)})</span></td>
            <td>${escapeHtml(m.subject)}</td>
            <td>${escapeHtml(m.term)}</td>
            <td>${m.score}</td>
            <td>${m.maxScore}</td>
            <td><strong>${m.percentage}%</strong></td>
            <td class="muted">${escapeHtml(m.remarks || '—')}</td>
            <td><button type="button" class="sm danger" onclick="deleteMark('${m.id}')">×</button></td>
          </tr>`
        )
        .join('') || '<tr><td colspan="8" class="muted">No marks recorded yet.</td></tr>';
  } catch (err) {
    toast(err.message, 'error');
  }
}

document.getElementById('mark-form').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const body = Object.fromEntries(new FormData(e.target));
    await api('/api/marks', { method: 'POST', body });
    e.target.reset();
    e.target.term.value = 'Term 1';
    e.target.maxScore.value = 100;
    toast('Mark added.', 'success');
    loadMarksView();
  } catch (err) {
    toast(err.message, 'error');
  }
};

window.deleteMark = async (id) => {
  try {
    await api(`/api/marks/${id}`, { method: 'DELETE' });
    toast('Mark deleted.', 'success');
    loadMarksView();
  } catch (err) {
    toast(err.message, 'error');
  }
};

// ---------- TEACHER: Grades ----------
async function loadGrades() {
  try {
    const list = await api('/api/grades');
    state.cachedGrades = list;
    document.querySelector('#grades-table tbody').innerHTML =
      list
        .map(
          (g) => `
          <tr>
            <td><strong>${escapeHtml(g.name)}</strong></td>
            <td class="mono">${escapeHtml(g.rollNo)}</td>
            <td><span class="badge ${g.status}">${escapeHtml(g.status)}</span></td>
            <td>${g.subjectsCount}</td>
            <td>${g.averagePct !== null ? `${g.averagePct}%` : '—'}</td>
            <td><strong>${escapeHtml(g.letterGrade)}</strong></td>
            <td>${g.gpa.toFixed(1)}</td>
            <td>${g.attendanceRate !== null ? `${g.attendanceRate}%` : '—'}</td>
          </tr>`
        )
        .join('') || '<tr><td colspan="8" class="muted">No student records yet.</td></tr>';
  } catch (err) {
    toast(err.message, 'error');
  }
}

document.getElementById('export-grades-csv').onclick = () => {
  if (!state.cachedGrades.length) return toast('No grades to export.', 'error');
  const header = ['Name', 'Roll No', 'Status', 'Subjects', 'Average %', 'Grade', 'GPA', 'Attendance %'];
  const rows = state.cachedGrades.map((g) => [
    g.name,
    g.rollNo,
    g.status,
    g.subjectsCount,
    g.averagePct ?? '',
    g.letterGrade,
    g.gpa,
    g.attendanceRate ?? '',
  ]);
  const csv = [header, ...rows]
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    .join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'cumulative-grades.csv';
  link.click();
  URL.revokeObjectURL(link.href);
};

// ---------- STUDENT VIEWS ----------
async function loadStudentOverview() {
  try {
    const [summary, marks] = await Promise.all([
      api('/api/grades/summary'),
      api('/api/marks'),
    ]);

    document.getElementById('student-subtitle').textContent =
      `${summary.gradeLevel || ''} ${summary.section ? `• Section ${summary.section}` : ''} • Roll ${summary.rollNo || ''}`;
    document.getElementById('s-stat-avg').textContent = summary.averagePct !== null ? `${summary.averagePct}%` : '—';
    document.getElementById('s-stat-grade').textContent = summary.letterGrade || 'N/A';
    document.getElementById('s-stat-gpa').textContent = (summary.gpa || 0).toFixed(1);
    document.getElementById('s-stat-att').textContent = summary.attendanceRate !== null ? `${summary.attendanceRate}%` : '—';

    document.getElementById('student-subject-bars').innerHTML =
      marks
        .map(
          (m) => `
          <div class="bar-row">
            <span><strong>${escapeHtml(m.subject)}</strong></span>
            <div class="bar-track"><div class="bar-fill" style="width:${m.percentage}%"></div></div>
            <span>${m.percentage}%</span>
          </div>`
        )
        .join('') || '<p class="muted">No marks posted yet.</p>';
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function loadStudentAttendance() {
  try {
    const data = await api('/api/attendance');
    const records = data.records || [];
    document.getElementById('s-att-present').textContent = records.filter((r) => r.status === 'present').length;
    document.getElementById('s-att-late').textContent = records.filter((r) => r.status === 'late').length;
    document.getElementById('s-att-absent').textContent = records.filter((r) => r.status === 'absent').length;

    document.querySelector('#student-att-table tbody').innerHTML =
      records
        .map(
          (r) => `
          <tr>
            <td class="mono">${escapeHtml(r.date)}</td>
            <td><span class="badge ${r.status}">${escapeHtml(r.status)}</span></td>
          </tr>`
        )
        .join('') || '<tr><td colspan="2" class="muted">No attendance records yet.</td></tr>';
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function loadStudentMarks() {
  try {
    const marks = await api('/api/marks');
    document.querySelector('#student-marks-table tbody').innerHTML =
      marks
        .map(
          (m) => `
          <tr>
            <td><strong>${escapeHtml(m.subject)}</strong></td>
            <td>${escapeHtml(m.term)}</td>
            <td>${m.score}</td>
            <td>${m.maxScore}</td>
            <td><strong>${m.percentage}%</strong></td>
            <td class="muted">${escapeHtml(m.remarks || '—')}</td>
          </tr>`
        )
        .join('') || '<tr><td colspan="6" class="muted">No marks posted yet.</td></tr>';
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function loadStudentProfile() {
  try {
    const me = await api('/api/auth/me');
    const s = me.student || {};
    document.getElementById('student-profile-card').innerHTML = `
      <div class="cards-grid" style="margin-bottom:0;">
        <div><div class="muted">Full Name</div><strong>${escapeHtml(me.user.name)}</strong></div>
        <div><div class="muted">Roll Number</div><strong class="mono">${escapeHtml(s.rollNo || '—')}</strong></div>
        <div><div class="muted">Grade & Section</div><strong>${escapeHtml(s.gradeLevel || '—')} ${s.section ? `(${escapeHtml(s.section)})` : ''}</strong></div>
        <div><div class="muted">Email</div><strong>${escapeHtml(me.user.email)}</strong></div>
        <div><div class="muted">Phone</div><strong>${escapeHtml(s.phone || '—')}</strong></div>
        <div><div class="muted">Academic Status</div><span class="badge ${s.status || 'active'}">${escapeHtml(s.status || 'active')}</span></div>
      </div>`;
  } catch (err) {
    toast(err.message, 'error');
  }
}

init();
