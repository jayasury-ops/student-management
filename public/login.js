const STORAGE_KEYS = {
  token: 'sms_jwt_token',
  apiKey: 'sms_x_api_key',
};

const state = {
  apiKey: localStorage.getItem(STORAGE_KEYS.apiKey) || '',
  defaultApiKey: '',
  token: localStorage.getItem(STORAGE_KEYS.token) || '',
  loginRole: 'student',
  authMode: 'login',
};

function toast(message, type = 'info') {
  const stack = document.getElementById('toast-stack');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 3400);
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
    throw new Error(data.error || `Request failed (${res.status})`);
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

function renderAuthForm() {
  const isReg = state.authMode === 'register';
  const isTeacher = state.loginRole === 'teacher';

  document.querySelectorAll('.role-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.role === state.loginRole);
  });

  document.getElementById('auth-title').textContent = `${isTeacher ? 'Teacher' : 'Student'} ${isReg ? 'Registration' : 'Sign In'}`;
  document.getElementById('toggle-auth-mode').textContent = isReg ? 'Back to Sign In' : 'Create account';
  document.getElementById('auth-submit-btn').textContent = isReg
    ? `Create ${isTeacher ? 'Teacher' : 'Student'} Account`
    : `Sign In as ${isTeacher ? 'Teacher' : 'Student'}`;

  document.getElementById('register-only-fields').classList.toggle('hidden', !isReg);
  document.getElementById('student-reg-fields').classList.toggle('hidden', !isReg || isTeacher);
  document.getElementById('teacher-reg-fields').classList.toggle('hidden', !isReg || !isTeacher);
  document.getElementById('auth-name').required = isReg;
  document.getElementById('auth-roll').required = isReg && !isTeacher;
  document.getElementById('auth-invite').required = isReg && isTeacher;
  document.getElementById('auth-error').classList.add('hidden');
}

document.querySelectorAll('.role-btn').forEach((btn) => {
  btn.onclick = () => {
    state.loginRole = btn.dataset.role;
    renderAuthForm();
  };
});

document.getElementById('toggle-auth-mode').onclick = () => {
  state.authMode = state.authMode === 'login' ? 'register' : 'login';
  renderAuthForm();
};

document.getElementById('fill-demo-student').onclick = () => {
  state.loginRole = 'student';
  state.authMode = 'login';
  renderAuthForm();
  document.getElementById('auth-email').value = 'alice@school.edu';
};

document.getElementById('fill-demo-teacher').onclick = () => {
  state.loginRole = 'teacher';
  state.authMode = 'login';
  renderAuthForm();
  document.getElementById('auth-email').value = 'teacher@school.edu';
};

document.getElementById('auth-form').onsubmit = async (e) => {
  e.preventDefault();
  const errBox = document.getElementById('auth-error');
  errBox.classList.add('hidden');

  const fd = Object.fromEntries(new FormData(e.target));
  const endpoint = state.authMode === 'register' ? '/api/auth/register' : '/api/auth/login';

  try {
    const res = await api(endpoint, {
      method: 'POST',
      body: { ...fd, role: state.loginRole },
      skipAuth: true,
    });
    localStorage.setItem(STORAGE_KEYS.token, res.token);
    window.location.href = '/';
  } catch (err) {
    errBox.textContent = err.message;
    errBox.classList.remove('hidden');
  }
};

async function init() {
  renderAuthForm();
  try {
    const boot = await api('/api/bootstrap', { skipApiKey: true, skipAuth: true });
    state.defaultApiKey = boot.clientApiKey || '';
    if (!state.apiKey && state.defaultApiKey) {
      setApiKey(state.defaultApiKey);
    } else {
      setApiKey(state.apiKey);
    }
  } catch (err) {
    toast(err.message, 'error');
  }

  if (state.token && state.apiKey) {
    try {
      await api('/api/auth/me');
      window.location.replace('/');
    } catch {
      localStorage.removeItem(STORAGE_KEYS.token);
      state.token = '';
    }
  }
}

init();
