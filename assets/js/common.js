// Shared helpers used by every page: fetch wrapper with CSRF, alerts, modal, escaping.
const API = (path) => './api/' + path; // relative URL, works in sub-folders

let CSRF = '';

// Turn any failed request into a short, friendly message. Never show raw server or SQL errors.
function friendlyError(res, data) {
  if (data && data.error) return data.error;
  if (res && res.status >= 500) return 'The server had a problem. Please try again in a moment.';
  if (res && res.status === 404) return 'That page or action could not be found.';
  return 'Something went wrong. Please try again.';
}

// Call once per page to fetch the CSRF token.
async function initSession() {
  const res = await fetch(API('auth/me.php'), { credentials: 'same-origin' });
  const data = await res.json();
  CSRF = data.csrf || '';
  return data.user;
}

// JSON request helper. Throws readable errors so callers can show messages.
async function api(url, options = {}) {
  const opts = {
    method: options.method || 'GET',
    credentials: 'same-origin',
    headers: { 'Accept': 'application/json' },
  };
  if (opts.method !== 'GET') {
    opts.headers['Content-Type'] = 'application/json';
    opts.headers['X-CSRF-Token'] = CSRF;
    opts.body = JSON.stringify(options.body || {});
  }

  let res;
  try {
    res = await fetch(url, opts);
  } catch (_) {
    // fetch() itself failed: the server is off, the port is wrong, or the file was opened from disk.
    throw new Error('The server is not reachable. Start the server and refresh the page.');
  }

  let data = {};
  const type = res.headers.get('content-type') || '';
  if (type.includes('application/json')) {
    try { data = await res.json(); } catch (_) { data = {}; }
  } else {
    // A PHP error page or a missing file returns HTML. Give a clear message instead.
    throw new Error('The server returned an unexpected response. Check that PHP is running.');
  }

  if (!res.ok || data.ok === false) {
    if (res.status === 401) { setTimeout(() => location.href = 'login.html', 900); }
    throw new Error(friendlyError(res, data));
  }
  return data;
}

// Escape user text before inserting into HTML (prevents XSS).
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function showAlert(el, message, type = 'success') {
  if (!el) return;
  el.className = 'alert show alert-' + type;
  el.textContent = message;
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 4000);
}

function formatPKR(n) {
  return 'PKR ' + Number(n || 0).toLocaleString('en-PK');
}

// Mobile menu toggle (used on public site and app)
function bindNavToggle() {
  const btn = document.querySelector('.nav-toggle');
  const links = document.querySelector('.nav-links');
  const side = document.querySelector('.sidebar');
  if (btn) btn.addEventListener('click', () => {
    const target = links || side;
    if (!target) return;
    const open = target.classList.toggle('open');
    btn.setAttribute('aria-expanded', String(open));
  });
}

document.addEventListener('DOMContentLoaded', bindNavToggle);